import assert from "node:assert/strict";
import { evaluateRivaroxabanRules, RIVAROXABAN_SOURCES } from "../clinicalRules/rivaroxabanRules.js";

const result = evaluateRivaroxabanRules({
  region: "INDIA",
  indication: "NVAF",
  age: 66,
  crcl: 62,
  concomitantMedications: [],
  activeBleeding: false,
  liverDisease: "No",
  cirrhosis: "No"
});
const codes = result.flags.map((flag) => flag.code);
assert.ok(codes.includes("INDIA_RIVAROXABAN_BRAND_PI_FOUND_REGULATORY_CONFIRMATION_PENDING"));
assert.equal(result.sourceSet.verificationStatus, "INDIA_BRAND_PI_LOCATED_REGULATORY_STATUS_PENDING");
assert.match(result.sourceSet.documentUrl, /Rivaxa101520_PI_v5_300524/);
assert.ok(result.flags.some((flag) => flag.severity === "REVIEW" && flag.code === "INDIA_RIVAROXABAN_BRAND_PI_FOUND_REGULATORY_CONFIRMATION_PENDING"));
assert.equal(result.dose, null, "Rivaroxaban dose must remain suppressed while Indian brand authorisation is pending.");
assert.equal(result.doseGenerated, false);
console.log("PASS: India Rivaxa PI provenance is recorded; product authorisation remains pending and clinician review is retained.");
