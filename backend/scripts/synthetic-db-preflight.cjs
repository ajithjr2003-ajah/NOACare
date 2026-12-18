"use strict";

const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const TARGET = Object.freeze({
  host: "127.0.0.1", port: 55433, database: "noacare_fresh_install_test",
  user: "noacare_isolated_admin",
});
const ACKNOWLEDGEMENT = "APPROVED DISPOSABLE SYNTHETIC DATABASE";
const BASELINE_FILE = resolve(__dirname, "../migrations/000_baseline_current_schema.sql");
const CANONICAL_SCOPE = "NOACare disposable synthetic E2E only";
const LEDGER_SCOPE = "NOACare disposable synthetic E2E with both authorization ledgers";
const LEDGER_PROPOSALS = [
  "database-remediation/01-runtime-role.up.sql",
  "database-remediation/02-workflow-integrity.up.sql",
  "database-proposals/clinical-authorization.up.sql",
  "database-proposals/correction-authorization.up.sql"
];
const BASELINE_SHA256 = "a4c52185386409527bce034af33c14fdcbaac7fad2f0c1584802eeb2ab4baad0";

// Every application relation in the approved canonical schema. The signed-ledger
// scope adds only the two separately reviewed event tables and their routines.
// Indexes, sequences and constraint-owned objects are deliberately excluded here;
// these are checked by their separately reviewed DDL and migration history.
const CANONICAL_RELATIONS = Object.freeze([
  "account_verification_audit", "assessment_amendments", "assessments",
  "healthcare_professionals", "patients", "schema_migrations", "users"
]);
const LEDGER_RELATIONS = Object.freeze([
  ...CANONICAL_RELATIONS, "assessment_authorization_events", "correction_authorization_events"
]);
const LEDGER_ROUTINES = Object.freeze([
  "noacare_assign_completion_timestamp", "noacare_reject_history_mutation",
  "noacare_validate_amendment_source", "noacare_reject_authorization_mutation",
  "noacare_validate_authorization_event", "noacare_reject_correction_auth_mutation",
  "noacare_validate_correction_auth_event"
]);

function exactCatalogNames(actual, expected) {
  if (!Array.isArray(actual) || actual.length !== expected.length ||
      !actual.every(name => typeof name === "string")) return false;
  const sorted = actual.slice().sort();
  const allow = expected.slice().sort();
  return sorted.every((name, index) => name === allow[index]);
}


function readApproval(env) {
  if (env.NODE_ENV === "production" ||
      Object.keys(env).some(key => /^(?:DATABASE_URL$|DB_|PG)/i.test(key) && String(env[key]).trim()) ||
      env.NOACARE_SYNTHETIC_DB_CONFIRM !== ACKNOWLEDGEMENT ||
      !env.NOACARE_SYNTHETIC_DB_APPROVAL_FILE) {
    throw new Error("Use the documented approval file and disposable synthetic target, with database overrides unset.");
  }
  const raw = JSON.parse(readFileSync(env.NOACARE_SYNTHETIC_DB_APPROVAL_FILE, "utf8"));
  if (![CANONICAL_SCOPE, LEDGER_SCOPE].includes(raw?.scope) ||
      typeof raw.reviewer !== "string" || !raw.reviewer.trim() ||
      !/^\d{4}-\d{2}-\d{2}$/.test(raw.approvedDate ?? "") ||
      raw.baselineSha256 !== BASELINE_SHA256 ||
      raw.host !== TARGET.host || raw.port !== TARGET.port ||
      raw.database !== TARGET.database || raw.user !== TARGET.user ||
      typeof raw.systemIdentifier !== "string" || !/^[1-9]\d{0,19}$/.test(raw.systemIdentifier) ||
      typeof raw.databaseOid !== "string" || !/^[1-9]\d{0,9}$/.test(raw.databaseOid) ||
      createHash("sha256").update(readFileSync(BASELINE_FILE)).digest("hex") !== BASELINE_SHA256) {
    throw new Error("The approval record does not cover this baseline and exact isolated database identity.");
  }
  if (raw.scope === LEDGER_SCOPE && LEDGER_PROPOSALS.some(file =>
    raw.proposalSha256?.[file] !== createHash("sha256")
      .update(readFileSync(resolve(__dirname, "../../pilot", file))).digest("hex")
  )) {
    throw new Error("The approval record must cover the exact four signed-ledger prerequisite SQL proposals.");
  }
  return raw;
}

