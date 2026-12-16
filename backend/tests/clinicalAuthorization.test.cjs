const test = require("node:test");
const assert = require("node:assert/strict");
const { createPublicKey, generateKeyPairSync, verify } = require("node:crypto");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "NOACare-local-clinical-authorization-test-only";
const pool = require("../config/db");
const router = require("../routes/patients");
const app = express();
app.use(express.json());
app.use("/api/patients", router);

const token = jwt.sign({ sub: "10", role: "doctor", tokenVersion: 0 }, process.env.JWT_SECRET,
  { issuer: "NOACare", audience: "NOACare-API", expiresIn: "5m" });
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
const persistKeys = [
  "assessment_id", "event_sequence", "assessment_version", "decision", "actor_id", "rationale", "recorded_at",
  "assessment_sha256", "previous_sha256", "event_sha256", "key_fingerprint", "signature"
];

test("clinical authorization fails closed and records a signed, version-scoped workflow", async (t) => {
  const originalConnect = pool.connect;
  const originalQuery = pool.query;
  const signingKey = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" });
  process.env.NOACARE_AUTHORIZATION_ED25519_PRIVATE_KEY = signingKey;
  const exportKey = generateKeyPairSync("ed25519");
  process.env.NOACARE_EXPORT_ED25519_PRIVATE_KEY = exportKey.privateKey.export({ type: "pkcs8", format: "pem" });
  delete process.env.NOACARE_CLINICAL_AUTHORIZATION_ENABLED;
  let current = { id: "9", patient_id: "8", status: "completed", version: 3, professional_role: "doctor",
    completed_at: "2026-12-12T00:00:00.000Z", completed_at_text: "2026-12-12T00:00:00.000001Z",
    exported_at: "2026-12-12T00:00:01.000Z",
    patient_data_text: '{"indication":"NVAF","regionalProduct":"Synthetic"}' };
  let lockedTokenVersion = 0;
  const events = [];
  const transactions = [];
  pool.query = async () => ({ rowCount: 1, rows: [{ id: "10", account_status: "active", token_version: 0 }] });
  pool.connect = async () => ({
    query: async (sql, values) => {
      if (["BEGIN", "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY", "COMMIT", "ROLLBACK"].includes(sql)) {
        transactions.push(sql); return {};
      }
      if (sql.startsWith("SELECT a.id")) {
        assert.match(sql, /p\.archived_at IS NULL/);
        assert.match(sql, /h\.account_status = 'active'/);
        assert.match(sql, /h\.token_version = \$3/);
        if (sql.includes(" AS exported_at")) {
          assert.equal(transactions.at(-1), "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
        } else {
          assert.match(sql, /FOR UPDATE OF a, p, h/);
        }
        assert.deepEqual(values, ["9", "10", 0]);
        return { rows: current && values[2] === lockedTokenVersion ? [current] : [] };
      }
      if (sql.startsWith("SELECT event_sequence")) return { rows: events.map(row => ({ ...row, recorded_at_exact: row.recorded_at.replace(/Z$/, "000Z") })) };
      if (sql.startsWith("INSERT INTO public.assessment_authorization_events")) {
        assert.equal(values[4], "10");
        events.push(Object.fromEntries(persistKeys.map((key, i) => [key, values[i]])));
        return { rowCount: 1 };
      }
      assert.fail(`Unexpected synthetic SQL: ${sql}`);
    },
    release() {}
  });
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    pool.connect = originalConnect;
    pool.query = originalQuery;
    delete process.env.NOACARE_CLINICAL_AUTHORIZATION_ENABLED;
    delete process.env.NOACARE_AUTHORIZATION_ED25519_PRIVATE_KEY;
    delete process.env.NOACARE_EXPORT_ED25519_PRIVATE_KEY;
    await new Promise(resolve => server.close(resolve));
  });
  await new Promise(resolve => server.once("listening", resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/patients/assessment/9/authorization`;
  const get = () => fetch(url, { headers });
  const report = version => fetch(url.replace(/authorization$/, `export?version=${version}`), { headers });
  const post = (decision, expectedVersion = 3, rationale = "Synthetic clinical decision") =>
    fetch(url, { method: "POST", headers, body: JSON.stringify({ decision, expectedVersion, rationale }) });

  await t.test("unconfigured feature cannot read or persist decisions", async () => {
    const response = await get();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal((await response.json()).code, "AUTHORIZATION_UNAVAILABLE");
    assert.equal(transactions.length, 0);
    process.env.NOACARE_CLINICAL_AUTHORIZATION_ENABLED = "true";
  });

  await t.test("empty rationale, stale versions, draft status and lost ownership fail closed", async () => {
    assert.equal((await post("approve", 3, "   ")).status, 400);
    assert.equal((await post("approve", 2)).status, 409);
    const saved = current;
    current = { ...current, status: "draft" };
    assert.equal((await post("approve")).status, 409);
    current = null;
    assert.equal((await get()).status, 404);
    assert.equal((await post("approve")).status, 404);
    current = saved;
    assert.equal(events.length, 0);
  });

  await t.test("doctor JWT alone cannot grant authorization; DB role controls decision", async () => {
    current.professional_role = "pharmacist";
    const result = await (await get()).json();
    assert.equal(result.authorization.canDecide, false);
    assert.equal((await post("approve")).status, 403);
    assert.equal(events.length, 0);
    current.professional_role = "doctor";
  });

  await t.test("token revoked after middleware authorization cannot persist a decision", async () => {
    lockedTokenVersion = 1;
    try {
      assert.equal((await post("approve")).status, 404);
      assert.equal(events.length, 0);
    } finally {
      lockedTokenVersion = 0;
    }
  });

  await t.test("reject, supersede, revoke, and reapprove retain exact predecessor history", async () => {
    assert.equal((await post("revoke")).status, 409);
    for (const [decision, expected] of [["reject", "rejected"], ["approve", "approved"], ["revoke", "revoked"], ["approve", "approved"]]) {
      const response = await post(decision);
      assert.equal(response.status, 201);
      const payload = await response.json();
      assert.equal(payload.authorization.status, expected);
      assert.equal(payload.authorization.version, 3);
      assert.equal(payload.events.at(-1).actorId, "10");
    }
    assert.equal((await post("approve")).status, 409);
    const result = await (await get()).json();
    assert.equal(result.authorization.status, "approved");
    assert.equal(result.events.length, 4);
    for (let i = 1; i < result.events.length; i++) {
      assert.equal(result.events[i].previousHash, result.events[i - 1].eventHash);
    }
  });

  await t.test("newer saved version has no inherited authorization and can be signed", async () => {
    current = { ...current, version: 4, patient_data_text: '{"indication":"DVT","preservedNumber":9007199254740992}' };
    const result = await (await get()).json();
    assert.equal(result.authorization.status, "unreviewed");
    assert.equal(result.events.length, 4);
    assert.equal((await post("approve", 3)).status, 409);
    assert.equal((await post("approve", 4)).status, 201);
    assert.equal(events[4].assessment_version, 4);
    assert.notEqual(events[4].assessment_sha256, events[3].assessment_sha256);
  });

  await t.test("export records the verified authorization at the same snapshot and preserves exact numbers", async () => {
    const result = await report(4);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("Cache-Control"), "no-store");
    const envelope = await result.json();
    const bytes = Buffer.from(envelope.payload, "base64");
    const signature = Buffer.from(envelope.signature, "base64");
    assert.equal(verify(null, bytes, exportKey.publicKey, signature), true);
    assert.equal(verify(null, bytes, createPublicKey(signingKey), signature), false);
    const snapshot = JSON.parse(bytes);
    assert.equal(snapshot.schema, "noacare.completed-assessment-snapshot.v2");
    assert.equal(snapshot.clinicalAuthorization.status, "approved");
    assert.equal(snapshot.clinicalAuthorization.version, 4);
    assert.equal(snapshot.clinicalAuthorization.asOf, current.exported_at);
    assert.equal(snapshot.clinicalAuthorization.decisionEventHash, events.at(-1).event_sha256);
    assert.match(bytes.toString("utf8"), /"preservedNumber":9007199254740992/);
    assert.equal(snapshot.clinicalAuthorization.rationale, undefined);

    assert.equal((await post("revoke", 4)).status, 201);
    const updated = await report(4);
    assert.equal(updated.status, 200);
    const latest = JSON.parse(Buffer.from((await updated.json()).payload, "base64"));
    assert.equal(latest.clinicalAuthorization.status, "revoked");
    assert.notEqual(latest.clinicalAuthorization.decisionEventHash, snapshot.clinicalAuthorization.decisionEventHash);
  });

  await t.test("assessment payload changes and modified audit rows are detected", async () => {
    const previous = current;
    current = { ...current, patient_data_text: '{"indication":"DVT","preservedNumber":9007199254740993}' };
    assert.equal((await get()).status, 503);
    current = previous;
    events[0].rationale = "Tampered rationale";
    assert.equal((await get()).status, 503);
    const exportResponse = await report(4);
    assert.equal(exportResponse.status, 503);
    assert.equal(exportResponse.headers.get("Content-Disposition"), null);
    assert.equal((await post("revoke", 4)).status, 503);
    assert.equal(events.length, 6);
  });
});
