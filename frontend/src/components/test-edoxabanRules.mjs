/**
 * NOACare Edoxaban clinical-rule regression tests.
 * DDI interaction tests are maintained separately in test-ddi-v2.2.1.mjs.
 * Software tests do not establish clinical validity.
 */
import assert from "node:assert/strict";
import {
  evaluateEdoxabanRules,
  EDOXABAN_RULE_VERSION
} from "../clinicalRules/edoxabanRules.js";

const base = {
  age: 65,
  region: "EU",
  indication: "NVAF",
  crcl: 70,
  weight: 75,
  childPughClass: "A",
  liverDisease: false,
  cirrhosis: false,
  concomitantMedications: ["metformin"],
  activeBleeding: false,
  hepaticCoagulopathy: false,
  mechanicalHeartValve: false,
  moderateSevereMitralStenosis: false,
  triplePositiveAPS: false,
  pregnant: false,
  breastfeeding: false,
  severeHypersensitivity: false
};

const codes = result => result.flags.map(flag => flag.code);

{
  const result = evaluateEdoxabanRules(base);
  assert.equal(result.doseRecommendation, null);
  assert.equal(result.ruleVersion, EDOXABAN_RULE_VERSION);
  assert.equal(result.drug, "edoxaban");
  assert.ok(codes(result).includes("EU_CHILD_PUGH_REQUIRES_SEVERITY_REVIEW"));
  assert.equal(result.status, "MANUAL_REVIEW_REQUIRED");
  console.log("PASS: reference-only output and conservative EU hepatic review");
}

{
  const result = evaluateEdoxabanRules({
    ...base,
    region: "USA",
    childPughClass: "B"
  });
  assert.ok(codes(result).includes("US_CHILD_PUGH_BC_NOT_RECOMMENDED"));
  assert.equal(result.status, "BLOCK_AND_CLINICIAN_REVIEW");
  assert.equal(result.doseRecommendation, null);
  console.log("PASS: US Child-Pugh B not-recommended pathway");
}

{
  const result = evaluateEdoxabanRules({
    ...base,
    region: "EU",
    childPughClass: "C"
  });
  assert.ok(codes(result).includes("EU_CHILD_PUGH_REQUIRES_SEVERITY_REVIEW"));
  assert.equal(result.status, "MANUAL_REVIEW_REQUIRED");
  assert.equal(result.doseRecommendation, null);
  console.log("PASS: EU Child-Pugh C requires severity review; no unsupported automatic classification");
}

{
  const result = evaluateEdoxabanRules({
    ...base,
    region: "INDIA"
  });
  assert.ok(codes(result).includes("INDIA_PI_NOT_VERIFIED"));
  assert.equal(result.sourceSet.verificationStatus, "NOT_VERIFIED");
  assert.equal(result.doseRecommendation, null);
  console.log("PASS: India remains unverified and does not inherit EU/US dosing rules");
}

{
  const result = evaluateEdoxabanRules({
    ...base,
    activeBleeding: undefined,
    hepaticCoagulopathy: undefined,
    mechanicalHeartValve: undefined,
    moderateSevereMitralStenosis: undefined,
    triplePositiveAPS: undefined,
    pregnant: undefined,
    breastfeeding: undefined,
    severeHypersensitivity: undefined
  });
  assert.ok(codes(result).includes("BLEEDING_STATUS_MISSING"));
  assert.ok(codes(result).includes("HEPATIC_COAGULOPATHY_STATUS_UNKNOWN"));
  assert.ok(codes(result).includes("MECHANICAL_HEART_VALVE_STATUS_UNKNOWN"));
  assert.ok(codes(result).includes("PREGNANCY_STATUS_UNKNOWN"));
  assert.ok(codes(result).includes("SEVERE_HYPERSENSITIVITY_STATUS_UNKNOWN"));
  assert.equal(result.status, "MANUAL_REVIEW_REQUIRED");
  console.log("PASS: unknown safety statuses remain visible and require review");
}

{
  const result = evaluateEdoxabanRules({
    ...base,
    indication: "LVT"
  });
  assert.ok(codes(result).includes("LVT_SPECIALIST_REVIEW"));
  assert.equal(result.doseRecommendation, null);
  console.log("PASS: LVT receives specialist review, not an extrapolated dose");
}

{
  const result = evaluateEdoxabanRules({
    ...base,
    concomitantMedications: [],
    medicationReconciliationStatus: "EMPTY_CONFIRMED"
  });
  assert.ok(!codes(result).includes("MEDICATION_LIST_EMPTY_CONFIRM"));
  console.log("PASS: explicitly EMPTY_CONFIRMED medication reconciliation is accepted");
}

console.log("\nNOACare Edoxaban clinical-rule regression tests passed: 7 groups.");
console.log("Reminder: passing software tests do not establish clinical validity.");
