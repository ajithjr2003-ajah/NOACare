"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateProductionEnv
} = require("../config/validateProductionEnv");

function validEnv(overrides = {}) {
  return {
    NODE_ENV: "production",
    NOACARE_TEST_MODE: "false",
    JWT_SECRET: "test-only-secret-with-at-least-32-characters",
    DATABASE_URL:
      "postgresql://test_user:test_password@example-pooler.us-east-2.aws.neon.tech/noacare?sslmode=verify-full&channel_binding=require",
    FRONTEND_URL: "https://noacare.example",
    FRONTEND_URLS: "https://admin.noacare.example",
    NOACARE_ADMIN_USER_IDS: "1001,1002",
    ...overrides
  };
}

test("accepts a valid production configuration", () => {
  assert.equal(validateProductionEnv(validEnv()), true);
});

test("rejects non-production NODE_ENV", () => {
  assert.throws(
    () => validateProductionEnv(validEnv({ NODE_ENV: "development" })),
    /NODE_ENV must be production/
  );
});

test("rejects production test mode", () => {
  assert.throws(
    () => validateProductionEnv(validEnv({ NOACARE_TEST_MODE: "true" })),
    /Test mode must not be enabled/
  );
});

test("rejects a missing database URL", () => {
  assert.throws(
    () => validateProductionEnv(validEnv({ DATABASE_URL: "" })),
    /DATABASE_URL is required/
  );
});

test("rejects non-Neon database hosts", () => {
  assert.throws(
    () => validateProductionEnv(validEnv({
      DATABASE_URL:
        "postgresql://user:pass@db.example.com/noacare?sslmode=verify-full&channel_binding=require"
    })),
    /Neon hostname/
  );
});

test("rejects missing full certificate verification", () => {
  assert.throws(
    () => validateProductionEnv(validEnv({
      DATABASE_URL:
        "postgresql://user:pass@example-pooler.us-east-2.aws.neon.tech/noacare?sslmode=require&channel_binding=require"
    })),
    /sslmode=verify-full/
  );
});

test("accepts verified TLS without the unsupported channel_binding URL requirement", () => {
  assert.equal(
    validateProductionEnv(validEnv({
      DATABASE_URL:
        "postgresql://user:pass@example-pooler.us-east-2.aws.neon.tech/noacare?sslmode=verify-full"
    })),
    true
  );
});

test("rejects short JWT secrets", () => {
  assert.throws(
    () => validateProductionEnv(validEnv({ JWT_SECRET: "short" })),
    /at least 32 characters/
  );
});

test("rejects HTTP frontend origins", () => {
  assert.throws(
    () => validateProductionEnv(validEnv({
      FRONTEND_URL: "http://noacare.example"
    })),
    /exact HTTPS origin/
  );
});

test("rejects frontend URLs containing paths", () => {
  assert.throws(
    () => validateProductionEnv(validEnv({
      FRONTEND_URL: "https://noacare.example/dashboard"
    })),
    /exact HTTPS origin/
  );
});

test("rejects missing administrator allowlist", () => {
  assert.throws(
    () => validateProductionEnv(validEnv({
      NOACARE_ADMIN_USER_IDS: ""
    })),
    /comma-separated valid positive PostgreSQL BIGINT user IDs/
  );
});

test("rejects malformed administrator IDs", () => {
  assert.throws(
    () => validateProductionEnv(validEnv({
      NOACARE_ADMIN_USER_IDS: "1001,admin"
    })),
    /comma-separated valid positive PostgreSQL BIGINT user IDs/
  );
});
test("accepts the maximum PostgreSQL BIGINT administrator ID", () => {
  assert.equal(
    validateProductionEnv(validEnv({
      NOACARE_ADMIN_USER_IDS: "9223372036854775807"
    })),
    true
  );
});

test("rejects zero and administrator IDs above PostgreSQL BIGINT range", () => {
  for (const invalidIds of ["0", "9223372036854775808", "1001,9223372036854775808"]) {
    assert.throws(
      () => validateProductionEnv(validEnv({
        NOACARE_ADMIN_USER_IDS: invalidIds
      })),
      /valid positive PostgreSQL BIGINT user IDs/
    );
  }
});
test("rejects ambiguous sslmode and query connection target overrides", () => {
  const url = validEnv().DATABASE_URL;
  for (const suffix of ["&sslmode=disable", "&sslmode=verify-full"]) {
    assert.throws(() => validateProductionEnv(validEnv({ DATABASE_URL: url + suffix })), /sslmode=verify-full exactly once/);
  }
  for (const suffix of ["&host=other.invalid", "&hostaddr=127.0.0.1", "&port=1234", "&user=other", "&password=synthetic", "&dbname=other", "&ssl=0"]) {
    assert.throws(() => validateProductionEnv(validEnv({ DATABASE_URL: url + suffix })), /must not override/);
  }
});

test("rejects universal trusted proxy CIDRs while allowing bounded routes", () => {
  const { resolveTrustProxySetting } = require("../security/trustProxyPolicy");
  for (const trust of ["0.0.0.0/0", "::/0", "loopback,0.0.0.0/0", "0.0.0.0/00"]) {
    assert.throws(() => validateProductionEnv(validEnv({ TRUST_PROXY: trust })), /TRUST_PROXY/);
  }
  assert.equal(resolveTrustProxySetting({ NODE_ENV: "production" }), 1);
  assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "10.0.0.0/8" }), "10.0.0.0/8");
  assert.equal(resolveTrustProxySetting({ TRUST_PROXY: "2001:db8::/32" }), "2001:db8::/32");
});
