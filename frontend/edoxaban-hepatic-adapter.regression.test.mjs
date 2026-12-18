import assert from "node:assert/strict";
import { evaluateNoacClinicalRules } from "./src/components/noacClinicalRuleAdapter.js";

const base = {
  drug: "edoxaban",
  patient: {
    age: 65,
    weight: 70,
    sex: "Male"
  },
  clinicalInfo: {
    indication: "NVAF",
    activeMajorBleeding: "No",
    mechanicalValve: "No",
    rheumaticMitralStenosis: "No",
    pregnancy: "No"
  },
  laboratoryVitals: {
    crcl: 70,
    activeBleeding: "No",
    liverDisease: "Yes",
    cirrhosis: "Yes"
  },
  medications: ["metformin"],
  medicationReconciliationStatus: "COMPLETE",
  additionalSafety: {
    triplePositiveAPS: "No",
    hepaticCoagulopathy: "No",
    severeHypersensitivity: "No",
    breastfeeding: "No"
  }
};

const run = (region, childPughClass) =>
  evaluateNoacClinicalRules({
    ...base,
    region,
    laboratoryVitals: {
      ...base.laboratoryVitals,
      childPugh: childPughClass
        ? { complete: true, category: childPughClass }
        : null
    }
  });

const has = (result, code) =>
  result.flags.some(flag => flag.code === code);

const usB = run("USA", "B");
assert.ok(has(usB, "US_CHILD_PUGH_BC_NOT_RECOMMENDED"));
assert.equal(usB.dose, null);
assert.equal(usB.doseGenerated, false);
console.log("PASS: adapter carries US Child-Pugh B block into final result");

const usC = run("USA", "C");
assert.ok(has(usC, "US_CHILD_PUGH_BC_NOT_RECOMMENDED"));
assert.equal(usC.dose, null);
console.log("PASS: adapter carries US Child-Pugh C block into final result");

const usA = run("USA", "A");
assert.ok(!has(usA, "US_CHILD_PUGH_BC_NOT_RECOMMENDED"));
console.log("PASS: US Child-Pugh A is not incorrectly blocked by B/C rule");

const usMissing = run("USA", "");
assert.ok(has(usMissing, "US_CHILD_PUGH_ASSESSMENT_REQUIRED"));
assert.equal(usMissing.dose, null);
console.log("PASS: missing US Child-Pugh assessment triggers review");

for (const cls of ["A", "B", "C"]) {
  const result = run("EU", cls);
  assert.ok(has(result, "EU_CHILD_PUGH_REQUIRES_SEVERITY_REVIEW"));
  assert.equal(result.dose, null);
}
console.log("PASS: EU Child-Pugh A/B/C review flags survive adapter normalization");

const euMissing = run("EU", "");
assert.ok(has(euMissing, "EU_HEPATIC_ASSESSMENT_INCOMPLETE"));
console.log("PASS: incomplete EU hepatic assessment triggers review");

const india = run("INDIA", "C");
assert.ok(has(india, "INDIA_PI_NOT_VERIFIED"));
assert.ok(!has(india, "US_CHILD_PUGH_BC_NOT_RECOMMENDED"));
assert.equal(india.dose, null);
console.log("PASS: India remains manual review without US rule transfer");

console.log("PASS: all Edoxaban adapter hepatic regression assertions");
