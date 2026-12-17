const test = require("node:test");
const assert = require("node:assert/strict");
const { generateKeyPairSync, verify } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "NOACare-local-correction-authorization-test-only";
const pool = require("../config/db");
const app = express();
app.use(express.json());
app.use("/api/patients", require("../routes/patients"));

const token = jwt.sign({ sub: "10", role: "doctor", tokenVersion: 0 }, process.env.JWT_SECRET,
  { issuer: "NOACare", audience: "NOACare-API", expiresIn: "5m" });
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
const persistKeys = [
  "correction_id", "event_sequence", "assessment_version", "decision", "actor_id", "rationale", "recorded_at",
  "assessment_sha256", "previous_sha256", "event_sha256", "key_fingerprint", "signature"
];

test("separate correction decisions bind the exact correction and source without authorizing the original", async (t) => {
  const originalConnect = pool.connect;
  const originalQuery = pool.query;
  process.env.NOACARE_CLINICAL_AUTHORIZATION_ENABLED = "true";
  delete process.env.NOACARE_CORRECTION_AUTHORIZATION_ENABLED;
  process.env.NOACARE_AUTHORIZATION_ED25519_PRIVATE_KEY = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" });
  const exportKey = generateKeyPairSync("ed25519");
  process.env.NOACARE_EXPORT_ED25519_PRIVATE_KEY = exportKey.privateKey.export({ type: "pkcs8", format: "pem" });
  const source = { id: "9", patient_id: "8", status: "completed", version: 3, professional_role: "doctor",
    completed_at: "2026-12-12T00:00:00.000Z", completed_at_text: "2026-12-12T00:00:00.000001Z",
    exported_at: "2026-12-12T00:00:01.000Z", patient_data_text: '{"indication":"NVAF"}' };
  let correction = { correction_id: "11", correction_reason: "Synthetic correction",
    correction_data_text: '{"syntheticValue":9007199254740992}', correction_created_at_text: "2026-12-12T00:00:03.000001Z" };
  let active = true;
  let lockedTokenVersion = 0;
  const events = [];
  const queries = [];
  let inserts = 0;
  pool.query = async (sql, values) => {
    if (sql.startsWith("WITH eligible AS MATERIALIZED")) {
      assert.match(sql, /h\.token_version = \$6/);
      assert.match(sql, /FOR SHARE OF p, a, h/);
      assert.match(sql, /WHERE \$7::int IS NULL OR version = \$7/);
      if (!active || values[5] !== lockedTokenVersion || values[0] !== "8" || values[4] !== "10") return { rowCount: 0, rows: [] };
      if (values[6] !== null && values[6] !== source.version) return { rowCount: 1, rows: [{ id: null }] };
      inserts++;
      return { rowCount: 1, rows: [{ id: "11", source_assessment_version: source.version }] };
    }
    if (sql.includes("FROM healthcare_professionals")) return { rowCount: 1, rows: [{ id: "10", account_status: "active", token_version: 0 }] };
    if (sql.includes("FROM public.assessment_amendments c")) {
      assert.doesNotMatch(sql, /FOR UPDATE/);
      return { rows: values[0] === "11" && values[1] === "8" && values[2] === "10" && values[3] === 0
        ? [{ ...source, ...correction }] : [] };
    }
    assert.fail(`Unexpected synthetic pool SQL: ${sql}`);
  };
  pool.connect = async () => ({
    query: async (sql, values) => {
      queries.push(sql);
      if (["BEGIN", "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY", "COMMIT", "ROLLBACK"].includes(sql)) return {};
      if (sql.includes("FROM patients")) {
        assert.match(sql, /archived_at IS NULL/);
        assert.match(sql, /h\.token_version = \$3/);
        assert.deepEqual(values, ["8", "10", 0]);
        return active && values[2] === lockedTokenVersion
          ? { rowCount: 1, rows: [{ id: "8" }] }
          : { rowCount: 0, rows: [] };
      }
      if (sql.includes("FROM assessments") && !sql.includes(" AS exported_at")) return { rows: [source] };
      if (sql.includes("FROM assessment_amendments c")) {
        assert.match(sql, /a\.version AS source_assessment_version/);
        assert.match(sql, /a\.professional_id = c\.professional_id/);
        return { rows: [{ ...correction, source_assessment_version: source.version }] };
      }
      if (sql.includes("FROM public.assessment_amendments c")) {
        assert.match(sql, /c\.patient_id = \$2 AND c\.professional_id = \$3/);
        assert.match(sql, /p\.archived_at IS NULL/);
        assert.match(sql, /h\.token_version = \$4/);
        if (queries.includes("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY") &&
            queries[queries.length - 2] === "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY") {
          assert.doesNotMatch(sql, /FOR UPDATE/);
        } else {
          assert.match(sql, /FOR UPDATE OF a, p, h/);
        }
        assert.doesNotMatch(sql, /FOR (UPDATE|SHARE) OF c/);
        return { rows: active && values[1] === "8" && values[2] === "10" && values[3] === lockedTokenVersion &&
          values[0] === correction.correction_id ? [{ ...source, ...correction }] : [] };
      }
      if (sql.includes(" AS exported_at")) return { rows: [source] };
      if (sql.includes("FROM public.assessment_authorization_events")) return { rows: [] };
      if (sql.includes("FROM public.correction_authorization_events")) return {
        rows: events.filter(event => event.correction_id === values[0]).map(event => ({
          ...event, recorded_at_exact: event.recorded_at_exact ?? event.recorded_at.replace(/Z$/, "000Z")
        }))
      };
      if (sql.startsWith("INSERT INTO public.correction_authorization_events")) {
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
    for (const key of ["NOACARE_CLINICAL_AUTHORIZATION_ENABLED", "NOACARE_CORRECTION_AUTHORIZATION_ENABLED",
      "NOACARE_AUTHORIZATION_ED25519_PRIVATE_KEY", "NOACARE_EXPORT_ED25519_PRIVATE_KEY"]) delete process.env[key];
    await new Promise(resolve => server.close(resolve));
  });
  await new Promise(resolve => server.once("listening", resolve));
  const root = `http://127.0.0.1:${server.address().port}/api/patients`;
  const url = `${root}/8/corrections/11/authorization`;
  const get = (target = url) => fetch(target, { headers });
  const post = (decision, expectedVersion = 3, rationale = "Synthetic clinical decision",
    expectedHeadHash = events.at(-1)?.event_sha256 ?? null) =>
    fetch(url, { method: "POST", headers, body: JSON.stringify({ decision, expectedVersion, expectedHeadHash, rationale }) });

  const correctionReport = (patient = "8", version = "3", correctionId = "11") =>
    get(`${root}/${patient}/corrections/${correctionId}/export?version=${version}`);

  await t.test("separate opt-in required and profile supplies exact source version", async () => {
    assert.equal((await get()).status, 503);
    assert.equal(queries.length, 0);
    const profile = await (await get(`${root}/profile/8`)).json();
    assert.equal(profile.corrections[0].source_assessment_version, 3);
    assert.equal(profile.assessments[0].version, profile.corrections[0].source_assessment_version);
    assert.equal(queries[0], "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    assert.equal(queries[4], "COMMIT");
    const profileQueryCount = queries.length;
    lockedTokenVersion = 1;
    assert.equal((await get(`${root}/profile/8`)).status, 404);
    assert.equal(queries.length, profileQueryCount + 3);
    assert.equal(queries.at(-1), "ROLLBACK");
    lockedTokenVersion = 0;
    const report = await correctionReport();
    assert.equal(report.status, 200);
    const body = JSON.parse(Buffer.from((await report.json()).payload, "base64"));
    assert.equal(body.correctionAuthorization, "not_asserted");
    assert.equal(body.clinicalAuthorization, undefined);
    process.env.NOACARE_CORRECTION_AUTHORIZATION_ENABLED = "true";
    const result = await (await get()).json();
    assert.equal(result.authorization.version, 3);
    assert.equal(result.authorization.status, "unreviewed");
    assert.equal(result.authorization.headHash, null);
  });

  await t.test("rejects wrong patient, inactive owner, revoked session, stale version and non-doctor", async () => {
    assert.equal((await get(`${root}/13/corrections/11/authorization`)).status, 404);
    active = false;
    assert.equal((await post("approve")).status, 404);
    active = true;
    lockedTokenVersion = 1;
    assert.equal((await post("approve")).status, 404);
    lockedTokenVersion = 0;
    assert.equal((await post("approve", 2)).status, 409);
    assert.equal((await post("approve", 3, " ")).status, 400);
    source.professional_role = "pharmacist";
    assert.equal((await post("approve")).status, 403);
    source.professional_role = "doctor";
    assert.equal(events.length, 0);
  });

  await t.test("correction creation atomically checks expected source and current session", async () => {
    const record = expectedSourceVersion => fetch(`${root}/8/corrections`, { method: "POST", headers,
      body: JSON.stringify({ sourceAssessmentId: "9", expectedSourceVersion, reason: "Synthetic", details: "Synthetic" }) });
    assert.equal((await record("3")).status, 400);
    const stale = await record(2);
    assert.equal(stale.status, 409);
    assert.equal((await stale.json()).code, "CORRECTION_SOURCE_VERSION_CONFLICT");
    lockedTokenVersion = 1;
    try {
      assert.equal((await record(3)).status, 404);
      assert.equal(inserts, 0);
    } finally {
      lockedTokenVersion = 0;
    }
    const current = await record(3);
    assert.equal(current.status, 201);
    assert.equal((await current.json()).correction.source_assessment_version, 3);
    assert.equal((await record(undefined)).status, 201);
    assert.equal(inserts, 2);
  });

  await t.test("approval and revocation remain separate from the source export", async () => {
    for (const [decision, state] of [["reject", "rejected"], ["approve", "approved"]]) {
      const response = await post(decision);
      assert.equal(response.status, 201);
      const payload = await response.json();
      assert.equal(payload.authorization.status, state);
      assert.equal(payload.authorization.headHash, events.at(-1).event_sha256);
      if (decision === "reject") {
        const stale = await post("approve", 3, "Second reviewer used an old head", null);
        assert.equal(stale.status, 409);
        assert.equal((await stale.json()).code, "AUTHORIZATION_HEAD_CONFLICT");
        assert.equal(events.length, 1);
      }
    }
    const exported = await get(`${root}/assessment/9/export?version=3`);
    assert.equal(exported.status, 200);
    const snapshot = JSON.parse(Buffer.from((await exported.json()).payload, "base64"));
    assert.equal(snapshot.clinicalAuthorization.status, "unreviewed");
    assert.equal(snapshot.clinicalAuthorization.ledgerHeadHash, null);
    assert.deepEqual(snapshot.content, { indication: "NVAF" });
    assert.equal((await post("reject")).status, 409);
    const revoked = await (await post("revoke")).json();
    assert.equal(revoked.authorization.status, "revoked");
    assert.equal(revoked.events.length, 3);
    assert.equal(revoked.events[2].previousHash, revoked.events[1].eventHash);
  });

  await t.test("standalone signed correction export verifies exact scope, version, content and history", async () => {
    assert.equal((await correctionReport("13")).status, 404);
    assert.equal((await correctionReport("8", "2")).status, 409);
    assert.equal((await correctionReport("8", "3&version=4")).status, 400);
    assert.equal((await correctionReport("8", "3", "oops")).status, 400);
    const response = await correctionReport();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.match(response.headers.get("Content-Disposition"), /noacare-correction-11-source-v3\.json/);
    const envelope = await response.json();
    const payload = Buffer.from(envelope.payload, "base64");
    assert.ok(verify(null, payload, exportKey.publicKey, Buffer.from(envelope.signature, "base64")));
    assert.match(payload.toString(), /"syntheticValue":9007199254740992/);
    const snapshot = JSON.parse(payload);
    assert.equal(snapshot.schema, "noacare.correction-snapshot.v1");
    assert.equal(snapshot.correctionId, "11");
    assert.equal(snapshot.sourceAssessmentId, "9");
    assert.equal(snapshot.version, 3);
    assert.equal(snapshot.reason, "Synthetic correction");
    assert.match(snapshot.sourceAssessmentHash, /^[0-9a-f]{64}$/);
    assert.equal(snapshot.clinicalAuthorization, undefined);
    assert.equal(snapshot.correctionAuthorization.status, "revoked");
    assert.equal(snapshot.correctionAuthorization.decisionEventHash, events.at(-1).event_sha256);
    assert.equal(snapshot.correctionAuthorization.correctionHash, events.at(-1).assessment_sha256);

    const dir = mkdtempSync(join(tmpdir(), "noacare-correction-export-test-"));
    try {
      const filename = join(dir, "correction.json");
      writeFileSync(filename, JSON.stringify(envelope));
      const verifier = join(__dirname, "../scripts/verify-assessment-snapshot.cjs");
      const verified = spawnSync(process.execPath, [verifier, filename, envelope.keyFingerprintSha256], { encoding: "utf8" });
      assert.equal(verified.status, 0, verified.stderr);
      assert.match(verified.stdout, /Recorded correction authorization: revoked/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  await t.test("exact correction or source text tampering prevents further use", async () => {
    const original = correction;
    correction = { ...correction, correction_data_text: '{"syntheticValue":9007199254740993}' };
    assert.equal((await get()).status, 503);
    const failedExport = await correctionReport();
    assert.equal(failedExport.status, 503);
    assert.equal(failedExport.headers.get("Content-Disposition"), null);
    correction = original;
    events[0].recorded_at_exact = events[0].recorded_at.replace(/Z$/, "001Z");
    assert.equal((await get()).status, 503);
    delete events[0].recorded_at_exact;
    const previous = source.patient_data_text;
    source.patient_data_text = '{"indication":"DVT"}';
    assert.equal((await post("approve")).status, 503);
    source.patient_data_text = previous;
    // Replaying a valid record against a different correction cannot verify.
    correction = { ...original, correction_id: "12" };
    events[0].correction_id = "12";
    assert.equal((await get(`${root}/8/corrections/12/authorization`)).status, 503);
    assert.equal(events.length, 3);
  });
});
