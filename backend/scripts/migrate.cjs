"use strict";

/*
 * NOACare migration preparation runner.
 *
 * Current supported operation:
 *   node scripts/migrate.cjs --environment=test --dry-run
 *
 * This version NEVER connects to PostgreSQL and NEVER executes SQL.
 * Apply functionality is intentionally not implemented.
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const dotenv = require("dotenv");

const BACKEND = path.resolve(__dirname, "..");
const ROOT = path.resolve(BACKEND, "..");
const MIGRATIONS = path.join(BACKEND, "migrations");

const BASELINE = path.join(
  MIGRATIONS,
  "000_baseline_current_schema.sql"
);

const HISTORY_SQL = path.join(
  MIGRATIONS,
  "001_schema_migrations.sql"
);

const EXPECTED_BASELINE_SHA256 =
  "A4C52185386409527BCE034AF33C14FDCBAAC7FAD2F0C1584802EEB2AB4BAAD0";

function stop(message) {
  console.error(`MIGRATION DRY-RUN BLOCKED: ${message}`);
  process.exit(1);
}

function sha256(filePath) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(filePath))
    .digest("hex")
    .toUpperCase();
}

function requireFile(filePath) {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    stop(`Required file missing: ${path.basename(filePath)}`);
  }
}

function main() {
  const args = process.argv.slice(2);

  if (
    args.length !== 2 ||
    !args.includes("--environment=test") ||
    !args.includes("--dry-run")
  ) {
    stop(
      "Only --environment=test --dry-run is supported. " +
      "No apply or production mode exists in this version."
    );
  }

  const envPath = path.join(BACKEND, ".env.test");

  requireFile(envPath);
  requireFile(BASELINE);
  requireFile(HISTORY_SQL);

  const envResult = dotenv.config({
    path: envPath,
    override: true,
    quiet: true
  });

  if (envResult.error) {
    stop("Unable to load the isolated test environment.");
  }

  // Exact test-only environment guards.
  if (process.env.NOACARE_TEST_MODE !== "true") {
    stop("NOACARE_TEST_MODE must be true in .env.test.");
  }

  if (
    process.env.DB_NAME !== "noacare_test" ||
    process.env.DB_HOST !== "localhost" ||
    Number(process.env.DB_PORT) !== 5433
  ) {
    stop("Test database identity does not match the approved local target.");
  }

  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim()) {
    stop("DATABASE_URL is forbidden in this test-only runner.");
  }

  if (process.env.NODE_ENV === "production") {
    stop("Production environment is forbidden.");
  }

  const baselineHash = sha256(BASELINE);

  if (baselineHash !== EXPECTED_BASELINE_SHA256) {
    stop("Canonical baseline checksum does not match the verified snapshot.");
  }

  const baselineText = fs.readFileSync(BASELINE, "utf8");
  const historyText = fs.readFileSync(HISTORY_SQL, "utf8");

  const requiredTables = [
    "account_verification_audit",
    "assessment_amendments",
    "assessments",
    "healthcare_professionals",
    "patients",
    "users"
  ];

  for (const table of requiredTables) {
    const pattern = new RegExp(
      `CREATE TABLE public\\.${table}\\s*\\(`,
      "i"
    );

    if (!pattern.test(baselineText)) {
      stop(`Baseline is missing required table: ${table}`);
    }
  }

  if (!baselineText.includes("\\restrict") ||
      !baselineText.includes("\\unrestrict")) {
    stop("Expected PostgreSQL 19 dump client guards were not found.");
  }

  if (!historyText.includes("CREATE TABLE public.schema_migrations")) {
    stop("Migration-history SQL does not define public.schema_migrations.");
  }

  if (
    !historyText.includes("version TEXT PRIMARY KEY") ||
    !historyText.includes("checksum CHAR(64)") ||
    !historyText.includes("applied_at TIMESTAMPTZ")
  ) {
    stop("Migration-history table definition is incomplete.");
  }

  const legacyMigrations = [
    "phase8b_assessment_version_and_amendment_ownership.sql",
    "phase14b_account_verification_audit.sql"
  ];

  for (const file of legacyMigrations) {
    requireFile(path.join(MIGRATIONS, file));
  }

  console.log("\n========== NOACARE MIGRATION DRY-RUN ==========");
  console.log("Mode: DRY RUN ONLY");
  console.log("Environment: isolated test configuration");
  console.log("Database target: localhost:5433 / noacare_test");
  console.log("Database connection: NOT CREATED");
  console.log("SQL execution: NOT PERFORMED");

  console.log("\n[1] Canonical baseline");
  console.log("File: 000_baseline_current_schema.sql");
  console.log(`SHA256: ${baselineHash}`);
  console.log("Status: checksum verified");

  console.log("\n[2] Migration-history definition");
  console.log("File: 001_schema_migrations.sql");
  console.log("Target: public.schema_migrations");
  console.log("Status: structure verified");

  console.log("\n[3] Fresh-install execution plan (NOT EXECUTED)");
  console.log("1. Verify a genuinely empty disposable database.");
  console.log("2. Apply the canonical baseline using PostgreSQL psql.");
  console.log("3. Create schema_migrations in the same transaction.");
  console.log("4. Record the baseline version and checksum.");
  console.log("5. Verify all six tables and their constraints.");

  console.log("\n[4] Legacy migrations");
  for (const file of legacyMigrations) {
    console.log(`Preserved, NOT scheduled: ${file}`);
  }

  console.log("\n[5] Existing database upgrade");
  console.log("Not implemented. Requires a separate reviewed migration.");

  console.log("\n========== DRY-RUN PASSED ==========");
  console.log("No PostgreSQL connection was opened.");
  console.log("No SQL was executed.");
  console.log("No database or patient data was modified.");
}

main();
