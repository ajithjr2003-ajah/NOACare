"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const { ACKNOWLEDGEMENT, BASELINE_SHA256, LEDGER_SCOPE, LEDGER_PROPOSALS, TARGET, readApproval, verifyDatabase } =
  require("../scripts/synthetic-db-preflight.cjs");

const approval = {
  ...TARGET, reviewer: "Synthetic guard test placeholder", approvedDate: "2026-12-12",
  scope: "NOACare disposable synthetic E2E only", baselineSha256: BASELINE_SHA256,
  systemIdentifier: "12345678901234567890", databaseOid: "12345"
};

test("CLI stops before connection when no independent approval record is supplied", () => {
  const result = spawnSync(process.execPath, [resolve(__dirname, "../scripts/synthetic-db-e2e.cjs")], {
    env: {}, encoding: "utf8"
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /documented approval file and disposable synthetic target/);
});

test("fixture approval binds the baseline and loopback target, and rejects inherited overrides", () => {
  const directory = mkdtempSync(join(tmpdir(), "noacare-preflight-"));
  try {
    const file = join(directory, "record.json");
    const env = {
      NOACARE_SYNTHETIC_DB_CONFIRM: ACKNOWLEDGEMENT,
      NOACARE_SYNTHETIC_DB_APPROVAL_FILE: file
    };
    writeFileSync(file, JSON.stringify(approval));
    assert.deepEqual(readApproval(env), approval);
    for (const override of [
      { NODE_ENV: "production" }, { DATABASE_URL: "postgresql://override.invalid" },
      { DB_PORT: "5432" }, { PGHOST: "override.invalid" }, { PGPASSWORD: "test" },
      { PGOPTIONS: "-c search_path=other" }, { NOACARE_SYNTHETIC_DB_CONFIRM: "wrong" }
    ]) {
      assert.throws(() => readApproval({ ...env, ...override }), /approval file/);
    }
    for (const override of [
      { port: 5432 }, { database: "other" }, { systemIdentifier: 1234 }, { databaseOid: "0" },
      { scope: "clinical" }, { baselineSha256: "not-the-reviewed-baseline" }
    ]) {
      writeFileSync(file, JSON.stringify({ ...approval, ...override }));
      assert.throws(() => readApproval(env), /does not cover/);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("signed-ledger mode requires all four reviewed proposal digests", () => {
  const directory = mkdtempSync(join(tmpdir(), "noacare-ledger-preflight-"));
  try {
    const file = join(directory, "record.json");
    const env = {
      NOACARE_SYNTHETIC_DB_CONFIRM: ACKNOWLEDGEMENT,
      NOACARE_SYNTHETIC_DB_APPROVAL_FILE: file
    };
    const ledgerApproval = { ...approval, scope: LEDGER_SCOPE };
    writeFileSync(file, JSON.stringify(ledgerApproval));
    assert.throws(() => readApproval(env), /four signed-ledger prerequisite/);
    ledgerApproval.proposalSha256 = Object.fromEntries(LEDGER_PROPOSALS.map(proposal =>
      [proposal, createHash("sha256").update(readFileSync(resolve(__dirname, "../../pilot", proposal))).digest("hex")]
    ));
    writeFileSync(file, JSON.stringify(ledgerApproval));
    assert.deepEqual(readApproval(env), ledgerApproval);
    ledgerApproval.proposalSha256[LEDGER_PROPOSALS[3]] = "unexpected digest";
    writeFileSync(file, JSON.stringify(ledgerApproval));
    assert.throws(() => readApproval(env), /four signed-ledger prerequisite/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

const expectedCanonicalRelations = [
  "account_verification_audit", "assessment_amendments", "assessments",
  "healthcare_professionals", "patients", "schema_migrations", "users"
];
const expectedLedgerRelations = [
  ...expectedCanonicalRelations, "assessment_authorization_events", "correction_authorization_events"
];
const expectedLedgerRoutines = [
  "noacare_assign_completion_timestamp", "noacare_reject_history_mutation",
  "noacare_validate_amendment_source", "noacare_reject_authorization_mutation",
  "noacare_validate_authorization_event", "noacare_reject_correction_auth_mutation",
  "noacare_validate_correction_auth_event"
];

function dbWithResults({ actual = approval, locked = true, checksum = BASELINE_SHA256, occupied = false,
                         ledgers = {}, ledgerTables = {}, catalog, scope = approval.scope } = {}) {
  const defaultCatalog = scope === LEDGER_SCOPE
    ? { relations: expectedLedgerRelations, routines: expectedLedgerRoutines }
    : { relations: expectedCanonicalRelations, routines: [] };
  const responses = [
    { rows: [actual] }, { rows: [{ locked }] },
    { rowCount: 1, rows: [{ version: "000_baseline_current_schema", checksum }] }, { rows: [{ occupied }] },
    { rows: [{ assessment_ledger_present: false, correction_ledger_present: false, ...ledgerTables,
      occupied: false, assessment_guard: true, correction_guard: true, amendment_guard: true, ...ledgers }] },
    { rows: [catalog ?? defaultCatalog] }
  ];
  const queries = [];
  return {
    queries,
    async query(sql) {
      queries.push(sql);
      const response = responses.shift();
      assert.ok(response, "unexpected preflight query");
      assert.match(sql, /^SELECT\b/i);
      return response;
    }
  };
}

test("server cluster, database identity and advisory fixture lock are checked before table inspection", async () => {
  const wrongCluster = dbWithResults({ actual: { ...approval, systemIdentifier: "12" } });
  await assert.rejects(verifyDatabase(wrongCluster, approval), /identity differs/);
  assert.equal(wrongCluster.queries.length, 1);
  const wrongDatabase = dbWithResults({ actual: { ...approval, databaseOid: "12" } });
  await assert.rejects(verifyDatabase(wrongDatabase, approval), /identity differs/);
  const competingRun = dbWithResults({ locked: false });
  await assert.rejects(verifyDatabase(competingRun, approval), /holds the fixture lock/);
  assert.equal(competingRun.queries.length, 2);
});

test("preflight refuses unexpected migration history and any application rows", async () => {
  const wrongBaseline = dbWithResults({ checksum: "" });
  await assert.rejects(verifyDatabase(wrongBaseline, approval), /history entry is absent or differs/);
  assert.equal(wrongBaseline.queries.length, 3);
  const occupied = dbWithResults({ occupied: true });
  await assert.rejects(verifyDatabase(occupied, approval), /application rows/);
  assert.equal(occupied.queries.length, 4);
  await verifyDatabase(dbWithResults(), approval);
});

test("signed-ledger preflight requires empty event tables and all three append-only triggers", async () => {
  const ledgerApproval = { ...approval, scope: LEDGER_SCOPE };
  for (const ledgers of [{ occupied: true }, { amendment_guard: false }, { assessment_guard: false }, { correction_guard: false }]) {
    const db = dbWithResults({ ledgers, scope: LEDGER_SCOPE });
    await assert.rejects(verifyDatabase(db, ledgerApproval), /both empty ledgers/);
    assert.equal(db.queries.length, 5);
  }
  await verifyDatabase(dbWithResults({ scope: LEDGER_SCOPE }), ledgerApproval);
});


test("canonical synthetic approval rejects separately installed authorization-ledger tables", async () => {
  for (const ledgerTables of [
    { assessment_ledger_present: true },
    { correction_ledger_present: true },
    { assessment_ledger_present: true, correction_ledger_present: true },
    { assessment_ledger_present: null }
  ]) {
    const db = dbWithResults({ ledgerTables });
    await assert.rejects(verifyDatabase(db, approval), /outside the approved scope/);
    assert.equal(db.queries.length, 5);
  }
  const canonical = dbWithResults();
  await verifyDatabase(canonical, approval);
  assert.equal(canonical.queries.length, 6);
  assert.match(canonical.queries[4], /to_regclass/);
  assert.match(canonical.queries[5], /pg_catalog.pg_class/);
});

test("canonical fixture rejects any extra or missing public relation before seeding", async () => {
  for (const relations of [
    [...expectedCanonicalRelations, "shadow_patient_table"],
    expectedCanonicalRelations.filter(name => name !== "patients"),
    [...expectedCanonicalRelations, "patients"],
    null,
    "{patients}",
  ]) {
    const db = dbWithResults({ catalog: { relations, routines: [] } });
    await assert.rejects(verifyDatabase(db, approval), /unapproved relations\/routines/);
    assert.equal(db.queries.length, 6);
  }
  await verifyDatabase(dbWithResults(), approval);
});

test("canonical fixture refuses any unexpected public routine", async () => {
  for (const routines of [["unreviewed_ledger_trigger"], ["custom_backend_function"], null, "[]"]) {
    const db = dbWithResults({ catalog: { relations: expectedCanonicalRelations, routines } });
    await assert.rejects(verifyDatabase(db, approval), /unapproved relations\/routines/);
  }
});

test("signed-ledger fixture accepts only the separately approved tables and routines", async () => {
  const ledgerApproval = { ...approval, scope: LEDGER_SCOPE };
  await verifyDatabase(dbWithResults({ scope: LEDGER_SCOPE }), ledgerApproval);
  for (const catalog of [
    { relations: expectedCanonicalRelations, routines: expectedLedgerRoutines },
    { relations: [...expectedLedgerRelations, "research_records"], routines: expectedLedgerRoutines },
    { relations: expectedLedgerRelations, routines: expectedLedgerRoutines.slice(1) },
    { relations: expectedLedgerRelations, routines: [...expectedLedgerRoutines, "unreviewed_authorizer"] },
    { relations: expectedLedgerRelations, routines: [ ...expectedLedgerRoutines, expectedLedgerRoutines[0] ] }
  ]) {
    const db = dbWithResults({ catalog, scope: LEDGER_SCOPE });
    await assert.rejects(verifyDatabase(db, ledgerApproval), /unapproved relations\/routines/);
    assert.equal(db.queries.length, 6);
  }
});
