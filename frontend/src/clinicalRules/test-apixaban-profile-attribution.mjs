import test from "node:test";
import assert from "node:assert/strict";
import { evaluateApixaban } from "./apixabanRules.js";

const base = {
  indication: "NVAF", age: 65, weightKg: 75, crcl: 80, serumCreatinineMgDl: 1,
  childPughClass: "A", medications: [], medicationReconciliationStatus: "EMPTY_CONFIRMED",
  unresolvedMedicationCount: 0, activePathologicalBleeding: "No",
  severeHypersensitivity: "No", hepaticCoagulopathyWithBleedingRisk: "No",
  mechanicalHeartValve: "No", triplePositiveAPS: "No", pregnancy: "No", breastfeeding: "No"
};

for (const profile of ["DR_REDDY_PI", "APIGY_PI"]) {
  test(`${profile} is attributable but research-only`, () => {
    const r = evaluateApixaban(base, { labelProfile: profile, region: "INDIA" });
    assert.equal(r.sourceProfile, profile);
    assert.ok(r.source);
    assert.equal(r.dose, null);
    assert.equal(r.doseGenerated, false);
    assert.match(r.warnings.join(" "), /research-only/i);
    assert.equal(r.requiresPrescriberReview, true);
  });
}