"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  CSRF_HEADER_NAME,
  createCsrfToken,
  safeTokenMatch,
  isRequestOriginAllowed,
  createCsrfProtection
} = require("../security/csrfProtection");

const allowedEnv = {
  FRONTEND_URL: "http://localhost:5173",
  FRONTEND_URLS: "https://noacare.example"
};

function makeResponse() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

function runCsrf(req, options = {}) {
  const middleware = createCsrfProtection({
    cookieName: "test_csrf",
    env: allowedEnv,
    ...options
  });

  const res = makeResponse();
  let nextCalled = false;

  middleware(req, res, () => {
    nextCalled = true;
  });

  return { res, nextCalled };
}

function validPostHeaders(extra = {}) {
  const token = createCsrfToken();

  return {
    cookie: `test_csrf=${token}`,
    [CSRF_HEADER_NAME]: token,
    ...extra
  };
}

test("CSRF token is cryptographically random and has expected format", () => {
  const first = createCsrfToken();
  const second = createCsrfToken();

  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.match(second, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
});

test("matching CSRF cookie and header are accepted", () => {
  const result = runCsrf({
    method: "POST",
    headers: validPostHeaders({
      origin: "http://localhost:5173"
    })
  });

  assert.equal(result.nextCalled, true);
  assert.equal(result.res.statusCode, null);
});

test("configured production frontend origin is accepted", () => {
  const result = runCsrf({
    method: "POST",
    headers: validPostHeaders({
      origin: "https://noacare.example"
    })
  });

  assert.equal(result.nextCalled, true);
});

test("untrusted Origin is rejected before CSRF token comparison", () => {
  const result = runCsrf({
    method: "POST",
    headers: validPostHeaders({
      origin: "https://attacker.example"
    })
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
  assert.equal(result.res.body.code, "CSRF_ORIGIN_INVALID");
});

test("null Origin is rejected", () => {
  const result = runCsrf({
    method: "POST",
    headers: validPostHeaders({ origin: "null" })
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
  assert.equal(result.res.body.code, "CSRF_ORIGIN_INVALID");
});

test("malformed Origin header is rejected", () => {
  const result = runCsrf({
    method: "POST",
    headers: validPostHeaders({ origin: ["http://localhost:5173"] })
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
});

test("allowed Referer origin is accepted when Origin is absent", () => {
  const result = runCsrf({
    method: "POST",
    headers: validPostHeaders({
      referer: "http://localhost:5173/login"
    })
  });

  assert.equal(result.nextCalled, true);
});

test("untrusted Referer origin is rejected", () => {
  const result = runCsrf({
    method: "POST",
    headers: validPostHeaders({
      referer: "https://attacker.example/form"
    })
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
  assert.equal(result.res.body.code, "CSRF_ORIGIN_INVALID");
});

test("malformed Referer is rejected", () => {
  const result = runCsrf({
    method: "POST",
    headers: validPostHeaders({
      referer: "not-a-valid-url"
    })
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
});

test("requests without Origin and Referer still require matching CSRF tokens", () => {
  const result = runCsrf({
    method: "POST",
    headers: validPostHeaders()
  });

  assert.equal(result.nextCalled, true);
});

test("missing CSRF cookie is rejected", () => {
  const token = createCsrfToken();
  const result = runCsrf({
    method: "POST",
    headers: {
      origin: "http://localhost:5173",
      [CSRF_HEADER_NAME]: token
    }
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
  assert.equal(result.res.body.code, "CSRF_VALIDATION_FAILED");
});

test("missing CSRF header is rejected", () => {
  const token = createCsrfToken();
  const result = runCsrf({
    method: "POST",
    headers: {
      origin: "http://localhost:5173",
      cookie: `test_csrf=${token}`
    }
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
});

test("mismatched CSRF cookie and header are rejected", () => {
  const result = runCsrf({
    method: "PATCH",
    headers: {
      origin: "http://localhost:5173",
      cookie: `test_csrf=${createCsrfToken()}`,
      [CSRF_HEADER_NAME]: createCsrfToken()
    }
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
});

test("malformed CSRF token is rejected", () => {
  const result = runCsrf({
    method: "DELETE",
    headers: {
      origin: "http://localhost:5173",
      cookie: "test_csrf=not-a-valid-token",
      [CSRF_HEADER_NAME]: "not-a-valid-token"
    }
  });

  assert.equal(result.nextCalled, false);
  assert.equal(result.res.statusCode, 403);
});

test("safe HTTP methods do not require CSRF token", () => {
  for (const method of ["GET", "HEAD", "OPTIONS"]) {
    const result = runCsrf({
      method,
      headers: {}
    });

    assert.equal(result.nextCalled, true, `${method} should pass`);
  }
});

test("token comparison rejects empty, missing and unequal-length values", () => {
  const token = createCsrfToken();

  assert.equal(safeTokenMatch(token, token), true);
  assert.equal(safeTokenMatch(token, ""), false);
  assert.equal(safeTokenMatch(token, null), false);
  assert.equal(safeTokenMatch(token, token.slice(1)), false);
});

test("origin helper rejects an origin that is not explicitly configured", () => {
  assert.equal(
    isRequestOriginAllowed(
      { headers: { origin: "https://attacker.example" } },
      allowedEnv
    ),
    false
  );
});