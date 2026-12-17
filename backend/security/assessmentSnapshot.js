const { createHash, createPrivateKey, createPublicKey, sign } = require("node:crypto");
const { assessmentHash } = require("./clinicalAuthorization");

/** Signs the exact UTF-8 snapshot bytes, not a re-serialized JSON object. */
function signSnapshot(metadata, content, privatePem) {
  const privateKey = createPrivateKey(privatePem);
  if (privateKey.asymmetricKeyType !== "ed25519") throw new Error("Assessment snapshot requires an Ed25519 key");
  const publicDer = createPublicKey(privateKey).export({ format: "der", type: "spki" });
  if (typeof content !== "string") throw new Error("Missing persisted snapshot content");
  const payload = Buffer.from(`${JSON.stringify(metadata).slice(0, -1)},"content":${content}}`, "utf8");
  return {
    format: "noacare-signed-snapshot.v1",
    algorithm: "Ed25519",
    keyFingerprintSha256: createHash("sha256").update(publicDer).digest("hex"),
    publicKeySpki: publicDer.toString("base64"),
    payload: payload.toString("base64"),
    signature: sign(null, payload, privateKey).toString("base64")
  };
}

function signAssessmentSnapshot(assessment, privatePem, authorization = null) {
  const metadata = {
    schema: authorization ? "noacare.completed-assessment-snapshot.v2" : "noacare.completed-assessment-snapshot.v1",
    assessmentId: String(assessment.id),
    patientId: String(assessment.patient_id),
    version: Number(assessment.version),
    completedAt: assessment.completed_at_text,
    clinicalAuthorization: authorization ?? "not_asserted"
  };
  // The authorization binds the exact JSONB text. Export that same content without
  // round-tripping through JavaScript numbers and losing persisted precision.
  if (typeof assessment.completed_at_text !== "string" || typeof assessment.patient_data_text !== "string") {
    throw new Error("Exact persisted assessment text is unavailable");
  }
  const content = assessment.patient_data_text;
  return signSnapshot(metadata, content, privatePem);
}

function signCorrectionSnapshot(subject, privatePem, authorization = null) {
  const metadata = {
    schema: "noacare.correction-snapshot.v1",
    correctionId: String(subject.correction_id),
    sourceAssessmentId: String(subject.id),
    patientId: String(subject.patient_id),
    version: Number(subject.version),
    sourceAssessmentHash: assessmentHash(subject),
    correctionCreatedAt: subject.correction_created_at_text,
    exportedAt: new Date(subject.exported_at).toISOString(),
    reason: subject.correction_reason,
    correctionAuthorization: authorization ?? "not_asserted"
  };
  return signSnapshot(metadata, subject.correction_data_text, privatePem);
}

module.exports = { signAssessmentSnapshot, signCorrectionSnapshot };
