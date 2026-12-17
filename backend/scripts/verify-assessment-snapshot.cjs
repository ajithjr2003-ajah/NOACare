"use strict";

const { readFileSync } = require("node:fs");
const { createHash, createPublicKey, verify } = require("node:crypto");

try {
  const [, , filename, fingerprint] = process.argv;
  if (!filename || !/^[a-f0-9]{64}$/.test(fingerprint || "")) {
    throw new Error("Usage: node verify-assessment-snapshot.cjs <snapshot.json> <trusted lowercase SHA-256 fingerprint>");
  }
  const envelope = JSON.parse(readFileSync(filename, "utf8"));
  if (envelope.format !== "noacare-signed-snapshot.v1" || envelope.algorithm !== "Ed25519") {
    throw new Error("Unrecognized export format.");
  }
  const keyBytes = Buffer.from(envelope.publicKeySpki, "base64");
  const computed = createHash("sha256").update(keyBytes).digest("hex");
  if (computed !== fingerprint || computed !== envelope.keyFingerprintSha256) {
    throw new Error("The signing key does not match the trusted fingerprint.");
  }
  const publicKey = createPublicKey({ key: keyBytes, format: "der", type: "spki" });
  if (publicKey.asymmetricKeyType !== "ed25519" ||
      !verify(null, Buffer.from(envelope.payload, "base64"), publicKey, Buffer.from(envelope.signature, "base64"))) {
    throw new Error("The export signature did not verify.");
  }
  const payload = JSON.parse(Buffer.from(envelope.payload, "base64").toString("utf8"));
  if (payload.schema === "noacare.correction-snapshot.v1") {
    const correction = payload.correctionAuthorization;
    if (correction === "not_asserted") {
      console.log("Signature verified for the saved correction. Correction authorization is not asserted.");
    } else if (correction?.version === payload.version &&
        ["unreviewed", "approved", "rejected", "revoked"].includes(correction.status) &&
        Number.isFinite(Date.parse(correction.asOf))) {
      console.log(`Signature verified for the saved correction. Recorded correction authorization: ${correction.status} as of ${correction.asOf}.`);
      console.log("Check the current correction authorization record before relying on this snapshot.");
    } else {
      throw new Error("Unrecognized correction authorization payload.");
    }
  } else if (payload.schema === "noacare.completed-assessment-snapshot.v1" &&
      payload.clinicalAuthorization === "not_asserted") {
    console.log("Signature verified for the saved snapshot. Clinical authorization is not asserted.");
  } else if (payload.schema === "noacare.completed-assessment-snapshot.v2" &&
      payload.clinicalAuthorization?.version === payload.version &&
      ["unreviewed", "approved", "rejected", "revoked"].includes(payload.clinicalAuthorization.status) &&
      Number.isFinite(Date.parse(payload.clinicalAuthorization.asOf))) {
    const { status, asOf } = payload.clinicalAuthorization;
    console.log(`Signature verified for the saved snapshot. Recorded clinical authorization: ${status} as of ${asOf}.`);
    console.log("Check the current authorization record before relying on this snapshot.");
  } else {
    throw new Error("Unrecognized snapshot payload.");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
