"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  getAllowedOrigins,
  isOriginAllowed,
} = require("../security/corsPolicy");

test("allows requests without an Origin header", () => {
  assert.equal(isOriginAllowed(undefined, {}), true);
  assert.equal(isOriginAllowed("", {}), true);
});

test("allows an explicitly configured FRONTEND_URL", () => {
  const env = {
    FRONTEND_URL: "https://app.example.org",
  };

  assert.equal(isOriginAllowed("https://app.example.org", env), true);
});

test("allows explicitly configured FRONTEND_URLS entries after trimming", () => {
  const env = {
    FRONTEND_URLS: " https://one.example.org, https://two.example.org ",
  };

  assert.equal(isOriginAllowed("https://one.example.org", env), true);
  assert.equal(isOriginAllowed("https://two.example.org", env), true);
});

test("does not implicitly allow localhost in production configuration", () => {
  const env = {
    NODE_ENV: "production",
    FRONTEND_URL: "https://app.example.org",
  };

  assert.equal(isOriginAllowed("http://localhost:5173", env), false);
  assert.equal(isOriginAllowed("http://localhost:5174", env), false);
  assert.equal(isOriginAllowed("http://localhost:5175", env), false);
});

test("rejects an unconfigured production origin", () => {
  const env = {
    NODE_ENV: "production",
    FRONTEND_URL: "https://app.example.org",
  };

  assert.equal(isOriginAllowed("https://untrusted.example.org", env), false);
});

test("allows localhost only when explicitly configured for test mode", () => {
  const env = {
    NOACARE_TEST_MODE: "true",
    FRONTEND_URL: "http://localhost:5173",
    FRONTEND_URLS: "http://localhost:5174,http://localhost:5175",
  };

  assert.equal(isOriginAllowed("http://localhost:5173", env), true);
  assert.equal(isOriginAllowed("http://localhost:5174", env), true);
  assert.equal(isOriginAllowed("http://localhost:5175", env), true);
  assert.equal(isOriginAllowed("http://localhost:5176", env), false);
});

test("returns only configured origins, with no hardcoded localhost entries", () => {
  const origins = getAllowedOrigins({
    FRONTEND_URL: "https://app.example.org",
    FRONTEND_URLS: "",
  });

  assert.deepEqual([...origins], ["https://app.example.org"]);
});