"use strict";

const { Pool } = require("pg");

const isTestMode = process.env.NOACARE_TEST_MODE === "true";
const isIsolatedTestMode = process.env.NOACARE_ISOLATED_TEST_MODE === "true";
const isProduction = process.env.NODE_ENV === "production";

if (isProduction && (isTestMode || isIsolatedTestMode)) {
  throw new Error("DATABASE SAFETY ERROR: Test modes cannot run in production.");
}

if (isIsolatedTestMode) {
  if (
    process.env.NOACARE_TEST_MODE !== "true" ||
    process.env.DB_HOST !== "127.0.0.1" ||
    Number(process.env.DB_PORT) !== 55433 ||
    process.env.DB_NAME !== "noacare_fresh_install_test" ||
    process.env.DB_USER !== "noacare_isolated_admin" ||
    process.env.DATABASE_URL?.trim() ||
    process.env.DB_PASSWORD?.trim()
  ) {
    throw new Error(
      "ISOLATED TEST SAFETY ERROR: Only the designated local isolated database is permitted."
    );
  }
} else if (isTestMode) {
  if (process.env.DB_NAME !== "noacare_test") {
    throw new Error(
      "TEST SAFETY ERROR: Test mode can only use noacare_test."
    );
  }

  if (
    process.env.DB_HOST !== "localhost" ||
    Number(process.env.DB_PORT) !== 5433 ||
    process.env.DATABASE_URL?.trim()
  ) {
    throw new Error(
      "TEST SAFETY ERROR: Test mode requires local PostgreSQL on port 5433 and forbids DATABASE_URL."
    );
  }
}

function normalizePostgresConnectionString(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return rawUrl;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === "localhost" || host === "127.0.0.1" || host === "::1";
    if (!isLocal) {
      const currentMode = (parsed.searchParams.get("sslmode") || "").toLowerCase();
      if (
        !currentMode ||
        currentMode === "require" ||
        currentMode === "prefer" ||
        currentMode === "verify-ca"
      ) {
        parsed.searchParams.set("sslmode", "verify-full");
      }
    }
    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

let poolConfig;

if (isProduction) {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      "PRODUCTION CONFIGURATION ERROR: DATABASE_URL is required."
    );
  }

  // sslmode=verify-full preserves TLS certificate and hostname verification
  // without triggering node-postgres sslmode=require compatibility warnings.
  // enableChannelBinding prefers SCRAM-SHA-256-PLUS when the server offers it.
  poolConfig = {
    connectionString: normalizePostgresConnectionString(process.env.DATABASE_URL),
    enableChannelBinding: true,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
  };
} else if (!isTestMode && !isIsolatedTestMode && process.env.DATABASE_URL?.trim()) {
  poolConfig = {
    connectionString: normalizePostgresConnectionString(process.env.DATABASE_URL),
    enableChannelBinding: true,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
  };
} else {
  poolConfig = {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000
  };
}

const pool = new Pool(poolConfig);

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL error:", error.message);
});

module.exports = pool;
module.exports.normalizePostgresConnectionString = normalizePostgresConnectionString;
