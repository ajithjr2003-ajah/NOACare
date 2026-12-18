"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const {
  getAdminRateLimitKey,
  createAdminApiLimiters
} = require("../security/adminApiLimiter");

test("creates a rate-limit key from the authenticated administrator ID", () => {
  assert.equal(
    getAdminRateLimitKey({ user: { id: 25 } }),
    "administrator:25"
  );
});

test("uses a safe fallback when administrator ID is unexpectedly absent", () => {
  assert.equal(
    getAdminRateLimitKey({ user: {} }),
    "administrator:unknown"
  );
});

test("isolates read and decision limits by administrator", async (t) => {
  const app = express();

  // Test-only authentication and administrator stand-in.
  // The real router runs authMiddleware and requireAdmin before these limiters.
  app.use((req, res, next) => {
    req.user = { id: req.get("x-admin-id") };
    next();
  });

  const {
    adminReadLimiter,
    adminDecisionLimiter
  } = createAdminApiLimiters({
    windowMs: 60 * 1000,
    readLimit: 2,
    decisionLimit: 1
  });

  app.get("/read", adminReadLimiter, (req, res) => {
    res.status(200).json({ success: true });
  });

  app.post("/decision", adminDecisionLimiter, (req, res) => {
    res.status(200).json({ success: true });
  });

  const server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function request(path, method, adminId) {
    return fetch(`${baseUrl}${path}`, {
      method,
      headers: { "x-admin-id": adminId }
    });
  }

  // Read limit: two allowed, third rejected.
  assert.equal((await request("/read", "GET", "25")).status, 200);
  assert.equal((await request("/read", "GET", "25")).status, 200);

  const readLimited = await request("/read", "GET", "25");
  assert.equal(readLimited.status, 429);
  assert.equal(
    (await readLimited.json()).code,
    "ADMIN_READ_RATE_LIMITED"
  );

  // A different administrator has an independent read allowance.
  assert.equal((await request("/read", "GET", "26")).status, 200);

  // Decision limiter is separate from the read limiter.
  assert.equal((await request("/decision", "POST", "25")).status, 200);

  const decisionLimited = await request("/decision", "POST", "25");
  assert.equal(decisionLimited.status, 429);
  assert.equal(
    (await decisionLimited.json()).code,
    "ADMIN_DECISION_RATE_LIMITED"
  );

  // A different administrator has an independent decision allowance.
  assert.equal((await request("/decision", "POST", "26")).status, 200);
});