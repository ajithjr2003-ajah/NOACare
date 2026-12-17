"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const JWT_SECRET = "NOACare-cookie-route-test-secret-only";
const FRONTEND_ORIGIN = "http://localhost:5173";

const originalEnv = {
  JWT_SECRET: process.env.JWT_SECRET,
  NOACARE_TEST_MODE: process.env.NOACARE_TEST_MODE,
  NODE_ENV: process.env.NODE_ENV,
  FRONTEND_URL: process.env.FRONTEND_URL,
  FRONTEND_URLS: process.env.FRONTEND_URLS
};

process.env.JWT_SECRET = JWT_SECRET;
process.env.NOACARE_TEST_MODE = "true";
process.env.NODE_ENV = "test";
process.env.FRONTEND_URL = FRONTEND_ORIGIN;
delete process.env.FRONTEND_URLS;

const password = "NOACare-Test-Password-2026";

const accounts = new Map();
const queryCounts = {
  login: 0,
  registration: 0,
  authLookup: 0,
  sessionLookup: 0,
  logoutUpdate: 0
};

let passwordHash;

function resetAccounts() {
  accounts.clear();

  accounts.set("8101", {
    id: "8101",
    full_name: "Synthetic Test Pharmacist",
    professional_email: "test8101@example.invalid",
    username: "test8101",
    password_hash: passwordHash,
    professional_role: "pharmacist",
    country: "India",
    account_status: "active",
    token_version: 0
  });

  accounts.set("8102", {
    id: "8102",
    full_name: "Synthetic Bearer Test",
    professional_email: "test8102@example.invalid",
    username: "test8102",
    password_hash: passwordHash,
    professional_role: "pharmacist",
    country: "India",
    account_status: "active",
    token_version: 0
  });

  for (const key of Object.keys(queryCounts)) {
    queryCounts[key] = 0;
  }
}

const mockPool = {
  query: async (sql, params = []) => {
    if (typeof sql !== "string") {
      throw new Error("Unexpected non-string SQL in route test.");
    }

    if (
      sql.includes("FROM healthcare_professionals") &&
      sql.includes("WHERE LOWER(username) = $1")
    ) {
      queryCounts.login++;

      const identifier = String(params[0]).toLowerCase();

      const account = [...accounts.values()].find(
        (item) =>
          item.username.toLowerCase() === identifier ||
          item.professional_email.toLowerCase() === identifier
      );

      return {
        rowCount: account ? 1 : 0,
        rows: account ? [{ ...account }] : []
      };
    }

    if (
      sql.includes("SELECT id, full_name, professional_email, username") &&
      sql.includes("FROM healthcare_professionals") &&
      sql.includes("WHERE id = $1")
    ) {
      queryCounts.sessionLookup++;
      const account = accounts.get(String(params[0]));
      return {
        rowCount: account && account.account_status === "active" ? 1 : 0,
        rows: account && account.account_status === "active" ? [{
          id: account.id,
          full_name: account.full_name,
          professional_email: account.professional_email,
          username: account.username,
          professional_role: account.professional_role,
          country: account.country,
          account_status: account.account_status
        }] : []
      };
    }

    if (
      sql.includes("FROM healthcare_professionals") &&
      sql.includes("WHERE id = $1")
    ) {
      queryCounts.authLookup++;

      const account = accounts.get(String(params[0]));

      return {
        rowCount: account ? 1 : 0,
        rows: account ? [{
          id: account.id,
          account_status: account.account_status,
          token_version: account.token_version
        }] : []
      };
    }

    if (
      sql.includes("UPDATE healthcare_professionals") &&
      sql.includes("SET token_version = token_version + 1")
    ) {
      queryCounts.logoutUpdate++;

      const account = accounts.get(String(params[0]));

      if (!account || account.account_status !== "active") {
        return { rowCount: 0, rows: [] };
      }

      account.token_version++;

      return {
        rowCount: 1,
        rows: [{ id: account.id }]
      };
    }

    if (sql.includes("INSERT INTO healthcare_professionals")) {
      queryCounts.registration++;
      throw new Error("Registration DB operation must not be reached in this test.");
    }

    throw new Error("Unexpected SQL in authentication route test.");
  }
};

// Replace the database module before loading the actual router.
const dbPath = require.resolve("../config/db");
const dbModule = new Module(dbPath);
dbModule.filename = dbPath;
dbModule.loaded = true;
dbModule.exports = mockPool;
require.cache[dbPath] = dbModule;

const authRouter = require("../routes/auth");

function cookiePairs(setCookies) {
  const result = {};

  for (const line of setCookies) {
    const firstPart = line.split(";")[0];
    const separator = firstPart.indexOf("=");

    if (separator > 0) {
      result[firstPart.slice(0, separator)] =
        firstPart.slice(separator + 1);
    }
  }

  return result;
}

