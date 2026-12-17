"use strict";

const path = require("path");
const dotenv = require("dotenv");

// Refuse inherited production database configuration before loading anything.
if (process.env.DATABASE_URL?.trim()) {
  console.error("ISOLATED STARTUP BLOCKED: DATABASE_URL is present.");
  process.exit(1);
}

if (process.env.NODE_ENV === "production") {
  console.error("ISOLATED STARTUP BLOCKED: Production mode is forbidden.");
  process.exit(1);
}

// Reuse non-database test settings, then override every database target.
const result = dotenv.config({
  path: path.join(__dirname, ".env.test"),
  override: true
});

if (result.error) {
  console.error("ISOLATED STARTUP FAILED: .env.test could not be loaded.");
  process.exit(1);
}

// Reject a database URL even if it was introduced by the loaded file.
if (process.env.DATABASE_URL?.trim()) {
  console.error("ISOLATED STARTUP BLOCKED: DATABASE_URL is forbidden.");
  process.exit(1);
}

if (process.env.NODE_ENV === "production") {
  console.error("ISOLATED STARTUP BLOCKED: Production mode is forbidden.");
  process.exit(1);
}

process.env.NOACARE_TEST_MODE = "true";
process.env.NOACARE_ISOLATED_TEST_MODE = "true";

process.env.DB_HOST = "127.0.0.1";
process.env.DB_PORT = "55433";
process.env.DB_NAME = "noacare_fresh_install_test";
process.env.DB_USER = "noacare_isolated_admin";

// The isolated cluster uses its temporary local trust authentication.
delete process.env.DB_PASSWORD;

process.env.PORT = "5001";
process.env.NODE_ENV = "development";

console.log("NOACare isolated test startup");
console.log("Database target: designated isolated local database");
console.log("Backend bind: 127.0.0.1");
console.log("Backend port: 5001");

require("./server");
