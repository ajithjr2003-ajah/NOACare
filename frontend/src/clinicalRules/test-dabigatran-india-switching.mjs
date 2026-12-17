import assert from "node:assert/strict";
import { getDabigatranSwitchingAdvice } from "./dabigatranRules.js";

const india = getDabigatranSwitchingAdvice({ region: "INDIA" });
assert.equal(india.status, "MANUAL_PROTOCOL_REQUIRED");
assert.equal(india.actionable, false);
assert.equal(india.automaticStartTime, false);
assert.equal(india.automaticDose, false);
assert.equal(india.bridgingInstruction, false);
assert.equal(india.sourceAuthority, "HISTORICAL_PRODUCT_INFORMATION_REFERENCE_ONLY");
assert.equal(india.transitions.length, 4);
assert.ok(india.transitions.every(x => x.availability === "REFERENCE_ONLY"));
assert.ok(india.transitions.every(x => !Object.hasOwn(x, "timing")));
assert.match(india.message, /No timing or start instruction is generated/i);

for (const region of ["USA", "EU"]) {
  const result = getDabigatranSwitchingAdvice({ region });
  assert.equal(result.actionable, false);
  assert.equal(result.transitions.length, 0);
  assert.equal(result.automaticStartTime, false);
  assert.equal(result.automaticDose, false);
  assert.equal(result.bridgingInstruction, false);
}

const unspecified = getDabigatranSwitchingAdvice();
assert.equal(unspecified.actionable, false);
assert.equal(unspecified.transitions.length, 0);
console.log("PASS Phase 10B dabigatran switching safety: India references only; USA/EU not configured; no timing, dose or bridging instructions.");
