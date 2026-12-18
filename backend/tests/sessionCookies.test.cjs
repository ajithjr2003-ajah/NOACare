"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const cookies = require("../security/sessionCookies");

test("session cookie is HttpOnly, SameSite Lax and scoped to root", () => {
  const options = cookies.getSessionCookieOptions({
    NOACARE_TEST_MODE: "true",
    NODE_ENV: "test"
  });

  assert.equal(options.httpOnly, true);
  assert.equal(options.sameSite, "lax");
  assert.equal(options.path, "/");
  assert.equal(options.secure, false);
  assert.equal(options.maxAge, 8 * 60 * 60 * 1000);
});

test("CSRF cookie is readable by frontend but scoped to root", () => {
  const options = cookies.getCsrfCookieOptions({
    NOACARE_TEST_MODE: "true"
  });

  assert.equal(options.httpOnly, false);
  assert.equal(options.sameSite, "lax");
  assert.equal(options.path, "/");
  assert.equal(options.secure, false);
});

test("production cookies require Secure and use the __Host prefix", () => {
  const env = { NODE_ENV: "production" };

  assert.equal(cookies.isSecureCookieEnvironment(env), true);
  assert.equal(cookies.getSessionCookieName(env), "__Host-noacare_session");
  assert.equal(cookies.getCsrfCookieName(env), "__Host-noacare_csrf");
  assert.equal(cookies.getSessionCookieOptions(env).secure, true);
  assert.equal(cookies.getCsrfCookieOptions(env).secure, true);
});

test("explicit secure cookie configuration uses Secure cookies", () => {
  const env = { COOKIE_SECURE: "true", NODE_ENV: "development" };

  assert.equal(cookies.isSecureCookieEnvironment(env), true);
  assert.equal(cookies.getSessionCookieOptions(env).secure, true);
});

test("test mode overrides production cookie settings for isolated HTTP tests", () => {
  const env = {
    NOACARE_TEST_MODE: "true",
    NODE_ENV: "production"
  };

  assert.equal(cookies.isSecureCookieEnvironment(env), false);
  assert.equal(cookies.getSessionCookieName(env), "noacare_session");
});

test("session clear options preserve cookie scope but omit expiry lifetime", () => {
  const env = { NODE_ENV: "production" };
  const options = cookies.getSessionCookieClearOptions(env);

  assert.equal(options.httpOnly, true);
  assert.equal(options.secure, true);
  assert.equal(options.sameSite, "lax");
  assert.equal(options.path, "/");
  assert.equal("__Host-noacare_session", cookies.getSessionCookieName(env));
  assert.equal(Object.hasOwn(options, "maxAge"), false);
  assert.equal(Object.hasOwn(options, "expires"), false);
});

test("CSRF clear options preserve cookie scope but omit expiry lifetime", () => {
  const env = { NODE_ENV: "production" };
  const options = cookies.getCsrfCookieClearOptions(env);

  assert.equal(options.httpOnly, false);
  assert.equal(options.secure, true);
  assert.equal(options.sameSite, "lax");
  assert.equal(options.path, "/");
  assert.equal(Object.hasOwn(options, "maxAge"), false);
  assert.equal(Object.hasOwn(options, "expires"), false);
});

test("cookie parser handles multiple cookies and values containing equals", () => {
  const parsed = cookies.parseCookies("a=one; token=abc%3D%3D; b=two");

  assert.equal(parsed.a, "one");
  assert.equal(parsed.token, "abc==");
  assert.equal(parsed.b, "two");
});

test("cookie parser rejects ambiguous duplicate cookie names", () => {
  const parsed = cookies.parseCookies("session=first; session=second");

  assert.equal(parsed.session, null);
});

test("malformed percent encoding does not produce a usable cookie", () => {
  const parsed = cookies.parseCookies("session=%E0%A4%A");

  assert.equal(parsed.session, null);
});

test("request cookie lookup returns null for missing or malformed headers", () => {
  assert.equal(cookies.getRequestCookie({ headers: {} }, "session"), null);
  assert.equal(cookies.getRequestCookie(null, "session"), null);
  assert.equal(
    cookies.getRequestCookie({ headers: { cookie: "session=valid" } }, "session"),
    "valid"
  );
});