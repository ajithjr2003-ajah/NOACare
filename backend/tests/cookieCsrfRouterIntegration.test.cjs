"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.NODE_ENV = "test";
process.env.NOACARE_TEST_MODE = "true";
process.env.JWT_SECRET = "phase23h-test-only-secret-not-for-production";
process.env.NOACARE_ADMIN_USER_IDS = "7001";
process.env.FRONTEND_URL = "http://localhost:5173";
delete process.env.FRONTEND_URLS;

const unexpectedDatabaseQueries = [];

const mockPool = {
  query: async (sql) => {
    const normalized = String(sql).replace(/\s+/g, " ").trim();

    if (
      /SELECT id, account_status, token_version FROM healthcare_professionals WHERE id = \$1 LIMIT 1/i.test(normalized)
    ) {
      return {
        rowCount: 1,
        rows: [{
          id: 7001,
          account_status: "active",
          token_version: 0
        }]
      };
    }

    unexpectedDatabaseQueries.push(normalized);
    throw new Error("Unexpected database query in CSRF regression test.");
  },

  connect: async () => {
    throw new Error("Database connection must not occur in this test.");
  }
};

// Replace the database module before loading the actual routers.
const dbPath = require.resolve("../config/db");
const mockDbModule = new Module(dbPath);
mockDbModule.filename = dbPath;
mockDbModule.loaded = true;
mockDbModule.exports = mockPool;
require.cache[dbPath] = mockDbModule;

const patientsRouter = require("../routes/patients");
const adminRouter = require("../routes/adminAccounts");
const { createCsrfToken } = require("../security/csrfProtection");

const secret = process.env.JWT_SECRET;
const origin = "http://localhost:5173";

const sessionToken = jwt.sign(
  {
    role: "pharmacist",
    tokenVersion: 0
  },
  secret,
  {
    subject: "7001",
    issuer: "NOACare",
    audience: "NOACare-API",
    expiresIn: "5m"
  }
);

function cookieHeader(csrfToken) {
  const parts = [`noacare_session=${sessionToken}`];

  if (csrfToken) {
    parts.push(`noacare_csrf=${csrfToken}`);
  }

  return parts.join("; ");
}

function bearerHeaders() {
  return {
    Authorization: `Bearer ${sessionToken}`,
    "Content-Type": "application/json",
    Origin: origin
  };
}

function cookieHeaders(csrfToken) {
  return {
    Cookie: cookieHeader(csrfToken),
    "Content-Type": "application/json",
    Origin: origin,
    ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {})
  };
}

test("Phase23H: patient and admin routers enforce cookie CSRF and preserve Bearer compatibility", async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/patients", patientsRouter);
  app.use("/api/admin", adminRouter);

  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    // 1. Cookie session without CSRF token must be rejected by patient router.
    const patientMissingCsrf = await fetch(
      `${baseUrl}/api/patients/assessment/123`,
      {
        method: "PATCH",
        headers: cookieHeaders(null),
        body: JSON.stringify({})
      }
    );

    assert.equal(patientMissingCsrf.status, 403);
    assert.equal(
      (await patientMissingCsrf.json()).code,
      "CSRF_VALIDATION_FAILED"
    );

    // 2. Cookie session without CSRF token must be rejected by admin router.
    const adminMissingCsrf = await fetch(
      `${baseUrl}/api/admin/accounts/7002/decision`,
      {
        method: "POST",
        headers: cookieHeaders(null),
        body: JSON.stringify({})
      }
    );

    assert.equal(adminMissingCsrf.status, 403);
    assert.equal(
      (await adminMissingCsrf.json()).code,
      "CSRF_VALIDATION_FAILED"
    );

    // 3. Valid cookie CSRF reaches patient route validation (400), not database.
    const patientCsrf = createCsrfToken();

    const patientValidCsrf = await fetch(
      `${baseUrl}/api/patients/assessment/123`,
      {
        method: "PATCH",
        headers: cookieHeaders(patientCsrf),
        body: JSON.stringify({})
      }
    );

    assert.equal(patientValidCsrf.status, 400);
    assert.match(
      (await patientValidCsrf.json()).message,
      /clinical information/i
    );

    // 4. Valid cookie CSRF reaches admin decision validation (400), not database.
    const adminCsrf = createCsrfToken();

    const adminValidCsrf = await fetch(
      `${baseUrl}/api/admin/accounts/7002/decision`,
      {
        method: "POST",
        headers: cookieHeaders(adminCsrf),
        body: JSON.stringify({})
      }
    );

    assert.equal(adminValidCsrf.status, 400);
    assert.equal(
      (await adminValidCsrf.json()).code,
      "INVALID_DECISION"
    );

    // 5. Bearer-only patient API requests remain compatible.
    const patientBearer = await fetch(
      `${baseUrl}/api/patients/assessment/123`,
      {
        method: "PATCH",
        headers: bearerHeaders(),
        body: JSON.stringify({})
      }
    );

    assert.equal(patientBearer.status, 400);

    // 6. Bearer-only admin API requests remain compatible.
    const adminBearer = await fetch(
      `${baseUrl}/api/admin/accounts/7002/decision`,
      {
        method: "POST",
        headers: bearerHeaders(),
        body: JSON.stringify({})
      }
    );

    assert.equal(adminBearer.status, 400);
    assert.equal(
      (await adminBearer.json()).code,
      "INVALID_DECISION"
    );

    // 7. Safe GET with a cookie session does not require a CSRF token.
    const adminSafeGet = await fetch(
      `${baseUrl}/api/admin/access`,
      {
        method: "GET",
        headers: {
          Cookie: cookieHeader(null)
        }
      }
    );

    assert.equal(adminSafeGet.status, 200);
    assert.equal(
      (await adminSafeGet.json()).isAdministrator,
      true
    );

    // 8. Confirm that no unexpected database operation occurred.
    assert.deepEqual(
      unexpectedDatabaseQueries,
      [],
      "No unexpected database query or write should occur."
    );
  } finally {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections?.();
    });
  }
});