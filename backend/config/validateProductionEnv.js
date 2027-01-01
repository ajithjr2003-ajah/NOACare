"use strict";

function validateProductionEnv(env = process.env) {
  const errors = [];

  if (env.NODE_ENV !== "production") {
    errors.push("NODE_ENV must be production.");
  }

  if (env.NOACARE_TEST_MODE === "true") {
    errors.push("Test mode must not be enabled in production.");
  }

  const jwtSecret = env.JWT_SECRET;
  if (typeof jwtSecret !== "string" || jwtSecret.length < 32) {
    errors.push("JWT_SECRET must contain at least 32 characters.");
  }

  const rawDatabaseUrl = env.DATABASE_URL;
  if (!rawDatabaseUrl || typeof rawDatabaseUrl !== "string") {
    errors.push("DATABASE_URL is required.");
  } else {
    try {
      const databaseUrl = new URL(rawDatabaseUrl);

      if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
        errors.push("DATABASE_URL must use PostgreSQL.");
      }

      if (!databaseUrl.hostname.endsWith(".neon.tech")) {
        errors.push("DATABASE_URL must use a Neon hostname.");
      }

      if (!databaseUrl.username || !databaseUrl.password) {
        errors.push("DATABASE_URL must contain database credentials.");
      }

      if (!databaseUrl.pathname || databaseUrl.pathname === "/") {
        errors.push("DATABASE_URL must identify a database.");
      }

      const sslModes = databaseUrl.searchParams.getAll("sslmode");
      if (sslModes.length !== 1 || sslModes[0] !== "verify-full") {
        errors.push("DATABASE_URL must include sslmode=verify-full exactly once.");
      }

      // pg-connection-string interprets query parameters as connection options.
      // Refuse alternate connection targets/credentials that bypass URL checks.
      const forbiddenOverrides = new Set(["host", "hostaddr", "port", "user", "password", "database", "dbname", "ssl"]);
      if ([...databaseUrl.searchParams.keys()].some(key => forbiddenOverrides.has(key.toLowerCase()))) {
        errors.push("DATABASE_URL must not override the connection target, credentials, or TLS via query parameters.");
      }


    } catch {
      errors.push("DATABASE_URL is not a valid PostgreSQL URL.");
    }
  }

  const rawOrigins = [
    env.FRONTEND_URL,
    ...(env.FRONTEND_URLS || "").split(",")
  ].filter((value) => typeof value === "string" && value.trim().length > 0);

  if (!env.FRONTEND_URL || !env.FRONTEND_URL.trim()) {
    errors.push("FRONTEND_URL is required.");
  }

  if (rawOrigins.length === 0) {
    errors.push("At least one frontend origin is required.");
  }

  for (const rawOrigin of rawOrigins) {
    const value = rawOrigin.trim();

    try {
      const originUrl = new URL(value);

      if (
        originUrl.protocol !== "https:" ||
        originUrl.origin !== value ||
        originUrl.username ||
        originUrl.password
      ) {
        errors.push("Every production frontend origin must be an exact HTTPS origin.");
        break;
      }
    } catch {
      errors.push("A production frontend origin is invalid.");
      break;
    }
  }

  const adminIds = env.NOACARE_ADMIN_USER_IDS;
  const {
    normalizePositivePgBigIntId,
  } = require("../security/positivePgBigIntId");
  const {
    resolveTrustProxySetting,
  } = require("../security/trustProxyPolicy");

  try {
    resolveTrustProxySetting(env);
  } catch (trustProxyError) {
    errors.push(trustProxyError.message);
  }

  // NOACare 1.33: Application-level admin workflows are retired;
  // NOACARE_ADMIN_USER_IDS is optional and only format-checked if still configured.
  if (
    typeof adminIds === "string" &&
    adminIds.trim() &&
    adminIds.split(",").some(
      (value) => !normalizePositivePgBigIntId(value.trim())
    )
  ) {
    errors.push("NOACARE_ADMIN_USER_IDS, when provided, must contain comma-separated valid positive PostgreSQL BIGINT user IDs.");
  }

  if (errors.length > 0) {
    const error = new Error(
      "NOACare production environment validation failed: " +
      errors.join(" ")
    );
    error.code = "NOACARE_PRODUCTION_ENV_INVALID";
    throw error;
  }

  return true;
}

module.exports = { validateProductionEnv };