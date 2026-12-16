import assert from "node:assert/strict";
import { evaluateEdoxabanRules } from "./src/clinicalRules/edoxabanRules.js";

const base = {
  age: 65,
  crcl: 70,
  weight: 70,
  indication: "NVAF",
  concomitantMedications: ["metformin"],
  activeBleeding: "No",
  mechanicalHeartValve: "No",
  moderateSevereMitralStenosis: "No",
  triplePositiveAPS: "No",
  pregnant: "No",
  breastfeeding: "No",
  hepaticCoagulopathy: "No",
  severeHypersensitivity: "No",
  liverDisease: "Yes",
  cirrhosis: "Yes"
};

const run = (region, childPughClass) =>
  evaluateEdoxabanRules({ ...base, region, childPughClass });

const has = (result, code) =>
  result.flags.some(flag => flag.code === code);

for (const cls of ["B", "C"]) {
  const result = run("USA", cls);
  assert.ok(has(result, "US_CHILD_PUGH_BC_NOT_RECOMMENDED"), `USA ${cls}`);
  assert.equal(result.doseRecommendation, null);
}

const usA = run("USA", "A");
assert.ok(!has(usA, "US_CHILD_PUGH_BC_NOT_RECOMMENDED"));
assert.equal(usA.doseRecommendation, null);

const usMissing = run("USA", "");
assert.ok(has(usMissing, "US_CHILD_PUGH_ASSESSMENT_REQUIRED"));

for (const cls of ["A", "B", "C"]) {
  const result = run("EU", cls);
  assert.ok(has(result, "EU_CHILD_PUGH_REQUIRES_SEVERITY_REVIEW"), `EU ${cls}`);
  assert.equal(result.doseRecommendation, null);
}

const euMissing = run("EU", "");
assert.ok(has(euMissing, "EU_HEPATIC_ASSESSMENT_INCOMPLETE"));

const india = run("INDIA", "C");
assert.ok(has(india, "INDIA_PI_NOT_VERIFIED"));
assert.ok(!has(india, "US_CHILD_PUGH_BC_NOT_RECOMMENDED"));
assert.equal(india.doseRecommendation, null);

console.log("PASS: US Child-Pugh B/C not-recommended checks");
console.log("PASS: US Child-Pugh A and missing-class checks");
console.log("PASS: EU Child-Pugh A/B/C and incomplete-assessment review checks");
console.log("PASS: India remains manual review; US rule not transferred");
console.log("PASS: no patient-specific Edoxaban dose generated");
