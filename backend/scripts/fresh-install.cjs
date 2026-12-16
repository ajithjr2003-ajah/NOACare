"use strict";

/*
 * NOACare guarded fresh-install executor.
 *
 * This is a separate, manually invoked tool.
 * It never runs during application startup.
 *
 * Only permitted target:
 *   127.0.0.1:55433 / noacare_fresh_install_test
 *
 * The target must be genuinely empty.
 * Existing databases must use a separately reviewed upgrade path.
 *
 * Usage:
 *   node scripts/fresh-install.cjs --dry-run
 *   node scripts/fresh-install.cjs --apply
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");

const BACKEND = path.resolve(__dirname, "..");
const MIGRATIONS = path.join(BACKEND, "migrations");

const TARGET = Object.freeze({
  host: "127.0.0.1",
  port: 55433,
  database: "noacare_fresh_install_test",
  user: "noacare_isolated_admin"
});

const EXPECTED = Object.freeze({
  baseline: {
    file: "000_baseline_current_schema.sql",
    sha256: "A4C52185386409527BCE034AF33C14FDCBAAC7FAD2F0C1584802EEB2AB4BAAD0"
  },
  history: {
    file: "001_schema_migrations.sql",
    sha256: "813CB9186B5229FA085BB7D1BD3B4F0B4A044CF4395B17B48272929DA84A06BB"
  },
  legacy: [
    {
      file: "phase8b_assessment_version_and_amendment_ownership.sql",
      sha256: "A1A1167DE0493458C14E84C89E2589C3D64970214F6F139792F3D3A909171392"
    },
    {
      file: "phase14b_account_verification_audit.sql",
      sha256: "A4B14A037BFC2CF8EC2D0B353B272246D50FE819FA010D6D6DBED57022AAA9CE"
    }
  ]
});

const REQUIRED_TABLES = [
  "account_verification_audit",
  "assessment_amendments",
  "assessments",
  "healthcare_professionals",
  "patients",
  "users"
];

function fail(message) {
  console.error("\nFRESH-INSTALL BLOCKED: " + message);
  process.exitCode = 1;
  throw new Error(message);
}

function sha256(file) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(file))
    .digest("hex")
    .toUpperCase();
}

function verifyFile(entry) {
  const file = path.join(MIGRATIONS, entry.file);

  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    fail("Required migration file missing: " + entry.file);
  }

  const actual = sha256(file);

  if (actual !== entry.sha256) {
    fail("SHA-256 mismatch: " + entry.file);
  }

  console.log("PASS checksum: " + entry.file);
  return file;
}

function main() {
  const args = process.argv.slice(2);

  if (
    args.length !== 1 ||
    !["--dry-run", "--apply"].includes(args[0])
  ) {
    fail("Specify exactly one mode: --dry-run or --apply.");
  }

  const mode = args[0];

  // PHASE29.86 APPLY DISABLED
  // Legacy installer apply is blocked pending independent fresh-database review.
  if (mode === "--apply") {
    fail("PHASE29.86: --apply is disabled pending a separately reviewed fresh-database installer.");
  }

  console.log("\n========== NOACARE FRESH-INSTALL EXECUTOR ==========");
  console.log("Mode: " + mode);
  console.log("Target: " + TARGET.host + ":" + TARGET.port);
  console.log("Database: " + TARGET.database);
  console.log("Role: " + TARGET.user);

  if (process.env.NODE_ENV === "production") {
    fail("Production environment is forbidden.");
  }

  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim()) {
    fail("DATABASE_URL is forbidden in this isolated executor.");
  }

  if (process.env.NOACARE_TEST_MODE === "true") {
    fail("Application test mode is not a migration environment.");
  }

  console.log("\n[1] Verify migration source files");

  const baselineFile = verifyFile(EXPECTED.baseline);
  const historyFile = verifyFile(EXPECTED.history);

  for (const entry of EXPECTED.legacy) {
    verifyFile(entry);
  }

  const baseline = fs.readFileSync(baselineFile, "utf8");
  const history = fs.readFileSync(historyFile, "utf8");

  if (
    !baseline.includes("\\restrict") ||
    !baseline.includes("\\unrestrict")
  ) {
    fail("Expected PostgreSQL 19 dump guards are missing.");
  }

  if (!history.includes("CREATE TABLE public.schema_migrations")) {
    fail("Migration-history SQL is not the reviewed definition.");
  }

  console.log("\n[2] Verify baseline content");

  for (const table of REQUIRED_TABLES) {
    const pattern = new RegExp(
      "CREATE TABLE public\\." + table + "\\s*\\(",
      "i"
    );

    if (!pattern.test(baseline)) {
      fail("Baseline missing required table: " + table);
    }

    console.log("PASS baseline table: " + table);
  }

  console.log("\n[3] Migration plan");

  console.log("1. Connect only to the hard-coded isolated target.");
  console.log("2. Acquire transaction-scoped PostgreSQL advisory lock.");
  console.log("3. Verify database name, address, port, role and version.");
  console.log("4. Reject any existing public database objects.");
  console.log("5. Execute the canonical baseline.");
  console.log("6. Create migration history.");
  console.log("7. Register the baseline checksum.");
  console.log("8. Verify tables, indexes, sequences and constraints.");
  console.log("9. Commit everything as one transaction.");

  console.log("\nLegacy migrations:");
  console.log("Phase8B: preserved, NOT executed.");
  console.log("Phase14B: preserved, NOT executed.");

  if (mode === "--dry-run") {
    console.log("\n========== DRY-RUN PASSED ==========");
    console.log("No database connection opened.");
    console.log("No SQL executed.");
    return;
  }

  console.log("\n[4] Prepare guarded transactional SQL");

  const cleanedBaseline = baseline
    .split(/\r?\n/)
    .filter(line => !/^\s*\\(?:restrict|unrestrict)\b/.test(line))
    .join("\n");

  const preflight = `
SELECT pg_advisory_xact_lock(29451, 1);

DO $guard$
DECLARE
  object_count BIGINT;
BEGIN
  IF current_database() <> '${TARGET.database}' THEN
    RAISE EXCEPTION 'Unexpected database identity';
  END IF;

  IF current_user <> '${TARGET.user}' THEN
    RAISE EXCEPTION 'Unexpected database role';
  END IF;

  IF inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'Unexpected server address';
  END IF;

  IF inet_server_port() <> ${TARGET.port} THEN
    RAISE EXCEPTION 'Unexpected server port';
  END IF;

  IF current_setting('server_version_num')::integer < 190000 THEN
    RAISE EXCEPTION 'PostgreSQL 19 or newer is required';
  END IF;

  SELECT count(*)
    INTO object_count
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f');

  IF object_count <> 0 THEN
    RAISE EXCEPTION
      'Target database is not empty: % public objects found',
      object_count;
  END IF;
END
$guard$;
`;

  const postflight = `
DO $verify$
DECLARE
  table_count BIGINT;
  sequence_count BIGINT;
  index_count BIGINT;
  check_count BIGINT;
  foreign_key_count BIGINT;
  primary_key_count BIGINT;
  unique_count BIGINT;
BEGIN
  SELECT count(*) INTO table_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND c.relname = ANY(ARRAY[
      'account_verification_audit',
      'assessment_amendments',
      'assessments',
      'healthcare_professionals',
      'patients',
      'users'
    ]);

  IF table_count <> 6 THEN
    RAISE EXCEPTION 'Expected six baseline tables; found %', table_count;
  END IF;

  SELECT count(*) INTO sequence_count
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'S'
    AND c.relname = ANY(ARRAY[
      'account_verification_audit_id_seq',
      'assessment_amendments_id_seq',
      'assessments_id_seq',
      'healthcare_professionals_id_seq',
      'patients_id_seq',
      'users_id_seq'
    ]);

  IF sequence_count <> 6 THEN
    RAISE EXCEPTION 'Expected six baseline sequences; found %', sequence_count;
  END IF;

  SELECT count(*) INTO index_count
  FROM pg_index i
  JOIN pg_class t ON t.oid = i.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = ANY(ARRAY[
      'account_verification_audit',
      'assessment_amendments',
      'assessments',
      'healthcare_professionals',
      'patients',
      'users'
    ]);

  IF index_count <> 23 THEN
    RAISE EXCEPTION 'Expected 23 baseline indexes; found %', index_count;
  END IF;

  SELECT count(*) INTO check_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = ANY(ARRAY[
      'account_verification_audit',
      'assessment_amendments',
      'assessments',
      'healthcare_professionals',
      'patients',
      'users'
    ])
    AND c.contype = 'c';

  SELECT count(*) INTO foreign_key_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = ANY(ARRAY[
      'account_verification_audit',
      'assessment_amendments',
      'assessments',
      'healthcare_professionals',
      'patients',
      'users'
    ])
    AND c.contype = 'f'
    AND c.convalidated;

  SELECT count(*) INTO primary_key_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = ANY(ARRAY[
      'account_verification_audit',
      'assessment_amendments',
      'assessments',
      'healthcare_professionals',
      'patients',
      'users'
    ])
    AND c.contype = 'p';

  SELECT count(*) INTO unique_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = ANY(ARRAY[
      'account_verification_audit',
      'assessment_amendments',
      'assessments',
      'healthcare_professionals',
      'patients',
      'users'
    ])
    AND c.contype = 'u';

  IF check_count <> 10 OR foreign_key_count <> 8
     OR primary_key_count <> 6 OR unique_count <> 7 THEN
    RAISE EXCEPTION
      'Baseline constraint verification failed: checks %, FKs %, PKs %, unique %',
      check_count, foreign_key_count, primary_key_count, unique_count;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = ANY(ARRAY[
        'account_verification_audit',
        'assessment_amendments',
        'assessments',
        'healthcare_professionals',
        'patients',
        'users'
      ])
      AND c.contype IN ('c', 'f')
      AND NOT c.convalidated
  ) THEN
    RAISE EXCEPTION 'An unvalidated baseline constraint was found';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.schema_migrations
    WHERE version = '000_baseline_current_schema'
      AND checksum = lower('${EXPECTED.baseline.sha256}')
  ) THEN
    RAISE EXCEPTION 'Baseline history registration verification failed';
  END IF;
END
$verify$;
`;

  const migrationSql = [
    preflight,
    cleanedBaseline,
    history,
    `INSERT INTO public.schema_migrations
       (version, description, checksum)
     VALUES (
       '000_baseline_current_schema',
       'Canonical fresh-install baseline',
       lower('${EXPECTED.baseline.sha256}')
     );`,
    postflight
  ].join("\n\n");

  const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "noacare-fresh-install-")
  );

  const sqlFile = path.join(tempDir, "fresh-install.sql");

  try {
    fs.writeFileSync(sqlFile, migrationSql, {
      encoding: "utf8",
      flag: "wx"
    });

    const psql = "C:\\Program Files\\PostgreSQL\\19\\bin\\psql.exe";

    if (!fs.existsSync(psql)) {
      fail("PostgreSQL 19 psql.exe was not found.");
    }

    console.log("\n[5] Execute one guarded transaction");
    console.log("Any preflight or verification error causes rollback.");
    console.log("The target must be empty; populated targets are rejected.");

    const result = spawnSync(psql, [
      "-X",
      "-h", TARGET.host,
      "-p", String(TARGET.port),
      "-U", TARGET.user,
      "-d", TARGET.database,
      "-v", "ON_ERROR_STOP=1",
      "--single-transaction",
      "-f", sqlFile
    ], {
      stdio: "inherit",
      windowsHide: true
    });

    if (result.error) {
      fail("Could not launch psql: " + result.error.message);
    }

    if (result.status !== 0) {
      fail(
        "psql exited with status " + result.status +
        ". Transaction was not committed."
      );
    }

    console.log("\n========== FRESH INSTALL PASSED ==========");
    console.log("Baseline and history were applied transactionally.");
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (_) {
      console.error("Warning: temporary SQL cleanup requires attention.");
    }
  }
}

try {
  main();
} catch (error) {
  if (!process.exitCode) process.exitCode = 1;
}