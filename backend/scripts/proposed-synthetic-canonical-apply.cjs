"use strict";

const { createHash, createPublicKey, verify } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { spawnSync } = require("node:child_process");
const { TARGET } = require("./synthetic-db-preflight.cjs");

// Adoption requires a distinct, reviewed source change and a receipt for its final bytes.
const POLICY_ADOPTED = false;
const POLICY_ID = "NOACARE-SYNTHETIC-CANONICAL-01";
const policyPath = resolve(__dirname, "../../pilot/NOACare_Proposed_Synthetic_Database_Testing_Policy.md");
const pinned = Object.freeze({
  "000_baseline_current_schema.sql": "a4c52185386409527bce034af33c14fdcbaac7fad2f0c1584802eeb2ab4baad0",
  "001_schema_migrations.sql": "813cb9186b5229fa085bb7d1bd3b4f0b4a044cf4395b17b48272929da84a06bb",
  "phase8b_assessment_version_and_amendment_ownership.sql": "a1a1167de0493458c14e84c89e2589c3d64970214f6f139792f3d3a909171392",
  "phase14b_account_verification_audit.sql": "a4b14a037bfc2cf8ec2d0b353b272246d50fe819fa010d6d6dbed57022aaa9ce"
});
const hash = value => createHash("sha256").update(value).digest("hex");

function readPinnedSql() {
  return Object.fromEntries(Object.entries(pinned).map(([name, digest]) => {
    const bytes = readFileSync(resolve(__dirname, "../migrations", name));
    if (hash(bytes) !== digest) throw new Error(`Canonical hash mismatch for ${name}`);
    // psql only strips a BOM at the beginning of its input file.
    return [name, bytes.toString("utf8").replace(/^\uFEFF/, "")];
  }));
}

function verifyReceipt(bytes, signature, publicPem, fingerprint, now = Date.now()) {
  const key = createPublicKey(publicPem);
  if (key.asymmetricKeyType !== "ed25519" ||
      hash(key.export({ type: "spki", format: "der" })) !== fingerprint ||
      !verify(null, bytes, key, signature)) {
    throw new Error("Independent approval signature or trusted fingerprint did not verify");
  }
  const receipt = JSON.parse(bytes.toString("utf8"));
  const from = Date.parse(receipt.validFrom);
  const until = Date.parse(receipt.validUntil);
  if (receipt.policyId !== POLICY_ID || receipt.policySha256 !== hash(readFileSync(policyPath)) ||
      receipt.runnerSha256 !== hash(readFileSync(__filename)) ||
      typeof receipt.psqlSha256 !== "string" || !/^[a-f0-9]{64}$/.test(receipt.psqlSha256) ||
      !Number.isFinite(from) || !Number.isFinite(until) || from > now || until <= now ||
      typeof receipt.controlOwner !== "string" || !receipt.controlOwner.trim() ||
      typeof receipt.independentReviewer !== "string" || !receipt.independentReviewer.trim() ||
      receipt.controlOwner.trim().toLowerCase() === receipt.independentReviewer.trim().toLowerCase() ||
      receipt.host !== TARGET.host || receipt.port !== TARGET.port ||
      receipt.database !== TARGET.database || receipt.role !== TARGET.user ||
      typeof receipt.systemIdentifier !== "string" || !/^[1-9]\d{0,19}$/.test(receipt.systemIdentifier) ||
      typeof receipt.databaseOid !== "string" || !/^[1-9]\d{0,9}$/.test(receipt.databaseOid) ||
      Object.keys(receipt.migrationSha256 ?? {}).length !== Object.keys(pinned).length ||
      Object.entries(pinned).some(([name, digest]) => receipt.migrationSha256?.[name] !== digest)) {
    throw new Error("Approval does not bind the current policy, runner, migration set and disposable instance");
  }
  return receipt;
}

