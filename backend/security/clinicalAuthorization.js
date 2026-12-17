const { createHash, createPrivateKey, createPublicKey, sign, verify } = require("node:crypto");

const { readFileSync } = require("node:fs");

const FORMAT = "noacare.clinical-authorization.v1";
const CORRECTION_FORMAT = "noacare.correction-authorization.v1";
const STATUS = { approve: "approved", reject: "rejected", revoke: "revoked" };
const sha256 = value => createHash("sha256").update(value).digest("hex");

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function assessmentHash(assessment) {
  if (typeof assessment.patient_data_text !== "string" || typeof assessment.completed_at_text !== "string") {
    throw new Error("Exact persisted assessment text is unavailable");
  }
  return sha256(canonicalJson({
    assessmentId: String(assessment.id),
    patientId: String(assessment.patient_id),
    version: Number(assessment.version),
    completedAt: assessment.completed_at_text,
    contentJsonb: assessment.patient_data_text
  }));
}

function authorizationContentHash(subject) {
  if (subject.correction_id === undefined) return assessmentHash(subject);
  if (typeof subject.correction_data_text !== "string" ||
      typeof subject.correction_created_at_text !== "string" || typeof subject.correction_reason !== "string") {
    throw new Error("Exact persisted correction text is unavailable");
  }
  return sha256(canonicalJson({
    format: CORRECTION_FORMAT,
    correctionId: String(subject.correction_id),
    correctionReason: subject.correction_reason,
    correctionCreatedAt: subject.correction_created_at_text,
    correctionJsonb: subject.correction_data_text,
    sourceAssessmentHash: assessmentHash(subject)
  }));
}

function loadAuthorizationKey(pem, retiredPublicKeys = [], checkpoints = []) {
  const privateKey = createPrivateKey(pem);
  if (privateKey.asymmetricKeyType !== "ed25519") throw new Error("Invalid authorization key type");
  const publicKey = createPublicKey(privateKey);
  const fingerprintFor = key => sha256(key.export({ format: "der", type: "spki" }));
  const fingerprint = fingerprintFor(publicKey);
  const verificationKeys = new Map([[fingerprint, publicKey]]);
  if (!Array.isArray(retiredPublicKeys) || retiredPublicKeys.length > 32 || !Array.isArray(checkpoints)) {
    throw new Error("Invalid authorization trust configuration");
  }
  for (const retiredPem of retiredPublicKeys) {
    if (typeof retiredPem !== "string" || !retiredPem.trim().startsWith("-----BEGIN PUBLIC KEY-----")) {
      throw new Error("Retired authorization key must be a public PEM");
    }
    const retiredKey = createPublicKey(retiredPem);
    if (retiredKey.asymmetricKeyType !== "ed25519") throw new Error("Invalid retired authorization key type");
    verificationKeys.set(fingerprintFor(retiredKey), retiredKey);
  }
  const anchors = new Map();
  for (const anchor of checkpoints) {
    if (!anchor || !["assessment", "correction"].includes(anchor.kind) ||
        typeof anchor.id !== "string" || !/^[1-9]\d{0,18}$/.test(anchor.id) ||
        !Number.isSafeInteger(anchor.sequence) || anchor.sequence < 1 ||
        typeof anchor.eventHash !== "string" || !/^[a-f0-9]{64}$/.test(anchor.eventHash)) {
      throw new Error("Invalid external authorization checkpoint");
    }
    const subject = `${anchor.kind}:${anchor.id}`;
    if (anchors.has(subject)) throw new Error("Duplicate authorization checkpoint subject");
    anchors.set(subject, anchor);
  }
  return { privateKey, publicKey, fingerprint, verificationKeys, anchors };
}

function loadConfiguredAuthorizationKey(env = process.env) {
  const retired = JSON.parse(env.NOACARE_AUTHORIZATION_RETIRED_PUBLIC_KEYS_JSON ?? "[]");
  const checkpointFile = env.NOACARE_AUTHORIZATION_CHECKPOINT_FILE;
  const checkpoints = checkpointFile ? JSON.parse(readFileSync(checkpointFile, "utf8")) : [];
  return loadAuthorizationKey(env.NOACARE_AUTHORIZATION_ED25519_PRIVATE_KEY, retired, checkpoints);
}

