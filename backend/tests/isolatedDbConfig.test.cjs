"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");

const valid = {
  NOACARE_TEST_MODE: "true",
  NOACARE_ISOLATED_TEST_MODE: "true",
  NODE_ENV: "development",
  DB_HOST: "127.0.0.1",
  DB_PORT: "55433",
  DB_NAME: "noacare_fresh_install_test",
  DB_USER: "noacare_isolated_admin"
};

function runConfig(overrides = {}) {
  const env = { ...process.env };

  for (const key of [
    "DATABASE_URL", "DB_PASSWORD", "NOACARE_TEST_MODE",
    "NOACARE_ISOLATED_TEST_MODE", "NODE_ENV", "DB_HOST",
    "DB_PORT", "DB_NAME", "DB_USER"
  ]) {
    delete env[key];
  }

  Object.assign(env, valid, overrides);

  const code = `
    const pool = require("./config/db");
    const o = pool.options;
    console.log(JSON.stringify({
      host: o.host,
      port: o.port,
      database: o.database,
      user: o.user
    }));
    pool.end().catch(() => process.exitCode = 1);
  `;

  return spawnSync(process.execPath, ["-e", code], {
    cwd: __dirname + "/..",
    env,
    encoding: "utf8",
    timeout: 10000
  });
}

test("accepts only the exact isolated database target", () => {
  const result = runConfig();
  assert.equal(result.status, 0, result.stderr);
  const actual = JSON.parse(result.stdout.trim().split(/\r?\n/).pop());
  assert.deepEqual(actual, {
    host: "127.0.0.1",
    port: 55433,
    database: "noacare_fresh_install_test",
    user: "noacare_isolated_admin"
  });
});

test("rejects the PostgreSQL service port", () => {
  assert.notEqual(runConfig({ DB_PORT: "5433" }).status, 0);
});

test("rejects the ordinary test database", () => {
  assert.notEqual(runConfig({ DB_NAME: "noacare_test" }).status, 0);
});

test("rejects a non-loopback database host", () => {
  assert.notEqual(runConfig({ DB_HOST: "localhost" }).status, 0);
});

test("rejects an unexpected database role", () => {
  assert.notEqual(runConfig({ DB_USER: "postgres" }).status, 0);
});

test("rejects DATABASE_URL", () => {
  assert.notEqual(
    runConfig({ DATABASE_URL: "postgresql://blocked.invalid/db" }).status,
    0
  );
});

test("rejects a database password in isolated trust mode", () => {
  assert.notEqual(runConfig({ DB_PASSWORD: "not-permitted" }).status, 0);
});

test("rejects production mode", () => {
  assert.notEqual(runConfig({ NODE_ENV: "production" }).status, 0);
});

test("rejects isolated mode without the test-mode loopback guard", () => {
  assert.notEqual(runConfig({ NOACARE_TEST_MODE: "false" }).status, 0);
});
