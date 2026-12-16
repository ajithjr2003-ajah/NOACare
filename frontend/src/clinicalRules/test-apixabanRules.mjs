import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateApixaban,
  APIXABAN_RULE_VERSION,
  getNVAFReductionCriteria
} from "../clinicalRules/apixabanRules.js";

const base = {
  indication: "NVAF",
  age: 65,
  weightKg: 75,
  crcl: 80,
  serumCreatinineMgDl: 1.0,
  childPughClass: "A",
  medications: [],
  medicationReconciliationStatus: "EMPTY_CONFIRMED",
  unresolvedMedicationCount: 0,
  activePathologicalBleeding: "No",
  severeHypersensitivity: "No",
  hepaticCoagulopathyWithBleedingRisk: "No",
  mechanicalHeartValve: "No",
  triplePositiveAPS: "No",
  pregnancy: "No",
  breastfeeding: "No"
};
const run = (overrides = {}, profile = "PFIZER_INDIA_PI") =>
  evaluateApixaban({ ...base, ...overrides }, { labelProfile: profile, region: "INDIA" });

test("version is 1.4.0-review", () => {
  assert.equal(APIXABAN_RULE_VERSION, "1.4.0-review");
});

test("requires explicit product profile", () => {
  const r = evaluateApixaban(base, {});
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(" "), /explicit product-information profile/i);
});

test("empty list is not treated as complete", () => {
  const r = run({ medicationReconciliationStatus: "NOT_PERFORMED" });
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(" "), /not performed/i);
});

test("INCOMPLETE reconciliation blocks assessment", () => {
  const r = run({ medicationReconciliationStatus: "INCOMPLETE" });
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(" "), /incomplete/i);
});

test("empty array requires EMPTY_CONFIRMED, not COMPLETE", () => {
  const r = run({ medicationReconciliationStatus: "COMPLETE" });
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(" "), /empty medication list cannot be marked complete/i);
});

test("EMPTY_CONFIRMED with medicines is rejected", () => {
  const r = run({
    medications: ["metformin"],
    medicationReconciliationStatus: "EMPTY_CONFIRMED"
  });
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(" "), /conflicts with a populated medication list/i);
});

test("unresolved RxNorm count blocks dose assessment", () => {
  const r = run({
    medicationReconciliationStatus: "COMPLETE",
    medications: ["metformin"],
    unresolvedMedicationCount: 1
  });
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(" "), /unresolved/i);
});

test("valid COMPLETE reconciliation with recorded medicines proceeds", () => {
  const r = run({
    medicationReconciliationStatus: "COMPLETE",
    medications: ["metformin"]
  });
  assert.equal(r.dose, "5 mg");
});

test("unknown pregnancy status requires review", () => {
  const r = run({ pregnancy: "Unknown" });
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(" "), /pregnancy/i);
});

test("unknown breastfeeding status requires review", () => {
  const r = run({ breastfeeding: "Unknown" });
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(" "), /breastfeeding/i);
});

test("Dr Reddy profile is attribution-only and cannot generate a dose", () => {
  const r = run({}, "DR_REDDY_PI");
  assert.equal(r.sourceProfile, "DR_REDDY_PI");
  assert.match(r.source, /Dr\. Reddy/);
  assert.equal(r.dose, null);
  assert.equal(r.doseGenerated, false);
  assert.match(r.warnings.join(" "), /research-only/i);
});
test("APIGY profile is attribution-only and cannot generate a dose", () => {
  const r = run({}, "APIGY_PI");
  assert.equal(r.sourceProfile, "APIGY_PI");
  assert.match(r.source, /APIGY/);
  assert.equal(r.dose, null);
  assert.equal(r.doseGenerated, false);
  assert.match(r.warnings.join(" "), /research-only/i);
});
test("CrCl 15 to below 30 requires verification for Pfizer India Eliquis", () => {
  const r = run({ crcl: 20 });
  assert.equal(r.dose, null);
  assert.match(r.warnings.join(" "), /CrCl 15 to below 30/i);
});

test("CrCl below 15 requires review and no dose", () => {
  const r = run({ crcl: 10 });
  assert.equal(r.dose, null);
});

test("NVAF two-of-three reduction criteria are retained", () => {
  const x = getNVAFReductionCriteria({
    age: 82, weightKg: 58, serumCreatinineMgDl: 1.2
  });
  assert.equal(x.count, 2);
  assert.equal(x.meetsTwoCriteria, true);
});

test("every result retains mandatory prescriber review", () => {
  const r = run();
  assert.equal(r.requiresPrescriberReview, true);
});


test("Pfizer India PI is an explicit supported profile and retains NVAF two-of-three criteria", () => {
  const r = run({}, "PFIZER_INDIA_PI");
  assert.equal(r.dose, "5 mg");
  assert.equal(r.sourceProfile, "PFIZER_INDIA_PI");
  assert.match(r.source, /Pfizer Limited India/);
});

test("Pfizer India PI applies two-of-three reduction only to NVAF", () => {
  const r = run({ age: 82, weightKg: 58, serumCreatinineMgDl: 1.7 }, "PFIZER_INDIA_PI");
  assert.equal(r.dose, "2.5 mg");
  assert.equal(r.dose, "2.5 mg");
});

test("Pfizer India PI does not apply NVAF reduction criteria to acute VTE", () => {
  const r = run({ indication: "DVT", treatmentDay: 3, age: 82, weightKg: 58, serumCreatinineMgDl: 1.7 }, "PFIZER_INDIA_PI");
  assert.equal(r.dose, "10 mg");
  assert.equal(r.frequency, "Twice daily");
});

test("Pfizer India PI blocks strong dual inhibitors without inventing a dose adjustment", () => {
  const r = run({ medications: ["ketoconazole"], medicationReconciliationStatus: "COMPLETE" }, "PFIZER_INDIA_PI");
  assert.equal(r.dose, null);
  assert.equal(r.doseGenerated, false);
  assert.match(r.warnings.join(" "), /Pfizer India Eliquis PI/);
});
