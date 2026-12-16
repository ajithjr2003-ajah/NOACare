import assert from "node:assert/strict";
import { evaluateEdoxabanRules } from "./edoxabanRules.js";

const completeNegative = {
  region: "EU",
  indication: "NVAF",
  age: 68,
  crcl: 72,
  weight: 74,
  concomitantMedications: ["metformin"],
  activeBleeding: false,
  mechanicalHeartValve: false,
  moderateSevereMitralStenosis: false,
  triplePositiveAPS: false,
  pregnant: false,
  breastfeeding: false,
  hepaticCoagulopathy: false,
  severeHypersensitivity: false
};

const codes = (result) => new Set(result.flags.map((flag) => flag.code));
const evaluate = (overrides = {}) =>
  evaluateEdoxabanRules({ ...completeNegative, ...overrides });

{
  const result = evaluate();
  assert.equal(result.doseRecommendation, null);
  assert.equal(result.flags.some((f) => f.code.endsWith("_STATUS_UNKNOWN")), false);
  console.log("PASS: explicit negative safety confirmations do not create unknown-status flags");
}

const unknownCases = [
  ["activeBleeding", "BLEEDING_STATUS_MISSING"],
  ["mechanicalHeartValve", "MECHANICAL_HEART_VALVE_STATUS_UNKNOWN"],
  ["moderateSevereMitralStenosis", "MITRAL_STENOSIS_STATUS_UNKNOWN"],
  ["triplePositiveAPS", "TRIPLE_POSITIVE_APS_STATUS_UNKNOWN"],
  ["pregnant", "PREGNANCY_STATUS_UNKNOWN"],
  ["breastfeeding", "BREASTFEEDING_STATUS_UNKNOWN"],
  ["hepaticCoagulopathy", "HEPATIC_COAGULOPATHY_STATUS_UNKNOWN"],
  ["severeHypersensitivity", "SEVERE_HYPERSENSITIVITY_STATUS_UNKNOWN"]
];

for (const [field, expectedCode] of unknownCases) {
  for (const unknownValue of [undefined, null, "", "Unknown", "not recorded"]) {
    const result = evaluate({ [field]: unknownValue });
    assert.ok(codes(result).has(expectedCode), `${field}=${String(unknownValue)} should emit ${expectedCode}`);
    assert.equal(result.status, "MANUAL_REVIEW_REQUIRED");
    assert.equal(result.doseRecommendation, null);
  }
}
console.log(`PASS: ${unknownCases.length} direct-engine safety fields gate missing/unknown values`);

const positiveCases = [
  ["activeBleeding", "ACTIVE_PATHOLOGICAL_BLEEDING"],
  ["pregnant", "PREGNANCY_CONTRAINDICATED"],
  ["breastfeeding", "BREASTFEEDING_CONTRAINDICATED"],
  ["hepaticCoagulopathy", "HEPATIC_COAGULOPATHY"],
  ["severeHypersensitivity", "SEVERE_HYPERSENSITIVITY"]
];
for (const [field, expectedCode] of positiveCases) {
  const result = evaluate({ [field]: true });
  assert.ok(codes(result).has(expectedCode), `${field}=true should emit ${expectedCode}`);
  assert.equal(result.status, "BLOCK_AND_CLINICIAN_REVIEW");
  assert.equal(result.doseRecommendation, null);
}
console.log(`PASS: ${positiveCases.length} positive contraindication fields block`);

for (const field of ["mechanicalHeartValve", "moderateSevereMitralStenosis", "triplePositiveAPS"]) {
  const result = evaluate({ [field]: "Yes" });
  assert.ok(result.flags.some((f) => f.severity === "REVIEW"));
  assert.equal(result.doseRecommendation, null);
}
console.log("PASS: valve disease and triple-positive APS trigger specialist review");

for (const field of unknownCases.map(([field]) => field)) {
  const result = evaluate({ [field]: "No" });
  assert.equal(result.flags.some((f) => f.code.includes("STATUS_UNKNOWN")), false, `${field}=No must be recognised`);
}
console.log("PASS: explicit No strings are recognised for all safety fields");

const yesString = evaluate({ activeBleeding: "Yes" });
assert.ok(codes(yesString).has("ACTIVE_PATHOLOGICAL_BLEEDING"));
const noString = evaluate({ activeBleeding: "No" });
assert.ok(!codes(noString).has("ACTIVE_PATHOLOGICAL_BLEEDING"));
console.log("PASS: Yes/No string normalization");

console.log("Edoxaban direct-engine safety regression: all assertions passed.");
