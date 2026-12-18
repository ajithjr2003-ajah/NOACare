"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash, generateKeyPairSync, sign } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { buildTransaction, main, pinned, readPinnedSql, verifyReceipt } = require("../scripts/proposed-synthetic-canonical-apply.cjs");

test("source verification pins the four canonical files and the unadopted apply path stops", () => {
  assert.equal(Object.keys(readPinnedSql()).length, 4);
  assert.throws(() => main({}, ["--apply-reviewed-fixture"]), /not adopted/);
  for (const env of [{ DATABASE_URL: "postgresql://example.invalid" }, { PGHOST: "example.invalid" },
    { NEON_PROJECT_ID: "example" }, { NODE_ENV: "production" }]) {
    assert.throws(() => main(env, ["--verify-sources"]), /forbidden/);
  }
});

test("synthetic signed receipt is exact-release and exact-target bound, without authorizing apply", () => {
  const digest = bytes => createHash("sha256").update(bytes).digest("hex");
  const keys = generateKeyPairSync("ed25519");
  const publicPem = keys.publicKey.export({ type: "spki", format: "pem" });
  const fingerprint = digest(keys.publicKey.export({ type: "spki", format: "der" }));
  const now = Date.parse("2026-12-12T12:00:00Z");
  const receipt = {
    policyId: "NOACARE-SYNTHETIC-CANONICAL-01",
    policySha256: digest(readFileSync(resolve(__dirname, "../../pilot/NOACare_Proposed_Synthetic_Database_Testing_Policy.md"))),
    runnerSha256: digest(readFileSync(require.resolve("../scripts/proposed-synthetic-canonical-apply.cjs"))),
    psqlSha256: "a".repeat(64), migrationSha256: pinned, host: "127.0.0.1", port: 55433,
    database: "noacare_fresh_install_test", role: "noacare_isolated_admin",
    systemIdentifier: "1234567890", databaseOid: "12345",
    validFrom: "2026-12-12T11:00:00Z", validUntil: "2026-12-12T13:00:00Z",
    controlOwner: "Synthetic control owner", independentReviewer: "Synthetic reviewer"
  };
  const payload = value => Buffer.from(JSON.stringify(value));
  const check = value => verifyReceipt(payload(value), sign(null, payload(value), keys.privateKey), publicPem, fingerprint, now);
  assert.deepEqual(check(receipt), receipt);
  const input = payload(receipt);
  assert.throws(() => verifyReceipt(input, sign(null, input, keys.privateKey), publicPem, "0".repeat(64), now), /signature/);
  for (const changes of [
    { host: "remote.invalid" }, { port: 5432 }, { database: "postgres" }, { role: "postgres" },
    { validUntil: "2026-12-12T12:00:00Z" }, { systemIdentifier: "x" }, { databaseOid: "1; SELECT 1" },
    { runnerSha256: "bad" }, { migrationSha256: {} }, { independentReviewer: receipt.controlOwner }
  ]) assert.throws(() => check({ ...receipt, ...changes }), /does not bind/);
  const transaction = buildTransaction(readPinnedSql(), receipt);
  assert.match(transaction, /1234567890/);
  assert.match(transaction, /pg_try_advisory_xact_lock/);
  assert.match(transaction, /INSERT INTO public.schema_migrations \(version, description, checksum\)/);
  assert.ok(transaction.indexOf("Disposable database identity") < transaction.indexOf("CREATE TABLE public."));
  assert.doesNotMatch(transaction, /ADD COLUMN IF NOT EXISTS.*completed_at/);
  assert.throws(() => main({}, ["--apply-reviewed-fixture"]), /not adopted/);
});