function asEvent(row) {
  // Service timestamps are written as millisecond ISO instants. Verify the
  // stored microseconds before normalizing to the original signed format.
  const recordedAt = row.recorded_at_exact;
  if (typeof recordedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}000Z$/.test(recordedAt)) {
    throw new Error("Authorization history timestamp precision changed");
  }
  return {
    sequence: Number(row.event_sequence),
    version: Number(row.assessment_version),
    decision: row.decision,
    actorId: String(row.actor_id),
    rationale: row.rationale,
    recordedAt: `${recordedAt.slice(0, -4)}Z`,
    assessmentHash: row.assessment_sha256,
    eventHash: row.event_sha256,
    previousHash: row.previous_sha256,
    keyFingerprint: row.key_fingerprint,
    signature: row.signature
  };
}

function signedPayload(subject, event) {
  const correction = subject.correction_id !== undefined;
  return canonicalJson({
    format: correction ? CORRECTION_FORMAT : FORMAT,
    assessmentId: String(subject.id),
    ...(correction ? { correctionId: String(subject.correction_id) } : {}),
    sequence: event.sequence,
    version: event.version,
    decision: event.decision,
    actorId: event.actorId,
    rationale: event.rationale,
    recordedAt: event.recordedAt,
    assessmentHash: event.assessmentHash,
    previousHash: event.previousHash,
    keyFingerprint: event.keyFingerprint
  });
}

function allowedDecisions(previous) {
  if (!previous) return ["approve", "reject"];
  if (previous.decision === "approve") return ["revoke"];
  if (previous.decision === "reject") return ["approve"];
  return ["approve", "reject"];
}

function verifyHistory(assessment, rows, key) {
  const events = [];
  const currentVersion = Number(assessment.version);
  const currentHash = authorizationContentHash(assessment);
  for (const row of rows) {
    const event = asEvent(row);
    const prev = events.at(-1);
    const sameVersion = prev?.version === event.version ? prev : null;
    const payload = signedPayload(assessment, event);
    const publicKey = key.verificationKeys.get(event.keyFingerprint);
    if (event.sequence !== events.length + 1 ||
        event.previousHash !== (prev?.eventHash ?? null) ||
        event.version > currentVersion || event.version < (prev?.version ?? 1) ||
        !publicKey || event.eventHash !== sha256(payload) ||
        !verify(null, Buffer.from(payload), publicKey, Buffer.from(event.signature, "base64")) ||
        !allowedDecisions(sameVersion).includes(event.decision) ||
        (sameVersion && event.assessmentHash !== sameVersion.assessmentHash) ||
        (event.version === currentVersion && event.assessmentHash !== currentHash)) {
      throw new Error("Authorization history integrity failure");
    }
    events.push(event);
  }
  const subject = assessment.correction_id === undefined
    ? `assessment:${assessment.id}` : `correction:${assessment.correction_id}`;
  const anchor = key.anchors.get(subject);
  if (anchor && events[anchor.sequence - 1]?.eventHash !== anchor.eventHash) {
    throw new Error("Authorization history disagrees with the external checkpoint");
  }
  return events;
}

function appendEvent(assessment, key, previous, actorId, decision, rationale) {
  const event = {
    sequence: (previous?.sequence ?? 0) + 1,
    version: Number(assessment.version),
    decision,
    actorId: String(actorId),
    rationale,
    recordedAt: new Date().toISOString(),
    assessmentHash: authorizationContentHash(assessment),
    previousHash: previous?.eventHash ?? null,
    keyFingerprint: key.fingerprint
  };
  const payload = signedPayload(assessment, event);
  return {
    ...event,
    eventHash: sha256(payload),
    signature: sign(null, Buffer.from(payload), key.privateKey).toString("base64")
  };
}

function summarizeAuthorization(assessment, events) {
  const version = Number(assessment.version);
  const latest = events.at(-1);
  const current = latest?.version === version ? latest : null;
  const canDecide = assessment.professional_role === "doctor";
  return {
    version,
    status: current ? STATUS[current.decision] : "unreviewed",
    canDecide,
    allowedDecisions: canDecide ? allowedDecisions(current) : [],
    ...(assessment.correction_id !== undefined ? { headHash: latest?.eventHash ?? null } : {})
  };
}

module.exports = { appendEvent, assessmentHash, loadAuthorizationKey, loadConfiguredAuthorizationKey, summarizeAuthorization, verifyHistory };
