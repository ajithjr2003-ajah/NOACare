"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const jwt = require("jsonwebtoken");

const originalSecret = process.env.JWT_SECRET;
const originalTestMode = process.env.NOACARE_TEST_MODE;
const originalNodeEnv = process.env.NODE_ENV;

const JWT_SECRET = "NOACare-cookie-middleware-test-secret-only";

process.env.JWT_SECRET = JWT_SECRET;
process.env.NOACARE_TEST_MODE = "true";
process.env.NODE_ENV = "test";

const accounts = new Map([
  ["8101", { id: "8101", account_status: "active", token_version: 0 }],
  ["8102", { id: "8102", account_status: "active", token_version: 2 }],
  ["8103", { id: "8103", account_status: "pending", token_version: 0 }]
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

    throw new Error("Unexpected database query in cookie middleware test.");
  }
};

const dbPath = require.resolve("../config/db");
const dbModule = new Module(dbPath);
dbModule.filename = dbPath;
dbModule.loaded = true;
dbModule.exports = mockPool;
require.cache[dbPath] = dbModule;

const authMiddleware = require("../middleware/authMiddleware");
const { getSessionCookieName } = require("../security/sessionCookies");

function makeToken(id, tokenVersion = 0) {
  return jwt.sign(
    { role: "pharmacist", tokenVersion },
    JWT_SECRET,
    {
      subject: String(id),
      issuer: "NOACare",
      audience: "NOACare-API",
      expiresIn: "5m"
    }
  );
}

function runMiddleware(headers = {}) {
  return new Promise((resolve) => {
    const req = { headers };
    const res = {
      statusCode: null,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        resolve({ req, res: this, nextCalled: false });
        return this;
      }
    };

    authMiddleware(req, res, () => {
      resolve({ req, res, nextCalled: true });
    });
  });
}

test("valid session cookie authenticates an active account", async () => {
  const token = makeToken("8101");
  const cookieName = getSessionCookieName();
  const result = await runMiddleware({
    cookie: `${cookieName}=${token}`
  });

  assert.equal(result.nextCalled, true);
  assert.equal(result.req.user.id, "8101");
  assert.equal(result.req.user.role, "pharmacist");
});

test("valid Bearer token remains supported during migration", async () => {
  const result = await runMiddleware({
    authorization: `Bearer ${makeToken("8101")}`
  });

  assert.equal(result.nextCalled, true);
  assert.equal(result.req.user.id, "8101");
});

test("missing credentials are rejected", async () => {
  const result = await runMiddleware({});

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 401);
});

test("invalid cookie is rejected even when a valid Bearer token is present", async () => {
  const cookieName = getSessionCookieName();
  const result = await runMiddleware({
    cookie: `${cookieName}=invalid-token`,
    authorization: `Bearer ${makeToken("8101")}`
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 401);
});

test("duplicate session cookies are rejected without Bearer fallback", async () => {
  const cookieName = getSessionCookieName();
  const result = await runMiddleware({
    cookie: `${cookieName}=first; ${cookieName}=second`,
    authorization: `Bearer ${makeToken("8101")}`
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 401);
});

test("pending accounts are rejected when using a session cookie", async () => {
  const cookieName = getSessionCookieName();
  const result = await runMiddleware({
    cookie: `${cookieName}=${makeToken("8103")}`
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 401);
});

test("revoked token versions are rejected when using a session cookie", async () => {
  const cookieName = getSessionCookieName();
  const result = await runMiddleware({
    cookie: `${cookieName}=${makeToken("8102", 0)}`
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 401);
});

test("current token version is accepted when using a session cookie", async () => {
  const cookieName = getSessionCookieName();
  const result = await runMiddleware({
    cookie: `${cookieName}=${makeToken("8102", 2)}`
  });

  assert.equal(result.nextCalled, true);
  assert.equal(result.req.user.id, "8102");
});

test("malformed Bearer authorization is rejected", async () => {
  const result = await runMiddleware({
    authorization: "Bearer one two"
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 401);
});

test.after(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;

  if (originalTestMode === undefined) delete process.env.NOACARE_TEST_MODE;
  else process.env.NOACARE_TEST_MODE = originalTestMode;

  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;

  delete require.cache[dbPath];
});
test("JWT profile rejects missing expiration, non-HS256 signatures, and invalid database subjects", async () => {
  const claims = { role: "pharmacist", tokenVersion: 0 };
  const options = { subject: "8101", issuer: "NOACare", audience: "NOACare-API" };
  const tokens = [
    jwt.sign(claims, JWT_SECRET, options),
    jwt.sign(claims, JWT_SECRET, { ...options, expiresIn: "5m", algorithm: "HS384" }),
    jwt.sign(claims, JWT_SECRET, { ...options, expiresIn: "5m", algorithm: "HS512" }),
    jwt.sign(claims, JWT_SECRET, { ...options, expiresIn: "-1s" }),
    ...["0", "08101", "9223372036854775808"].map(subject =>
      jwt.sign(claims, JWT_SECRET, { ...options, expiresIn: "5m", subject }))
  ];
  for (const token of tokens) {
    const result = await runMiddleware({ authorization: `Bearer ${token}` });
    assert.equal(result.nextCalled, false);
    assert.equal(result.res.statusCode, 401);
  }
});
