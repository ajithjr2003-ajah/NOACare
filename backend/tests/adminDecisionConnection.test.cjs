"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const jwt = require("jsonwebtoken");
const express = require("express");

const originalJwtSecret = process.env.JWT_SECRET;
const originalAdminIds = process.env.NOACARE_ADMIN_USER_IDS;

const JWT_SECRET = "NOACare-admin-connection-test-secret-only";
process.env.JWT_SECRET = JWT_SECRET;
process.env.NOACARE_ADMIN_USER_IDS = "7001";

let scenario = "connect-failure";
let decisionAccountId = "7001";
let lockedAccountId = null;
const counters = {
  connect: 0,
  begin: 0,
  select: 0,
  update: 0,
  audit: 0,
  commit: 0,
  rollback: 0,
  release: 0
};

function resetCounters() {
  for (const key of Object.keys(counters)) counters[key] = 0;
}

const mockPool = {
  query: async (sql, params) => {
    if (
      typeof sql === "string" &&
      sql.includes("FROM healthcare_professionals") &&
      sql.includes("WHERE id = $1")
    ) {
      return {
        rowCount: 1,
        rows: [{ id: String(params[0]), account_status: "active", token_version: 0 }]
      };
    }

    throw new Error("Unexpected authentication query in isolated test.");
  },

  connect: async () => {
    counters.connect++;

    if (scenario === "connect-failure") {
      throw new Error("Synthetic connection acquisition failure.");
    }

    return {
      query: async (sql, params) => {
        if (sql === "BEGIN") {
          counters.begin++;
          return { rowCount: null, rows: [] };
        }

        if (typeof sql === "string" && sql.includes("FOR UPDATE")) {
          lockedAccountId = String(params[0]);
          counters.select++;

          if (scenario === "query-failure") {
            throw new Error("Synthetic transaction query failure.");
          }

          return {
            rowCount: 1,
            rows: [{ id: decisionAccountId, account_status: "pending" }]
          };
        }

        if (typeof sql === "string" && sql.includes("UPDATE healthcare_professionals")) {
          counters.update++;
          return {
            rowCount: 1,
            rows: [{ id: decisionAccountId, account_status: "active" }]
          };
        }

        if (typeof sql === "string" && sql.includes("INSERT INTO account_verification_audit")) {
          counters.audit++;
          return { rowCount: 1, rows: [] };
        }

        if (sql === "COMMIT") {
          counters.commit++;
          return { rowCount: null, rows: [] };
        }

        if (sql === "ROLLBACK") {
          counters.rollback++;
          return { rowCount: null, rows: [] };
        }

        throw new Error("Unexpected synthetic transaction query.");
      },

      release: () => {
        counters.release++;
      }
    };
  }
};

// Replace the database module before importing the real admin route.
const dbPath = require.resolve("../config/db");
const dbModule = new Module(dbPath);
dbModule.filename = dbPath;
dbModule.loaded = true;
dbModule.exports = mockPool;
require.cache[dbPath] = dbModule;

const adminRouter = require("../routes/adminAccounts");

function makeToken() {
  return jwt.sign(
    { role: "pharmacist", tokenVersion: 0 },
    JWT_SECRET,
    {
      subject: String(decisionAccountId),
      issuer: "NOACare",
      audience: "NOACare-API",
      expiresIn: "5m"
    }
  );
}

test("admin decision route safely handles connection, transaction failure and success", async (t) => {
  const app = express();
  app.use(express.json());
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

    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }

    if (originalAdminIds === undefined) {
      delete process.env.NOACARE_ADMIN_USER_IDS;
    } else {
      process.env.NOACARE_ADMIN_USER_IDS = originalAdminIds;
    }
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/admin/accounts`;

  async function decide(id = decisionAccountId) {
    return fetch(`${baseUrl}/${id}/decision`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${makeToken()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        decision: "approve",
        reason: "Synthetic test review of professional credentials."
      })
    });
  }

  // 1. Connection acquisition fails: no client exists to rollback or release.
  scenario = "connect-failure";
  resetCounters();

  const connectionFailure = await decide();
  assert.equal(connectionFailure.status, 503);
  assert.match(
    (await connectionFailure.json()).message,
    /No approval was confirmed/
  );
  assert.equal(counters.connect, 1);
  assert.equal(counters.begin, 0);
  assert.equal(counters.rollback, 0);
  assert.equal(counters.release, 0);

  // 2. Query fails after BEGIN: rollback is attempted and client released.
  scenario = "query-failure";
  resetCounters();

  const queryFailure = await decide();
  assert.equal(queryFailure.status, 503);
  assert.equal(counters.connect, 1);
  assert.equal(counters.begin, 1);
  assert.equal(counters.select, 1);
  assert.equal(counters.rollback, 1);
  assert.equal(counters.release, 1);
  assert.equal(counters.commit, 0);

  // 3. Successful synthetic decision: commit and release both occur.
  scenario = "success";
  resetCounters();

  const success = await decide();
  assert.equal(success.status, 200);
  assert.equal((await success.json()).success, true);
  assert.equal(counters.connect, 1);
  assert.equal(counters.begin, 1);
  assert.equal(counters.select, 1);
  assert.equal(counters.update, 1);
  assert.equal(counters.audit, 1);
  assert.equal(counters.commit, 1);
  assert.equal(counters.rollback, 0);
  assert.equal(counters.release, 1);

  // 4. Maximum PostgreSQL BIGINT must reach SQL without Number conversion.
  decisionAccountId = "9223372036854775807";
  process.env.NOACARE_ADMIN_USER_IDS = decisionAccountId;
  scenario = "success";
  resetCounters();
  lockedAccountId = null;

  const bigIntSuccess = await decide();
  assert.equal(bigIntSuccess.status, 200);
  assert.equal((await bigIntSuccess.json()).success, true);
  assert.equal(lockedAccountId, decisionAccountId);
  assert.equal(counters.connect, 1);
  assert.equal(counters.commit, 1);

  // 5. Invalid PostgreSQL BIGINT path IDs must be rejected before DB access.
  for (const invalidId of [
    "0",
    "012",
    "9223372036854775808"
  ]) {
    resetCounters();
    const invalidResponse = await decide(invalidId);
    assert.equal(invalidResponse.status, 400, `Expected 400 for account ID ${invalidId}`);
    assert.equal((await invalidResponse.json()).code, "INVALID_ACCOUNT_ID");
    assert.equal(counters.connect, 0);
  }
});