function buildTransaction(sql, receipt) {
  // Identity values are restricted to decimal strings by verifyReceipt.
  return `
DO $guard$
BEGIN
  IF pg_catalog.current_database() <> '${TARGET.database}' OR current_user <> '${TARGET.user}'
     OR pg_catalog.host(pg_catalog.inet_server_addr()) IS DISTINCT FROM '${TARGET.host}'
     OR pg_catalog.inet_server_port() IS DISTINCT FROM ${TARGET.port}
     OR (SELECT oid::text FROM pg_catalog.pg_database WHERE datname = pg_catalog.current_database())
        IS DISTINCT FROM '${receipt.databaseOid}'
     OR (SELECT system_identifier::text FROM pg_catalog.pg_control_system())
        IS DISTINCT FROM '${receipt.systemIdentifier}'
     OR NOT pg_catalog.pg_try_advisory_xact_lock(1681205204, 3812)
     OR EXISTS (SELECT FROM pg_catalog.pg_namespace WHERE nspname NOT IN ('public', 'information_schema')
                AND nspname !~ '^pg_(catalog|toast|temp)(_|$)')
     OR EXISTS (SELECT FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON c.relnamespace=n.oid
                WHERE n.nspname='public')
     OR EXISTS (SELECT FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON p.pronamespace=n.oid
                WHERE n.nspname='public')
  THEN RAISE EXCEPTION 'Disposable database identity, lock or empty-schema check failed';
  END IF;
END
$guard$;
SELECT 'PASS disposable target verified' AS verification;
${sql["000_baseline_current_schema.sql"]}
SELECT 'PASS canonical baseline applied within guarded transaction' AS verification;
${sql["001_schema_migrations.sql"]}
INSERT INTO public.schema_migrations (version, description, checksum)
VALUES ('000_baseline_current_schema', 'Verified disposable canonical baseline', '${pinned["000_baseline_current_schema.sql"]}');
DO $postflight$
BEGIN
  IF EXISTS (SELECT FROM unnest(ARRAY['patients','assessments','assessment_amendments','healthcare_professionals',
                                    'users','account_verification_audit','schema_migrations']) AS t(name)
             WHERE pg_catalog.to_regclass('public.' || name) IS NULL)
  THEN RAISE EXCEPTION 'Required canonical relations missing';
  END IF;
END
$postflight$;
SELECT 'PASS required relations and baseline migration history recorded; independent catalog parity pending' AS verification;
`;
}

function main(env = process.env, args = process.argv.slice(2)) {
  if (env.NODE_ENV === "production" ||
      Object.keys(env).some(key => /^(?:DATABASE_URL$|NEON_|DB_|PG)/i.test(key) && String(env[key]).trim())) {
    throw new Error("Production, Neon and PostgreSQL connection overrides are forbidden");
  }
  if (args.length !== 1 || !["--verify-sources", "--apply-reviewed-fixture"].includes(args[0])) {
    throw new Error("Specify --verify-sources or --apply-reviewed-fixture");
  }
  if (args[0] === "--apply-reviewed-fixture" && !POLICY_ADOPTED) {
    throw new Error("Proposed development policy is not adopted. No database connection or SQL execution.");
  }
  const sql = readPinnedSql();
  console.log(JSON.stringify({ policy: POLICY_ID, adopted: POLICY_ADOPTED, target: TARGET, verifiedHashes: pinned }));
  if (args[0] === "--verify-sources") return;
  const receipt = verifyReceipt(
    readFileSync(env.NOACARE_FIXTURE_APPROVAL_JSON),
    readFileSync(env.NOACARE_FIXTURE_APPROVAL_SIGNATURE),
    readFileSync(env.NOACARE_FIXTURE_APPROVER_PUBLIC_KEY),
    env.NOACARE_FIXTURE_TRUSTED_APPROVER_FINGERPRINT
  );
  const executable = env.NOACARE_REVIEWED_PSQL;
  if (!executable || resolve(executable) !== executable || hash(readFileSync(executable)) !== receipt.psqlSha256) {
    throw new Error("psql path or binary hash differs from the reviewed executable");
  }
  const run = spawnSync(executable, [
    "--no-psqlrc", "--no-password", "--set=ON_ERROR_STOP=1", "--single-transaction", "--file=-",
    "--host", TARGET.host, "--port", String(TARGET.port), "--username", TARGET.user, "--dbname", TARGET.database
  ], { input: buildTransaction(sql, receipt), encoding: "utf8", env: { PGCONNECT_TIMEOUT: "5" }, timeout: 60000 });
  process.stdout.write(run.stdout ?? "");
  process.stderr.write(run.stderr ?? "");
  if (run.error || run.status !== 0) throw new Error("Disposable fixture apply failed; inspect logs and dispose fixture");
  console.log("PASS psql transaction completed. Independent installed-schema comparison remains required.");
}

if (require.main === module) {
  try { main(); } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { buildTransaction, main, pinned, readPinnedSql, verifyReceipt };
