
import assert from "node:assert/strict";

import {
  evaluateRivaroxabanRules
} from "./src/clinicalRules/rivaroxabanRules.js";

console.log("\n===== NOACare RIVAROXABAN RUNTIME TESTS =====\n");

// Common, explicitly documented adult test inputs.
// These are synthetic software test scenarios, not patient prescriptions.
const base = {
  age: 65,
  crcl: 75,
  childPugh: "A",
  activeBleeding: false,
  hepaticCoagulopathy: false,
  pregnant: false,
  breastfeeding: false,
  liverDisease: "No",
  cirrhosis: "No",
  concomitantMedications: []
};

let passed = 0;

function pass(message) {
  passed += 1;
  console.log(`TEST ${passed} PASSED: ${message}`);
}

// TEST 1: India, adult NVAF, no configured flags
const test1 = evaluateRivaroxabanRules({
  ...base,
  region: "INDIA",
  indication: "NVAF"
});

assert.equal(test1.region, "INDIA");
assert.equal(test1.indication, "NVAF");
assert.equal(test1.age, 65);
assert.equal(test1.adultAssessmentAllowed, true);
assert.equal(
  test1.status,
  "MANUAL_REVIEW_REQUIRED"
);
assert.ok(
  test1.flags.some((flag) => flag.code === "INDIA_RIVAROXABAN_BRAND_PI_FOUND_REGULATORY_CONFIRMATION_PENDING"),
  "India remains under review until the marketed product and current authorisation are confirmed"
);

pass("India NVAF screening");

// TEST 2: CrCl below 15 mL/min
const test2 = evaluateRivaroxabanRules({
  ...base,
  region: "INDIA",
  indication: "NVAF",
  crcl: 12
});

assert.equal(
  test2.status,
  "BLOCK_AND_CLINICIAN_REVIEW"
);

assert.ok(
  test2.flags.some(
    (flag) => flag.code === "CRCL_BELOW_15"
  ),
  "CrCl below 15 should trigger CRCL_BELOW_15"
);

pass("CrCl below 15 triggers a block");

// TEST 3: Strong combined P-gp/CYP3A inhibitor
const test3 = evaluateRivaroxabanRules({
  ...base,
  region: "INDIA",
  indication: "NVAF",
  concomitantMedications: ["Ketoconazole"]
});

assert.equal(
  test3.status,
  "BLOCK_AND_CLINICIAN_REVIEW"
);

assert.ok(
  test3.flags.some(
    (flag) => flag.code === "STRONG_PGP_CYP3A_INHIBITOR"
  ),
  "Ketoconazole should trigger the strong P-gp/CYP3A inhibitor flag"
);

pass("Ketoconazole interaction detected");

// TEST 4: LVT requires specialist/manual review
const test4 = evaluateRivaroxabanRules({
  ...base,
  region: "INDIA",
  indication: "LVT"
});

assert.equal(
  test4.status,
  "MANUAL_REVIEW_REQUIRED"
);

assert.ok(
  test4.flags.some(
    (flag) => flag.code === "LVT_NOT_IN_LABEL_SCOPE"
  ),
  "LVT should trigger the LVT_NOT_IN_LABEL_SCOPE flag"
);

pass("LVT requires manual review");

// TEST 5: USA CAD regional indication
const test5 = evaluateRivaroxabanRules({
  ...base,
  region: "USA",
  indication: "CAD",
  crcl: 80
});

assert.equal(test5.region, "USA");
assert.equal(test5.indication, "CAD");
assert.equal(test5.status, "MANUAL_REVIEW_REQUIRED");
assert.ok(test5.flags.some((flag) => flag.code === "VASCULAR_PLAN_UNVERIFIED"));
assert.equal(test5.doseGenerated, false);

pass("USA CAD remains held when the vascular plan or aspirin regimen is unverified");

// TEST 6: India CAD regional restriction
const test6 = evaluateRivaroxabanRules({
  ...base,
  region: "INDIA",
  indication: "CAD",
  crcl: 80
});

assert.equal(test6.region, "INDIA");

assert.ok(
  test6.flags.some(
    (flag) => flag.code === "INDICATION_NOT_LISTED_FOR_REGION"
  ),
  "India CAD should trigger the regional indication review flag"
);

assert.equal(
  test6.status,
  "MANUAL_REVIEW_REQUIRED"
);

pass("India CAD regional restriction");

// TEST 7: Unknown region
const test7 = evaluateRivaroxabanRules({
  ...base,
  region: "UNKNOWN",
  indication: "NVAF",
  crcl: 80
});

assert.equal(test7.region, null);

assert.ok(
  test7.flags.some(
    (flag) => flag.code === "REGION_REQUIRED"
  ),
  "Unknown region should trigger REGION_REQUIRED"
);

assert.equal(
  test7.status,
  "BLOCK_AND_CLINICIAN_REVIEW"
);

pass("Unknown region rejected");

// FINAL SUMMARY
console.log("\n==============================================");
console.log(`RIVAROXABAN TEST RESULTS: ${passed}/7 PASSED`);
console.log("==============================================");

console.log(
  "\nThese are software regression tests, not clinical validation."
);
console.log(
  "A missing rule flag does not establish that treatment is safe."
);
