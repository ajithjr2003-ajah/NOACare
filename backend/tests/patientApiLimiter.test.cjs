"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const {
  getPatientRateLimitKey,
  createPatientApiLimiter
} = require("../security/patientApiLimiter");

test("creates a rate-limit key from the authenticated professional ID", () => {
  assert.equal(
    getPatientRateLimitKey({ user: { id: 17 } }),
    "professional:17"
  );
});

test("uses a safe fallback when an authenticated ID is unexpectedly absent", () => {
  assert.equal(
    getPatientRateLimitKey({ user: {} }),
    "professional:unknown"
  );
});

test("limits each professional independently", async (t) => {
  const app = express();

  // Test-only authentication stand-in.
  // The real patient router uses authMiddleware before its limiter.
  app.use((req, res, next) => {
    req.user = {
      id: req.get("x-professional-id")
    };
    next();
  });

  app.use(createPatientApiLimiter({
    windowMs: 60 * 1000,
    limit: 2
  }));

  app.get("/probe", (req, res) => {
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
  const url = `http://127.0.0.1:${address.port}/probe`;

  async function request(professionalId) {
    return fetch(url, {
      headers: {
        "x-professional-id": professionalId
      }
    });
  }

  assert.equal((await request("17")).status, 200);
  assert.equal((await request("17")).status, 200);

  const limited = await request("17");
  assert.equal(limited.status, 429);

  const body = await limited.json();
  assert.equal(body.code, "PATIENT_API_RATE_LIMITED");

  // Another professional has a separate limit.
  assert.equal((await request("18")).status, 200);
});