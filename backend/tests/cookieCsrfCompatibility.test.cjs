"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createCookieCsrfProtection,
  createCsrfToken
} = require("../security/csrfProtection");

const csrf = createCsrfToken();

function invoke(middleware, req) {
  let nextCalled = false;
  let statusCode = null;
  let responseBody = null;

  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    }
  };

  middleware(req, res, () => {
    nextCalled = true;
  });

  return { nextCalled, statusCode, responseBody };
}

test("cookie session with matching CSRF cookie/header is accepted", () => {
  const middleware = createCookieCsrfProtection({
    env: { NODE_ENV: "test" }
  });

  const result = invoke(middleware, {
    method: "POST",
    headers: {
      cookie: `noacare_session=synthetic-session; noacare_csrf=${csrf}`,
      "x-csrf-token": csrf
    }
  });

  assert.equal(result.nextCalled, true);
  assert.equal(result.statusCode, null);
});

test("cookie session without CSRF token is rejected", () => {
  const middleware = createCookieCsrfProtection({
    env: { NODE_ENV: "test" }
  });

  const result = invoke(middleware, {
    method: "POST",
    headers: {
      cookie: "noacare_session=synthetic-session"
    }
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.statusCode, 403);
  assert.equal(result.responseBody.code, "CSRF_VALIDATION_FAILED");
});

test("cookie session with duplicate session cookie cannot bypass CSRF", () => {
  const middleware = createCookieCsrfProtection({
    env: { NODE_ENV: "test" }
  });

  const result = invoke(middleware, {
    method: "POST",
    headers: {
      cookie: "noacare_session=one; noacare_session=two",
      "x-csrf-token": csrf
    }
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.statusCode, 403);
});

test("legacy Bearer request without session cookie remains compatible", () => {
  const middleware = createCookieCsrfProtection({
    env: { NODE_ENV: "test" }
  });

  const result = invoke(middleware, {
    method: "POST",
    headers: {
      authorization: "Bearer synthetic-token"
    }
  });

  assert.equal(result.nextCalled, true);
  assert.equal(result.statusCode, null);
});

test("safe GET request with session cookie does not require CSRF token", () => {
  const middleware = createCookieCsrfProtection({
    env: { NODE_ENV: "test" }
  });

  const result = invoke(middleware, {
    method: "GET",
    headers: {
      cookie: "noacare_session=synthetic-session"
    }
  });

  assert.equal(result.nextCalled, true);
  assert.equal(result.statusCode, null);
});