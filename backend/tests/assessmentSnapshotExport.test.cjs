const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");
const { generateKeyPairSync, createHash, verify } = require("node:crypto");
const pool = require("../config/db");
const patientRoutes = require("../routes/patients");

test("completed snapshot export binds owner, version, status and payload integrity", async t => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  process.env.NOACARE_EXPORT_ED25519_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" });
  process.env.JWT_SECRET = "synthetic-assessment-snapshot-test-key";
  const originalQuery = pool.query;
  let observed;
  let row = { id: "9", patient_id: "7", status: "completed", version: 4,
    completed_at: "2026-01-01T00:00:00Z", completed_at_text: "2026-01-01T00:00:00.000001Z",
    patient_data_text: '{"clinicalInfo":{"indication":"NVAF"}}', patient_data: { clinicalInfo: { indication: "NVAF" } } };
  pool.query = async (sql, args) => {
    if (sql.includes("FROM healthcare_professionals")) {
      return { rowCount: 1, rows: [{ id: args[0], account_status: "active", token_version: 0 }] };
    }
    observed = { sql, args };
    const rows = args[0] === "9" && args[1] === "123" ? [row] : [];
    return { rowCount: rows.length, rows };
  };
  const app = express();
  app.use("/api/patients", patientRoutes);
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    pool.query = originalQuery;
    delete process.env.NOACARE_EXPORT_ED25519_PRIVATE_KEY;
    await new Promise(resolve => server.close(resolve));
  });
  await new Promise(resolve => server.once("listening", resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}/api/patients/assessment/9/export`;
  const token = sub => jwt.sign({ sub, role: "doctor", tokenVersion: 0 }, process.env.JWT_SECRET,
    { issuer: "NOACare", audience: "NOACare-API", expiresIn: "2m" });
  const call = (query = "?version=4", sub = "123") => fetch(endpoint + query, {
    headers: { Authorization: `Bearer ${token(sub)}` }
  });

  assert.equal((await fetch(endpoint + "?version=4")).status, 401);
  assert.equal((await call("?version=4","124")).status, 404);
  assert.equal((await call("?version=4&version=5")).status, 400);
  assert.equal((await call("?version=3")).status, 409);
  row = { ...row, status: "draft" };
  assert.equal((await call()).status, 409);
  row = { ...row, status: "completed" };
  const response = await call();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(response.headers.get("content-disposition"), /attachment.*noacare-assessment-9-v4\.json/);
  assert.deepEqual(observed.args, ["9", "123", 0]);
  assert.match(observed.sql, /p\.professional_id = a\.professional_id/);
  assert.match(observed.sql, /p\.archived_at IS NULL/);
  const envelope = await response.json();
  const payload = Buffer.from(envelope.payload, "base64");
  const signature = Buffer.from(envelope.signature, "base64");
  const decoded = JSON.parse(payload);
  assert.equal(decoded.version, 4);
  assert.equal(decoded.clinicalAuthorization, "not_asserted");
  assert.deepEqual(decoded.content, row.patient_data);
  assert.equal(envelope.keyFingerprintSha256, createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex"));
  assert.equal(verify(null, payload, publicKey, signature), true);
  assert.equal(verify(null, Buffer.concat([payload, Buffer.from(" ")]), publicKey, signature), false);

  const dir = mkdtempSync(join(tmpdir(), "noacare-export-test-"));
  try {
    const file = join(dir, "snapshot.json");
    const verifier = join(__dirname, "../scripts/verify-assessment-snapshot.cjs");
    writeFileSync(file, JSON.stringify(envelope));
    const check = fingerprint => spawnSync(process.execPath, [verifier, file, fingerprint], { encoding: "utf8" });
    assert.equal(check(envelope.keyFingerprintSha256).status, 0);
    assert.notEqual(check("0".repeat(64)).status, 0);
    writeFileSync(file, JSON.stringify({ ...envelope, payload: Buffer.concat([payload, Buffer.from(" ")]).toString("base64") }));
    assert.notEqual(check(envelope.keyFingerprintSha256).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  delete process.env.NOACARE_EXPORT_ED25519_PRIVATE_KEY;
  assert.equal((await call()).status, 503);
});