function getSetCookies(response) {
  assert.equal(
    typeof response.headers.getSetCookie,
    "function",
    "Node fetch Headers.getSetCookie() must be available."
  );

  return response.headers.getSetCookie();
}

function makeBearerToken(id, tokenVersion = 0) {
  return jwt.sign(
    {
      role: "pharmacist",
      tokenVersion
    },
    JWT_SECRET,
    {
      subject: String(id),
      expiresIn: "5m",
      issuer: "NOACare",
      audience: "NOACare-API"
    }
  );
}

test("authentication routes enforce cookie CSRF and session lifecycle", async (t) => {
  passwordHash = await bcrypt.hash(password, 10);
  resetAccounts();

  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRouter);

  const server = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });

    if (originalEnv.JWT_SECRET === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalEnv.JWT_SECRET;

    if (originalEnv.NOACARE_TEST_MODE === undefined) delete process.env.NOACARE_TEST_MODE;
    else process.env.NOACARE_TEST_MODE = originalEnv.NOACARE_TEST_MODE;

    if (originalEnv.NODE_ENV === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv.NODE_ENV;

    if (originalEnv.FRONTEND_URL === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = originalEnv.FRONTEND_URL;

    if (originalEnv.FRONTEND_URLS === undefined) delete process.env.FRONTEND_URLS;
    else process.env.FRONTEND_URLS = originalEnv.FRONTEND_URLS;

    delete require.cache[require.resolve("../routes/auth")];
    delete require.cache[require.resolve("../middleware/authMiddleware")];
    delete require.cache[dbPath];
  });

  const base = `http://127.0.0.1:${server.address().port}/api/auth`;

  const originHeaders = {
    Origin: FRONTEND_ORIGIN
  };

  // Session restoration without a cookie must not authenticate.
  const unauthenticatedSession = await fetch(`${base}/session`);
  assert.equal(unauthenticatedSession.status, 401);

  // 1. CSRF bootstrap must issue a token and cookie.
  const bootstrap = await fetch(`${base}/csrf`);

  assert.equal(bootstrap.status, 200);

  const bootstrapBody = await bootstrap.json();

  assert.equal(bootstrapBody.success, true);
  assert.match(bootstrapBody.csrfToken, /^[A-Za-z0-9_-]{43}$/);
  assert.match(bootstrap.headers.get("cache-control"), /no-store/i);

  const bootstrapCookies = cookiePairs(getSetCookies(bootstrap));

  assert.equal(
    bootstrapCookies.noacare_csrf,
    bootstrapBody.csrfToken
  );

  // 2. Login without CSRF must be rejected before DB lookup.
  const loginCountBefore = queryCounts.login;

  const missingCsrfLogin = await fetch(`${base}/login`, {
    method: "POST",
    headers: {
      ...originHeaders,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      username: "test8101",
      password
    })
  });

  assert.equal(missingCsrfLogin.status, 403);
  assert.equal(queryCounts.login, loginCountBefore);

  // 3. Login with mismatched CSRF token must also be rejected.
  const invalidCsrfLogin = await fetch(`${base}/login`, {
    method: "POST",
    headers: {
      ...originHeaders,
      "Content-Type": "application/json",
      Cookie: `noacare_csrf=${bootstrapBody.csrfToken}`,
      "X-CSRF-Token": "invalid"
    },
    body: JSON.stringify({
      username: "test8101",
      password
    })
  });

  assert.equal(invalidCsrfLogin.status, 403);
  assert.equal(queryCounts.login, loginCountBefore);

  // 4. Registration without CSRF must stop before registration DB work.
  const registrationCountBefore = queryCounts.registration;

  const registration = await fetch(`${base}/register`, {
    method: "POST",
    headers: {
      ...originHeaders,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({})
  });

  assert.equal(registration.status, 403);
  assert.equal(queryCounts.registration, registrationCountBefore);

  // 5. Valid CSRF login must issue an HttpOnly session cookie
  // and rotate the CSRF token without exposing the JWT in JSON.
  const successfulLogin = await fetch(`${base}/login`, {
    method: "POST",
    headers: {
      ...originHeaders,
      "Content-Type": "application/json",
      Cookie: `noacare_csrf=${bootstrapBody.csrfToken}`,
      "X-CSRF-Token": bootstrapBody.csrfToken
    },
    body: JSON.stringify({
      username: "test8101",
      password
    })
  });

  assert.equal(successfulLogin.status, 200);

  const loginBody = await successfulLogin.json();
  const loginCookies = cookiePairs(getSetCookies(successfulLogin));
  const loginSetCookies = getSetCookies(successfulLogin);

  assert.equal(loginBody.success, true);
  assert.equal(Object.prototype.hasOwnProperty.call(loginBody, "token"), false);
  assert.equal(typeof loginBody.csrfToken, "string");
  assert.match(loginBody.csrfToken, /^[A-Za-z0-9_-]{43}$/);

  assert.ok(loginCookies.noacare_session);
  assert.equal(loginCookies.noacare_csrf, loginBody.csrfToken);

  assert.notEqual(loginBody.csrfToken, bootstrapBody.csrfToken);

  const sessionCookieLine = loginSetCookies.find(
    (line) => line.startsWith("noacare_session=")
  );

  assert.ok(sessionCookieLine);
  assert.match(sessionCookieLine, /HttpOnly/i);
  assert.match(sessionCookieLine, /SameSite=Lax/i);

  assert.equal(
    successfulLogin.headers.get("cache-control")?.includes("no-store"),
    true
  );

  // 6. Session restoration returns the safe profile and no credential fields.
  const restoredSession = await fetch(`${base}/session`, {
    headers: {
      ...originHeaders,
      Cookie: `noacare_session=${loginCookies.noacare_session}`
    }
  });
  assert.equal(restoredSession.status, 200);
  assert.match(restoredSession.headers.get("cache-control") || "", /no-store/i);
  const restoredBody = await restoredSession.json();
  assert.equal(restoredBody.user.id, "8101");
  assert.equal(restoredBody.user.username, "test8101");
  assert.equal(Object.prototype.hasOwnProperty.call(restoredBody.user, "password_hash"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(restoredBody.user, "token_version"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(restoredBody, "token"), false);

  // 7. Cookie logout without CSRF must not revoke the account session.
  const updatesBeforeRejectedLogout = queryCounts.logoutUpdate;

  const rejectedLogout = await fetch(`${base}/logout`, {
    method: "POST",
    headers: {
      ...originHeaders,
      Cookie:
        `noacare_session=${loginCookies.noacare_session}; ` +
        `noacare_csrf=${loginCookies.noacare_csrf}`
    }
  });

  assert.equal(rejectedLogout.status, 403);
  assert.equal(queryCounts.logoutUpdate, updatesBeforeRejectedLogout);
  assert.equal(accounts.get("8101").token_version, 0);

  // 8. Valid cookie logout must revoke the session and clear both cookies.
  const successfulLogout = await fetch(`${base}/logout`, {
    method: "POST",
    headers: {
      ...originHeaders,
      Cookie:
        `noacare_session=${loginCookies.noacare_session}; ` +
        `noacare_csrf=${loginCookies.noacare_csrf}`,
      "X-CSRF-Token": loginCookies.noacare_csrf
    }
  });

  assert.equal(successfulLogout.status, 200);
  assert.equal(accounts.get("8101").token_version, 1);
  assert.equal(queryCounts.logoutUpdate, updatesBeforeRejectedLogout + 1);

  const logoutCookies = getSetCookies(successfulLogout);

  assert.ok(logoutCookies.some(
    (line) =>
      line.startsWith("noacare_session=") &&
      /Expires=Thu, 01 Jan 1970/i.test(line)
  ));

  assert.ok(logoutCookies.some(
    (line) =>
      line.startsWith("noacare_csrf=") &&
      /Expires=Thu, 01 Jan 1970/i.test(line)
  ));

  // 9. The old cookie session must no longer authenticate.
  const revokedSession = await fetch(`${base}/logout`, {
    method: "POST",
    headers: {
      ...originHeaders,
      Cookie: `noacare_session=${loginCookies.noacare_session}`
    }
  });

  assert.equal(revokedSession.status, 401);

  // 10. Legacy Bearer logout remains supported during migration.
  const bearerToken = makeBearerToken("8102", 0);

  const bearerLogout = await fetch(`${base}/logout`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${bearerToken}`
    }
  });

  assert.equal(bearerLogout.status, 200);
  assert.equal(accounts.get("8102").token_version, 1);

  // 11. An untrusted Origin must be rejected before login DB lookup.
  const loginCountBeforeBadOrigin = queryCounts.login;

  const badOrigin = await fetch(`${base}/login`, {
    method: "POST",
    headers: {
      Origin: "https://untrusted.invalid",
      "Content-Type": "application/json",
      Cookie: `noacare_csrf=${bootstrapBody.csrfToken}`,
      "X-CSRF-Token": bootstrapBody.csrfToken
    },
    body: JSON.stringify({
      username: "test8101",
      password
    })
  });

  assert.equal(badOrigin.status, 403);
  assert.equal(queryCounts.login, loginCountBeforeBadOrigin);

  assert.equal(accounts.size, 2);
});