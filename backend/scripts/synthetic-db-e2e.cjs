"use strict";

const assert = require("node:assert/strict");
const { generateKeyPairSync, randomBytes, verify } = require("node:crypto");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { TARGET, LEDGER_SCOPE, readApproval, verifyDatabase } = require("./synthetic-db-preflight.cjs");
const { assertSyntheticApiPortAvailable } = require("./synthetic-e2e-port-guard.cjs");

const ORIGIN = "http://127.0.0.1:5001";

function createSession() {
  const cookies = new Map();
  let csrf;
  async function request(method, path, status, body) {
    const response = await fetch(`${ORIGIN}/api${path}`, {
      method, redirect: "error", signal: AbortSignal.timeout(7000),
      headers: {
        Origin: ORIGIN,
        Cookie: Array.from(cookies.values()).join("; "),
        ...(csrf ? { "X-CSRF-Token": csrf } : {}),
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    assert.equal(response.status, status, `${method} ${path}`);
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";", 1)[0];
      cookies.set(pair.split("=", 1)[0], pair);
    }
    const data = await response.json();
    if (data.csrfToken) csrf = data.csrfToken;
    return data;
  }
  return { request, getSessionCookie: () => cookies.get("noacare_session") };
}

async function seedAdministrator(db, password) {
  const bcrypt = require("bcryptjs");
  const { rows: [admin] } = await db.query(`INSERT INTO public.healthcare_professionals
    (full_name, professional_email, username, password_hash, professional_role, hospital_or_organization,
     registration_number, terms_accepted, privacy_accepted, professional_declaration, account_status)
    VALUES ('Synthetic Administrator', 'admin@example.invalid', 'synth-admin', $1, 'doctor',
      'Synthetic Fixture', 'SYNTHETIC-ADMIN', true, true, true, 'active')
    RETURNING id`, [await bcrypt.hash(password, 12)]);
  return admin.id;
}

function waitForServer(child) {
  return new Promise((resolveReady, reject) => {
    let buffered = "";
    const timeout = setTimeout(() => reject(new Error("Isolated API startup timed out.")), 12000);
    const finish = (error) => {
      clearTimeout(timeout);
      child.stdout.off("data", onOutput);
      child.off("error", onError);
      child.off("exit", onExit);
      if (error) reject(error);
      else resolveReady();
    };
    const onOutput = chunk => {
      buffered += chunk;
      if (buffered.includes("NOACare Backend Started")) finish();
    };
    const onError = () => finish(new Error("Could not start the isolated API."));
    const onExit = () => finish(new Error("Isolated API exited before startup."));
    child.stdout.on("data", onOutput);
    child.once("error", onError);
    child.once("exit", onExit);
  });
}

async function exerciseSignedLedgers(db, owner, other, assessment, patientId, correctionId, exportKey) {
  const assessmentPath = `/patients/assessment/${assessment.id}`;
  const correctionPath = `/patients/${patientId}/corrections/${correctionId}`;
  const assessmentLedger = `${assessmentPath}/authorization`;
  const correctionLedger = `${correctionPath}/authorization`;
  const version = assessment.version;
  const decision = { expectedVersion: version, decision: "approve", rationale: "Synthetic verified ledger decision" };

  assert.equal((await owner.request("GET", assessmentLedger, 200)).authorization.status, "unreviewed");
  assert.equal((await owner.request("GET", correctionLedger, 200)).authorization.status, "unreviewed");
  await other.request("GET", correctionLedger, 404);
  await owner.request("POST", assessmentLedger, 409, { ...decision, expectedVersion: version - 1 });
  const approved = await owner.request("POST", assessmentLedger, 201, decision);
  assert.equal(approved.authorization.status, "approved");
  assert.equal((await owner.request("GET", correctionLedger, 200)).authorization.status, "unreviewed");

  const corrected = await owner.request("POST", correctionLedger, 201, { ...decision, expectedHeadHash: null });
  assert.equal(corrected.authorization.status, "approved");
  await owner.request("POST", correctionLedger, 409, { ...decision, expectedHeadHash: null, decision: "revoke" });
  const revoked = await owner.request("POST", correctionLedger, 201, {
    ...decision, expectedHeadHash: corrected.authorization.headHash, decision: "revoke"
  });
  assert.equal(revoked.authorization.status, "revoked");
  assert.equal((await owner.request("GET", assessmentLedger, 200)).authorization.status, "approved");

  for (const [route, authorizationField, expectedStatus] of [
    [assessmentPath, "clinicalAuthorization", "approved"],
    [correctionPath, "correctionAuthorization", "revoked"]
  ]) {
    const envelope = await owner.request("GET", `${route}/export?version=${version}`, 200);
    const payload = Buffer.from(envelope.payload, "base64");
    assert.equal(verify(null, payload, exportKey.publicKey, Buffer.from(envelope.signature, "base64")), true);
    assert.equal(JSON.parse(payload)[authorizationField].status, expectedStatus);
  }

  const assessmentEvents = await db.query(
    "SELECT decision FROM public.assessment_authorization_events WHERE assessment_id = $1 ORDER BY event_sequence", [assessment.id]
  );
  const correctionEvents = await db.query(
    "SELECT decision FROM public.correction_authorization_events WHERE correction_id = $1 ORDER BY event_sequence", [correctionId]
  );
  assert.deepEqual(assessmentEvents.rows.map(row => row.decision), ["approve"]);
  assert.deepEqual(correctionEvents.rows.map(row => row.decision), ["approve", "revoke"]);
  await assert.rejects(db.query(
    "UPDATE public.assessment_authorization_events SET rationale = rationale WHERE assessment_id = $1", [assessment.id]
  ), /append-only/);
  await assert.rejects(db.query(
    "UPDATE public.correction_authorization_events SET rationale = rationale WHERE correction_id = $1", [correctionId]
  ), /append-only/);
  console.log("PASS separate signed assessment and correction ledgers, stale-head refusal, exports and append-only triggers");
}

async function runCases(db, adminId, password, exportKey, ledgerMode) {
  const admin = createSession();
  await admin.request("GET", "/auth/csrf", 200);
  await admin.request("POST", "/auth/login", 200, { username: "synth-admin", password });
  const clinicians = [];
  for (const name of ["owner", "other", "rejected"]) {
    const session = createSession();
    await session.request("GET", "/auth/csrf", 200);
    const {user} = await session.request("POST", "/auth/register", 201, {
      fullName: `Synthetic ${name}`, username: `synth-${name}`,
      professionalEmail: `${name}@example.invalid`, password, professionRole: "doctor",
      registrationNumber: `SYNTHETIC-${name.toUpperCase()}`, institution: "Synthetic Fixture",
      country: "India", termsAccepted: true, privacyAccepted: true, professionalDeclaration: true
    });
    assert.equal(user.account_status, "pending");
    await session.request("POST", "/auth/login", 403, { username: `synth-${name}`, password });
    await admin.request("POST", `/admin/accounts/${user.id}/decision`, 200, {
      decision: name === "rejected" ? "reject" : "approve", reason: "Synthetic isolated credential check"
    });
    await session.request("POST", "/auth/login", name === "rejected" ? 403 : 200, { username: `synth-${name}`, password });
    clinicians.push(session);
  }
  const audit = await db.query(`SELECT decision, previous_status, new_status FROM public.account_verification_audit
    WHERE administrator_id = $1 ORDER BY id`, [adminId]);
  assert.deepEqual(audit.rows.map(row => [row.decision, row.previous_status, row.new_status]), [
    ["approve", "pending", "active"], ["approve", "pending", "active"], ["reject", "pending", "suspended"]
  ]);
  console.log("PASS registration, account decisions, login and persisted administrator audit");

  const [owner, other] = clinicians;
  const code = "SYNTHETIC-E2E";
  const created = await owner.request("POST", "/patients", 201, {
    patientCode: code, regulatoryRegion: "USA",
    patientData: { patientId: code, age: 56, sex: "male", height: 170, weight: 75 }
  });
  const patientId = created.patient.id;
  const path = `/patients/assessment/${created.assessment.id}`;
  await other.request("GET", path, 404);
  // A second authenticated clinician must not be able to modify any stage
  // or complete the owner's synthetic assessment, even with its current version.
  const unauthorized = { expectedVersion: 1 };
  await other.request("PATCH", path, 409, { ...unauthorized, clinicalInfo: { indication: "DVT" } });
  await other.request("PATCH", `${path}/laboratory`, 409, {
    ...unauthorized, laboratoryVitals: { serumCreatinine: "9.9" }
  });
  await other.request("PATCH", `${path}/medications`, 409, {
    ...unauthorized, medicationDetails: { noacUnderAssessment: "Edoxaban" }
  });
  await other.request("PATCH", `${path}/complete`, 404, unauthorized);
  const { rows: [unchanged] } = await db.query(
    "SELECT version, current_step, status FROM public.assessments WHERE id = $1", [created.assessment.id]
  );
  assert.deepEqual([unchanged.version, unchanged.current_step, unchanged.status], [1, 1, "draft"]);
  console.log("PASS cross-owner writes are denied and synthetic assessment row stays unchanged");
  await owner.request("PATCH", `${path}/complete`, 400, { expectedVersion: 1 });

  const clinicalInfo = { indication: "NVAF", treatmentStatus: "Newly diagnosed", activeMajorBleeding: "No" };
  const laboratoryVitals = { serumCreatinine: "1.0", activeBleeding: "No" };
  const medicationDetails = {
    noacUnderAssessment: "Apixaban", isSwitching: "No",
    medicationReconciliationStatus: "EMPTY_CONFIRMED", medicationReviewCompleted: true, medications: []
  };
  assert.equal((await owner.request("PATCH", path, 200, { clinicalInfo, expectedVersion: 1 })).assessment.version, 2);
  await owner.request("PATCH", path, 409, { clinicalInfo, expectedVersion: 1 });
  assert.equal((await owner.request("PATCH", `${path}/laboratory`, 200, { laboratoryVitals, expectedVersion: 2 })).assessment.version, 3);
  assert.equal((await owner.request("PATCH", `${path}/medications`, 200, { medicationDetails, expectedVersion: 3 })).assessment.version, 4);
  const {assessment} = await owner.request("PATCH", `${path}/complete`, 200, { expectedVersion: 4 });
  assert.equal(assessment.status, "completed");
  assert.equal(assessment.version, 5);
  assert.ok(assessment.completed_at);
  await owner.request("PATCH", path, 409, { clinicalInfo, expectedVersion: 5 });
  console.log("PASS owner isolation, JSON persistence, stale versions and completion");

  const amendment = {
    sourceAssessmentId: assessment.id, expectedSourceVersion: assessment.version,
    reason: "Synthetic correction", details: "Synthetic validation record"
  };
  await other.request("POST", `/patients/${patientId}/corrections`, 404, amendment);
  await owner.request("POST", `/patients/${patientId}/corrections`, 409, {
    ...amendment, expectedSourceVersion: assessment.version - 1
  });
  const { correction } = await owner.request("POST", `/patients/${patientId}/corrections`, 201, amendment);
  assert.equal(Number(correction.source_assessment_version), assessment.version);
  const { rows: [persisted] } = await db.query(`SELECT version, status, completed_at, patient_data,
    (SELECT count(*)::integer FROM public.assessment_amendments WHERE source_assessment_id = a.id) AS amendment_count
    FROM public.assessments a WHERE id = $1`, [assessment.id]);
  assert.deepEqual(persisted.patient_data.clinicalInfo, clinicalInfo);
  assert.deepEqual(persisted.patient_data.laboratoryVitals, laboratoryVitals);
  assert.deepEqual(persisted.patient_data.medicationDetails, medicationDetails);
  assert.equal(persisted.status, "completed");
  assert.equal(persisted.version, 5);
  assert.equal(persisted.amendment_count, 1);

  if (ledgerMode) {
    await exerciseSignedLedgers(db, owner, other, assessment, patientId, correction.id, exportKey);
  } else {
    const snapshot = await owner.request("GET", `${path}/export?version=5`, 200);
    const payload = Buffer.from(snapshot.payload, "base64");
    assert.equal(verify(null, payload, exportKey.publicKey, Buffer.from(snapshot.signature, "base64")), true);
    assert.equal(JSON.parse(payload).clinicalAuthorization, "not_asserted");
    for (const route of [path, `/patients/${patientId}/corrections/${correction.id}`]) {
      const authorization = await owner.request("GET", `${route}/authorization`, 503);
      assert.equal(authorization.code, "AUTHORIZATION_UNAVAILABLE");
    }
    console.log("PASS canonical signed snapshot with both authorization ledgers disabled");
  }
  const oldCookie = owner.getSessionCookie();
  await owner.request("POST", "/auth/logout", 200);
  const replay = await fetch(`${ORIGIN}/api/auth/session`, {
    headers: { Cookie: oldCookie }, redirect: "error", signal: AbortSignal.timeout(7000)
  });
  assert.equal(replay.status, 401);
  console.log("PASS persisted amendment and revoked session");
}

async function main() {
  if (process.argv.length !== 2) throw new Error("This harness takes no command-line arguments.");
  const approval = readApproval(process.env);
  const ledgerMode = approval.scope === LEDGER_SCOPE;
  // Fail before any database connection or seed if the isolated API port is in use.
  await assertSyntheticApiPortAvailable(5001);
  // Load database dependencies only after approval and local API-port preflight.
  const { Client } = require("pg");
  const db = new Client({ ...TARGET, ssl: false, connectionTimeoutMillis: 5000, statement_timeout: 7000 });
  await db.connect();
  let child;
  let workDir;
  try {
    await verifyDatabase(db, approval);
    console.log("PASS approved disposable target identity, canonical history and empty application tables");
    workDir = await mkdtemp(join(tmpdir(), "noacare-e2e-"));
    const password = randomBytes(32).toString("hex");
    const exportKey = generateKeyPairSync("ed25519");
    const adminId = await seedAdministrator(db, password);
    const ledgerEnv = ledgerMode ? {
      NOACARE_CLINICAL_AUTHORIZATION_ENABLED: "true",
      NOACARE_CORRECTION_AUTHORIZATION_ENABLED: "true",
      NOACARE_AUTHORIZATION_ED25519_PRIVATE_KEY: generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" })
    } : {};
    child = spawn(process.execPath, [resolve(__dirname, "../server.js")], {
      cwd: workDir, stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...ledgerEnv,
        NODE_ENV: "development", NOACARE_TEST_MODE: "true", NOACARE_ISOLATED_TEST_MODE: "true",
        DB_HOST: TARGET.host, DB_PORT: String(TARGET.port), DB_NAME: TARGET.database, DB_USER: TARGET.user,
        FRONTEND_URL: ORIGIN, PORT: "5001", JWT_SECRET: randomBytes(32).toString("hex"),
        NOACARE_ADMIN_USER_IDS: String(adminId),
        NOACARE_EXPORT_ED25519_PRIVATE_KEY: exportKey.privateKey.export({ type: "pkcs8", format: "pem" })
      }
    });
    child.stderr.resume();
    await waitForServer(child);
    child.stdout.resume();
    await runCases(db, adminId, password, exportKey, ledgerMode);
    console.log("PASS synthetic PostgreSQL application integration.");
  } finally {
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      const closed = once(child, "close");
      child.kill("SIGTERM");
      const hardStop = setTimeout(() => child.kill("SIGKILL"), 12000);
      try { await closed; } finally { clearTimeout(hardStop); }
    }
    if (workDir) await rm(workDir, { recursive: true, force: true });
    await db.end();
  }
}

main().catch(error => {
  console.error("Synthetic E2E stopped:", error.message);
  process.exitCode = 1;
});