async function verifyDatabase(client, approval) {
  const { rows: [actual] } = await client.query(`SELECT
    current_database() AS database, current_user AS "user",
    pg_catalog.host(pg_catalog.inet_server_addr()) AS host, pg_catalog.inet_server_port() AS port,
    (SELECT oid::text FROM pg_catalog.pg_database WHERE datname = current_database()) AS "databaseOid",
    (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) AS "systemIdentifier"`);
  if (Object.entries(TARGET).some(([key, value]) => actual[key] !== value) ||
      actual.systemIdentifier !== approval.systemIdentifier || actual.databaseOid !== approval.databaseOid) {
    throw new Error("Connected database identity differs from the independently approved disposable target.");
  }

  const lock = await client.query("SELECT pg_catalog.pg_try_advisory_lock(1681205204, 3812) AS locked");
  if (!lock.rows[0].locked) throw new Error("Another synthetic harness holds the fixture lock.");

  const history = await client.query("SELECT version, checksum FROM public.schema_migrations");
  if (history.rowCount !== 1 || history.rows[0].version !== "000_baseline_current_schema" ||
      history.rows[0].checksum !== BASELINE_SHA256) {
    throw new Error("The approved baseline migration history entry is absent or differs.");
  }

  const { rows: [contents] } = await client.query(`SELECT
    EXISTS (SELECT 1 FROM public.healthcare_professionals) OR
    EXISTS (SELECT 1 FROM public.users) OR
    EXISTS (SELECT 1 FROM public.patients) OR
    EXISTS (SELECT 1 FROM public.assessments) OR
    EXISTS (SELECT 1 FROM public.assessment_amendments) OR
    EXISTS (SELECT 1 FROM public.account_verification_audit) AS occupied`);
  if (contents.occupied !== false) throw new Error("The isolated target has application rows. Use a newly provisioned empty fixture.");

  if (approval.scope === CANONICAL_SCOPE) {
    // The non-ledger approval scope must not be reused on a schema that has
    // separately provisioned authorization ledgers, even if they are empty.
    const { rows: [unexpected] } = await client.query(`SELECT
      pg_catalog.to_regclass('public.assessment_authorization_events') IS NOT NULL AS assessment_ledger_present,
      pg_catalog.to_regclass('public.correction_authorization_events') IS NOT NULL AS correction_ledger_present`);
    if (unexpected.assessment_ledger_present !== false || unexpected.correction_ledger_present !== false) {
      throw new Error("Canonical synthetic fixture has authorization ledgers outside the approved scope.");
    }
  }

  if (approval.scope === LEDGER_SCOPE) {
    const { rows: [ledgers] } = await client.query(`SELECT
      EXISTS (SELECT 1 FROM public.assessment_authorization_events) OR
      EXISTS (SELECT 1 FROM public.correction_authorization_events) AS occupied,
      EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid = 'public.assessment_authorization_events'::regclass
        AND tgname = 'noacare_authorization_append_only' AND tgenabled IN ('O', 'A')) AS assessment_guard,
      EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid = 'public.correction_authorization_events'::regclass
        AND tgname = 'noacare_correction_auth_append_only' AND tgenabled IN ('O', 'A')) AS correction_guard,
      EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid = 'public.assessment_amendments'::regclass
        AND tgname = 'noacare_amendment_append_only' AND tgenabled IN ('O', 'A')) AS amendment_guard`);
    if (ledgers.occupied !== false || !ledgers.assessment_guard || !ledgers.correction_guard || !ledgers.amendment_guard) {
      throw new Error("Signed-ledger fixture needs both empty ledgers and all three enabled immutability triggers.");
    }
  }

  // Empty known tables are not enough: an unexpected relation or function in
  // public could execute unreviewed triggers or make the fixture differ from
  // the approved DDL. The catalog is read-only and the comparison is exact.
  const { rows: [catalog] } = await client.query(`SELECT
    COALESCE((SELECT pg_catalog.jsonb_agg(c.relname ORDER BY c.relname)
      FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'f', 'v', 'm')), '[]'::jsonb) AS relations,
    COALESCE((SELECT pg_catalog.jsonb_agg(p.proname ORDER BY p.proname)
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'), '[]'::jsonb) AS routines`);
  const expectedRelations = approval.scope === LEDGER_SCOPE ? LEDGER_RELATIONS : CANONICAL_RELATIONS;
  const expectedRoutines = approval.scope === LEDGER_SCOPE ? LEDGER_ROUTINES : [];
  if (!catalog || !exactCatalogNames(catalog.relations, expectedRelations) ||
      !exactCatalogNames(catalog.routines, expectedRoutines)) {
    throw new Error("Disposable synthetic public schema includes missing or unapproved relations/routines.");
  }
}

module.exports = { ACKNOWLEDGEMENT, BASELINE_SHA256, LEDGER_SCOPE, LEDGER_PROPOSALS, TARGET, readApproval, verifyDatabase };
