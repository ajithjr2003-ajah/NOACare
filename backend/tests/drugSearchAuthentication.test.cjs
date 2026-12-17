const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const http = require("node:http");

// Use a test-only secret. No .env file or production secret is loaded here.
process.env.JWT_SECRET = "NOACare-Phase15-Authentication-Test-Only-Secret";

const drugSearchRouter = require("../routes/drugSearch");

const app = express();
app.use("/api/drugs", drugSearchRouter);

let server;
let baseUrl;

const protectedPaths = [
  "/api/drugs/search?q=aspirin",
  "/api/drugs/123/details",
  "/api/drugs/123/product-details",
];

test.before(async () => {
  server = http.createServer(app);

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  assert.ok(address && typeof address === "object");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

test.after(async () => {
  if (!server) return;

  server.closeAllConnections();

  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
});

for (const path of protectedPaths) {
  test(`rejects unauthenticated request: ${path}`, async () => {
    const response = await fetch(`${baseUrl}${path}`);

    assert.equal(response.status, 401);

    const body = await response.json();
    assert.equal(body.success, false);
    assert.match(body.message, /authentication required/i);
  });
}

const invalidToken = jwt.sign(
  { sub: "123", tokenVersion: 0 },
  "a-different-test-secret",
  {
    issuer: "NOACare",
    audience: "NOACare-API",
    expiresIn: "5m",
  }
);

for (const path of protectedPaths) {
  test(`rejects invalid token: ${path}`, async () => {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: {
        Authorization: `Bearer ${invalidToken}`,
      },
    });

    assert.equal(response.status, 401);

    const body = await response.json();
    assert.equal(body.success, false);
    assert.match(body.message, /invalid or expired authentication token/i);
  });
}