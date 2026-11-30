
import assert from "node:assert/strict";

import {
  evaluateRivaroxabanRules
} from "./src/clinicalRules/rivaroxabanRules.js";

console.log("\n===== NOACare RIVAROXABAN RUNTIME TESTS =====\n");

// TEST 1: India, NVAF, normal screening inputs
const test1 = evaluateRivaroxabanRules({
  region: "INDIA",
  indication: "NVAF",
  crcl: 75,
  childPugh: "A",
  activeBleeding: false,
  hepaticCoagulopathy: false,
  pregnant: false,
  breastfeeding: false,
  concomitantMedications: []
});

assert.equal(
  test1.status,
  "NO_CONFIGURED_FLAG_CLINICAL_REVIEW_STILL_REQUIRED"
);

console.log("TEST 1 PASSED: India NVAF screening");

// TEST 2: Severe renal impairment
const test2 = evaluateRivaroxabanRules({
  region: "INDIA",
  indication: "NVAF",
  crcl: 12,
  childPugh: "A",
  activeBleeding: false,
  concomitantMedications: []
});

assert.equal(
  test2.status,
  "BLOCK_AND_CLINICIAN_REVIEW"
);

assert.ok(
  test2.flags.some(flag => flag.code === "CRCL_BELOW_15")
);

console.log("TEST 2 PASSED: CrCl below 15 triggers a block");

// TEST 3: Strong dual inhibitor interaction
const test3 = evaluateRivaroxabanRules({
  region: "INDIA",
  indication: "NVAF",
  crcl: 75,
  childPugh: "A",
  activeBleeding: false,
  concomitantMedications: ["Ketoconazole"]
});

assert.ok(
  test3.flags.some(
    flag => flag.code === "STRONG_DUAL_INHIBITOR"
  )
);

assert.equal(
  test3.status,
  "BLOCK_AND_CLINICIAN_REVIEW"
);

console.log("TEST 3 PASSED: Strong interaction detected");

// TEST 4: LVT should require manual review
const test4 = evaluateRivaroxabanRules({
  region: "INDIA",
  indication: "LVT",
  crcl: 75,
  childPugh: "A",
  activeBleeding: false,
  concomitantMedications: []
});

assert.ok(
  test4.flags.some(
    flag => flag.code === "LVT_NOT_IN_LABEL_SCOPE"
  )
);

console.log("TEST 4 PASSED: LVT requires manual review");

// Print final test summary
console.log("\n===== ALL FOUR TESTS PASSED =====\n");

console.log("Test 1:", test1.status);
console.log("Test 2:", test2.status);
console.log("Test 3:", test3.status);
console.log("Test 4:", test4.status);

// TEST 5: USA supports CAD/PAD in configured indication list
const test5 = evaluateRivaroxabanRules({
  region: "USA",
  indication: "CAD",
  crcl: 80,
  childPugh: "A",
  activeBleeding: false,
  concomitantMedications: []
});

assert.equal(
  test5.region,
  "USA"
);

assert.equal(
  test5.status,
  "NO_CONFIGURED_FLAG_CLINICAL_REVIEW_STILL_REQUIRED"
);

console.log("TEST 5 PASSED: USA regional indication");

// TEST 6: India should not silently accept CAD
const test6 = evaluateRivaroxabanRules({
  region: "INDIA",
  indication: "CAD",
  crcl: 80,
  childPugh: "A",
  activeBleeding: false,
  concomitantMedications: []
});

assert.ok(
  test6.flags.some(
    flag => flag.code === "INDICATION_NOT_LISTED"
  )
);

console.log("TEST 6 PASSED: India regional restriction");

// TEST 7: Unknown region must require review
const test7 = evaluateRivaroxabanRules({
  region: "UNKNOWN",
  indication: "NVAF",
  crcl: 80,
  childPugh: "A",
  activeBleeding: false,
  concomitantMedications: []
});

assert.ok(
  test7.flags.some(
    flag => flag.code === "REGION_REQUIRED"
  )
);

console.log("TEST 7 PASSED: Unknown region rejected");

console.log("\n===== ALL SEVEN TESTS PASSED =====\n");
