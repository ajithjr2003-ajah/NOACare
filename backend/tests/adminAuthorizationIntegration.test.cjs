"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const jwt = require("jsonwebtoken");
const express = require("express");

// Synthetic test-only accounts. No database connection is used.
const accounts = new Map([
  ["7001", { id: "7001", account_status: "active", token_version: 0 }],
  ["7002", { id: "7002", account_status: "active", token_version: 0 }],
  ["7003", { id: "7003", account_status: "active", token_version: 0 }],
  ["7004", { id: "7004", account_status: "pending", token_version: 0 }]
]);

const mockPool = {
  query: async (sql, params) => {
    if (
      typeof sql === "string" &&
      sql.includes("FROM healthcare_professionals") &&
      sql.includes("WHERE id = $1")
    ) {
      const account = accounts.get(String(params[0]));

      return account
        ? { rowCount: 1, rows: [{ ...account }] }
        : { rowCount: 0, rows: [] };
    }

    throw new Error("Unexpected database query in authorization integration test.");
  }
};

// Replace only the database module before loading the real middleware/router.
const dbPath = require.resolve("../config/db");
const dbModule = new Module(dbPath);
dbModule.filename = dbPath;
dbModule.loaded = true;
dbModule.exports = mockPool;
require.cache[dbPath] = dbModule;

const JWT_SECRET = "NOACare-integration-test-secret-only-not-production";

process.env.JWT_SECRET = JWT_SECRET;

const adminRouter = require("../routes/adminAccounts");

function makeToken(id, tokenVersion = 0) {
  return jwt.sign(
    {
      role: "pharmacist",
      tokenVersion
    },
    JWT_SECRET,
    {
      subject: String(id),
      issuer: "NOACare",
      audience: "NOACare-API",
      expiresIn: "5m"
    }
  );
}

test("real admin middleware chain enforces authentication, active status, allowlist and rate limits", async (t) => {
  const originalAllowlist = process.env.NOACARE_ADMIN_USER_IDS;

  const app = express();
  app.use("/api/admin", adminRouter);

  const server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });

    if (originalAllowlist === undefined) {
      delete process.env.NOACARE_ADMIN_USER_IDS;
    } else {
      process.env.NOACARE_ADMIN_USER_IDS = originalAllowlist;
    }
  });

  const address = server.address();
  const url = `http://127.0.0.1:${address.port}/api/admin/access`;

  async function request(token) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    return fetch(url, { headers });
  }

  // 1. Missing token must be rejected.
  process.env.NOACARE_ADMIN_USER_IDS = "7001";
  assert.equal((await request(null)).status, 401);

  // 2. Invalid token must be rejected.
  assert.equal((await request("not-a-valid-jwt")).status, 401);

  // 3. Pending account must not access admin routes.
  assert.equal((await request(makeToken("7004"))).status, 401);

  // 4. Active non-admin must be forbidden.
  assert.equal((await request(makeToken("7002"))).status, 403);

  // 5. Empty allowlist must fail closed.
  process.env.NOACARE_ADMIN_USER_IDS = "";
  const unconfigured = await request(makeToken("7001"));
  assert.equal(unconfigured.status, 503);

  const unconfiguredBody = await unconfigured.json();
  assert.equal(unconfiguredBody.code, "ADMIN_ACCESS_NOT_CONFIGURED");

  // 6. Explicitly allowlisted active administrator must succeed.
  process.env.NOACARE_ADMIN_USER_IDS = "7001";
  const permitted = await request(makeToken("7001"));
  assert.equal(permitted.status, 200);
  assert.equal((await permitted.json()).isAdministrator, true);

  // 7. Repeated non-admin requests must not consume admin limiter allowance.
  process.env.NOACARE_ADMIN_USER_IDS = "7001";

  for (let i = 0; i < 61; i++) {
    const denied = await request(makeToken("7002"));
    assert.equal(denied.status, 403, `Non-admin request ${i + 1} was not rejected.`);
  }

  // If the limiter ran before requireAdmin, this account would now be limited.
  process.env.NOACARE_ADMIN_USER_IDS = "7002";
  const newlyAllowed = await request(makeToken("7002"));
  assert.equal(newlyAllowed.status, 200);

  // 8. Real admin read limiter: 60 allowed, 61st rejected.
  process.env.NOACARE_ADMIN_USER_IDS = "7003";

  for (let i = 0; i < 60; i++) {
    const allowed = await request(makeToken("7003"));
    assert.equal(allowed.status, 200, `Admin read request ${i + 1} failed.`);
  }

  const limited = await request(makeToken("7003"));
  assert.equal(limited.status, 429);

  const limitedBody = await limited.json();
  assert.equal(limitedBody.code, "ADMIN_READ_RATE_LIMITED");

  // 9. A different allowlisted administrator has a separate allowance.
  process.env.NOACARE_ADMIN_USER_IDS = "7001,7003";
  const separateAdmin = await request(makeToken("7001"));
  assert.equal(separateAdmin.status, 200);

  assert.equal(accounts.size, 4);
});