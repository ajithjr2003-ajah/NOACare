import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const temp = await mkdtemp(join(tmpdir(), "noacare-catalog-"));
const password = randomBytes(24).toString("hex");
const pg = new EmbeddedPostgres({
  databaseDir: join(temp, "database"),
  user: "noacare_isolated_admin",
  password,
  port: 55433,
  authMethod: "scram-sha-256",
  postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", "unix_socket_directories="],
  autoRehydrateSymlinks: true,
  persistent: false,
  onLog: () => {},
  onError: console.error,
});
let started = false;
try {
  await pg.initialise();
  await pg.start();
  started = true;
  await pg.createDatabase("noacare_fresh_install_test");
  const result = spawnSync(process.execPath, [
    resolve("source/pilot/qa/schema-verification/capture-catalog.cjs")
  ], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, NOACARE_SCHEMA_REVIEW_PASSWORD: password },
  });
  assert.equal(result.status, 0, result.stderr);
  const catalog = JSON.parse(result.stdout);
  assert.match(catalog.server_version, /^19\./);
  assert.deepEqual(catalog.identity, {
    database: "noacare_fresh_install_test", role: "noacare_isolated_admin",
    host: "127.0.0.1", port: 55433, read_only: "on",
  });
  for (const group of ["relations", "columns", "constraints", "indexes", "sequences", "triggers", "routines", "policies"]) {
    assert.equal(catalog[group], null, group);
  }
  console.log(result.stdout.trim());
  console.log("PASS catalog capture in guarded read-only transaction against a disposable empty PostgreSQL instance.");
  console.log("Canonical SQL application, catalog parity, application E2E: pending authorized independent approval.");
} finally {
  if (started) await pg.stop();
  await rm(temp, { recursive: true, force: true });
}
