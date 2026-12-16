const test = require("node:test");
const assert = require("node:assert/strict");
const { generateKeyPairSync } = require("node:crypto");
const { appendEvent, loadAuthorizationKey, loadConfiguredAuthorizationKey, verifyHistory } =
  require("../security/clinicalAuthorization");

const subject = {
  id: "51", patient_id: "8", version: 1, completed_at_text: "2026-12-12T00:00:00.000000Z",
  patient_data_text: '{"synthetic":true}'
};
const privatePem = pair => pair.privateKey.export({ type: "pkcs8", format: "pem" });
const publicPem = pair => pair.publicKey.export({ type: "spki", format: "pem" });
const asRow = event => ({
  event_sequence: event.sequence, assessment_version: event.version, decision: event.decision,
  actor_id: event.actorId, rationale: event.rationale, recorded_at_exact: event.recordedAt.replace(/Z$/, "000Z"),
  assessment_sha256: event.assessmentHash, event_sha256: event.eventHash,
  previous_sha256: event.previousHash, key_fingerprint: event.keyFingerprint, signature: event.signature
});

test("retired public key verifies historical events while the active key signs the next event", () => {
  const oldPair = generateKeyPairSync("ed25519");
  const newPair = generateKeyPairSync("ed25519");
  const oldKey = loadAuthorizationKey(privatePem(oldPair));
  const newKey = loadAuthorizationKey(privatePem(newPair), [publicPem(oldPair)]);
  const first = appendEvent(subject, oldKey, null, "10", "approve", "Reviewed synthetic record");
  const second = appendEvent(subject, newKey, first, "10", "revoke", "Revoked synthetic record");
  assert.notEqual(first.keyFingerprint, second.keyFingerprint);
  assert.equal(verifyHistory(subject, [asRow(first), asRow(second)], newKey).at(-1).decision, "revoke");
  assert.throws(() => verifyHistory(subject, [asRow(first)], loadAuthorizationKey(privatePem(newPair))), /integrity/);
});

test("external checkpoint rejects a valid signed prefix or divergent chain and permits verified extensions", () => {
  const pem = privatePem(generateKeyPairSync("ed25519"));
  const key = loadAuthorizationKey(pem);
  const first = appendEvent(subject, key, null, "10", "approve", "Reviewed synthetic record");
  const second = appendEvent(subject, key, first, "10", "revoke", "Revoked synthetic record");
  const third = appendEvent(subject, key, second, "10", "approve", "Reviewed again");
  const checkpoint = { kind: "assessment", id: "51", sequence: 2, eventHash: second.eventHash };
  const anchored = loadAuthorizationKey(pem, [], [checkpoint]);
  assert.throws(() => verifyHistory(subject, [asRow(first)], anchored), /checkpoint/);
  const different = appendEvent(subject, key, first, "10", "revoke", "Different synthetic review");
  assert.throws(() => verifyHistory(subject, [asRow(first), asRow(different)], anchored), /checkpoint/);
  assert.equal(verifyHistory(subject, [first, second, third].map(asRow), anchored).length, 3);
  const correction = { ...subject, correction_id: "51", correction_data_text: "{}",
    correction_created_at_text: "2026-12-12T00:00:00.000000Z", correction_reason: "Synthetic" };
  assert.deepEqual(verifyHistory(correction, [], anchored), []);
});

test("invalid trust configuration and unavailable configured checkpoints fail closed", () => {
  const pair = generateKeyPairSync("ed25519");
  const pem = privatePem(pair);
  assert.throws(() => loadAuthorizationKey(pem, [pem]), /public PEM/);
  assert.throws(() => loadAuthorizationKey(pem, [], [{ kind: "assessment", id: "51", sequence: 0 }]), /checkpoint/);
  assert.throws(() => loadConfiguredAuthorizationKey({
    NOACARE_AUTHORIZATION_ED25519_PRIVATE_KEY: pem,
    NOACARE_AUTHORIZATION_CHECKPOINT_FILE: "/noacare-test-nonexistent/checkpoints.json"
  }), { code: "ENOENT" });
});
