/**
 * NOACare clinicalRules smoke tests.
 * Run from frontend: node --experimental-default-type=module src/clinicalRules/smoke-test-clinicalRules.mjs
 */
import assert from "node:assert/strict";
import { APixabanRules, evaluateApixaban } from "./apixabanRules.js";
import { DABIGATRAN_RULE_VERSION, evaluateDabigatranRules } from "./dabigatranRules.js";
import { RIVAROXABAN_RULE_VERSION, evaluateRivaroxabanRules } from "./rivaroxabanRules.js";
import { EDOXABAN_RULE_VERSION, evaluateEdoxabanRules } from "./edoxabanRules.js";

assert.ok(APixabanRules);
assert.equal(typeof evaluateApixaban, "function");
assert.ok(DABIGATRAN_RULE_VERSION);
assert.equal(typeof evaluateDabigatranRules, "function");
assert.ok(RIVAROXABAN_RULE_VERSION);
assert.equal(typeof evaluateRivaroxabanRules, "function");
assert.ok(EDOXABAN_RULE_VERSION);
assert.equal(typeof evaluateEdoxabanRules, "function");

const edoxabanIndia = evaluateEdoxabanRules({
  region: "INDIA", indication: "NVAF", age: 65, crcl: 70, weight: 70,
  activeBleeding: false, concomitantMedications: []
});
assert.equal(edoxabanIndia.doseRecommendation, null);
assert.ok(edoxabanIndia.flags.some(f => f.code === "INDIA_PI_NOT_VERIFIED"));

const edoxabanUsHighCrCl = evaluateEdoxabanRules({
  region: "USA", indication: "NVAF", age: 65, crcl: 100, weight: 70,
  activeBleeding: false, concomitantMedications: []
});
assert.ok(edoxabanUsHighCrCl.flags.some(f => f.code === "US_NVAF_CRCL_ABOVE_95"));

const edoxabanMissingCrCl = evaluateEdoxabanRules({
  region: "EU", indication: "NVAF", age: 65, crcl: 0, weight: 70,
  activeBleeding: false, concomitantMedications: []
});
assert.ok(edoxabanMissingCrCl.flags.some(f => f.code === "CRCL_INVALID_OR_MISSING"));

const rivaNullMeds = evaluateRivaroxabanRules({
  region: "USA", indication: "NVAF", age: 65, crcl: 70,
  activeBleeding: false, concomitantMedications: null
});
assert.ok(rivaNullMeds.flags.some(f => f.code === "MEDICATION_LIST_MISSING"));

console.log("NOACare clinicalRules smoke tests passed. This is a code smoke test, not clinical validation.");
