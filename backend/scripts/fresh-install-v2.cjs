"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const os = require("os");
const { spawnSync } = require("child_process");

const BACKEND = path.resolve(__dirname, "..");
const MIGRATIONS = path.join(BACKEND, "migrations");

const TARGET = Object.freeze({
  host: "127.0.0.1",
  port: 55433,
  database: "noacare_fresh_install_test",
  user: "noacare_isolated_admin"
});

const EXPECTED = [
  ["000_baseline_current_schema.sql",
   "A4C52185386409527BCE034AF33C14FDCBAAC7FAD2F0C1584802EEB2AB4BAAD0"],
  ["001_schema_migrations.sql",
   "813CB9186B5229FA085BB7D1BD3B4F0B4A044CF4395B17B48272929DA84A06BB"],
  ["phase8b_assessment_version_and_amendment_ownership.sql",
   "A1A1167DE0493458C14E84C89E2589C3D64970214F6F139792F3D3A909171392"],
  ["phase14b_account_verification_audit.sql",
   "A4B14A037BFC2CF8EC2D0B353B272246D50FE819FA010D6D6DBED57022AAA9CE"]
];

const TABLES = [
  "account_verification_audit",
  "assessment_amendments",
  "assessments",
  "healthcare_professionals",
  "patients",
  "users"
];

function stop(message) {
  throw new Error(message);
}

function hash(file) {
  return crypto.createHash("sha256")
    .update(fs.readFileSync(file))
    .digest("hex").toUpperCase();
}

function verifySources() {
  const files = [];

  for (const [name, expectedHash] of EXPECTED) {
    const file = path.join(MIGRATIONS, name);

    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      stop("Missing migration file: " + name);
    }

    if (hash(file) !== expectedHash) {
      stop("Migration checksum mismatch: " + name);
    }

    console.log("PASS source checksum: " + name);
    files.push(file);
  }

  return files;
}

function main() {
  const args = process.argv.slice(2);

  if (args.length !== 1 ||
      !["--dry-run", "--apply"].includes(args[0])) {
    stop("Specify exactly one mode: --dry-run or --apply.");
  }

  const mode = args[0];

  if (process.env.NODE_ENV === "production") {
    stop("Production environment is forbidden.");
  }

  if (process.env.DATABASE_URL &&
      process.env.DATABASE_URL.trim()) {
    stop("DATABASE_URL is forbidden.");
  }

  if (process.env.NOACARE_TEST_MODE === "true") {
    stop("Application test mode is forbidden.");
  }

  console.log("\nNOACare guarded V2 executor");
  console.log("Mode: " + mode);
  console.log("Target: " + TARGET.host + ":" + TARGET.port);
  console.log("Database: " + TARGET.database);
  console.log("Role: " + TARGET.user);

  const files = verifySources();
  const baseline = fs.readFileSync(files[0], "utf8");
  const history = fs.readFileSync(files[1], "utf8");

  if (!baseline.includes("\\restrict") ||
      !baseline.includes("\\unrestrict")) {
    stop("Reviewed PostgreSQL dump guards are missing.");
  }

  if (!history.includes("CREATE TABLE public.schema_migrations")) {
    stop("Migration history definition does not match review.");
  }

  for (const table of TABLES) {
    const pattern = new RegExp(
      "CREATE TABLE public\\." + table + "\\s*\\(", "i"
    );

    if (!pattern.test(baseline)) {
      stop("Baseline table missing: " + table);
    }

    console.log("PASS baseline table: " + table);
  }

  console.log("\nLegacy migration files are preserved, not replayed.");

  if (mode === "--dry-run") {
    console.log("\nDRY-RUN PASSED");
    console.log("No database connection or SQL execution.");
    return;
  }

  // The apply path is intentionally disabled until the independent
  // schema manifest and postflight definition comparison are approved.
  stop(
    "V2 APPLY LOCKED: independent exact schema verification " +
    "has not yet been approved. Use --dry-run only."
  );
}

try {
  main();
} catch (error) {
  console.error("\nV2 EXECUTOR BLOCKED: " + error.message);
  process.exitCode = 1;
}