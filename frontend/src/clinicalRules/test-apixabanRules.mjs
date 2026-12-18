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

// India input-integrity update: no change to valid adult label thresholds.
test('India NVAF rejects invalid or ambiguous serum creatinine before dose generation', () => {
  for (const value of [0, -1, '0', '-1', '0x1', '1e0', true, '', null, undefined, Infinity, NaN]) {
    const r = run({ serumCreatinineMgDl: value });
    assert.equal(r.dose, null, String(value));
    assert.equal(r.frequency, null, String(value));
    assert.equal(r.doseGenerated, false);
  }
});
test('India rejects fractional age and ambiguous weight or clearance', () => {
  for (const input of [{ age: 79.5 }, { age: '0x41' }, { weightKg: '7.5e1' }, { crcl: '0x50' }]) {
    assert.equal(run(input).dose, null, JSON.stringify(input));
    assert.equal(run({ ...input, indication: 'DVT', treatmentDay: 1 }).dose, null);
  }
});
test('India valid decimal inputs and dose-reduction boundary remain unchanged', () => {
  assert.equal(run({age:'79',weightKg:'60',serumCreatinineMgDl:'1.49'}).dose,'5 mg');
  assert.equal(run({age:'80',weightKg:'60',serumCreatinineMgDl:'1.49'}).dose,'2.5 mg');
  assert.equal(run({age:79,weightKg:60,serumCreatinineMgDl:1.5}).dose,'2.5 mg');
  assert.equal(run({indication:'DVT',treatmentDay:7}).dose,'10 mg');
  assert.equal(run({indication:'DVT',treatmentDay:8}).dose,'5 mg');
});


// Direct comparison to manufacturer-supplied LPDELI042025, sections 4.2, 4.3, 4.5.
test('India significant major bleeding lesion contraindication and unresolved explicit finding', () => {
  for (const value of [true, 'Yes', null, 'Unknown']) {
    const r = run({majorBleedingLesion:value});
    assert.equal(r.dose,null); assert.equal(r.frequency,null); assert.equal(r.doseGenerated,false);
    if (value === true || value === 'Yes') assert.equal(r.status,'CONTRAINDICATED');
  }
  assert.equal(run({majorBleedingLesion:false}).dose,'5 mg');
});
test('India systemic strong inhibitors hold before numerical instructions are generated', () => {
  for (const drug of ['ketoconazole','itraconazole','voriconazole','posaconazole','ritonavir']) {
    const r=run({medications:[drug],medicationReconciliationStatus:'COMPLETE'});
    assert.equal(r.dose,null); assert.equal(r.frequency,null); assert.equal(r.doseGenerated,false);
    assert.match(r.warnings.join(' '),/not recommended/); assert.deepEqual(r.instructions,[]);
  }
});
test('India strong inducer treatment versus prevention wording and conservative hold', () => {
  for (const indication of ['DVT','PE','NVAF','EXTENDED_VTE']) {
    for (const drug of ['rifampicin','phenytoin','carbamazepine','phenobarbital']) {
      const r=run({indication,treatmentDay:8,completedTreatmentMonths:6,hemodynamicallyUnstablePE:false,medications:[drug],medicationReconciliationStatus:'COMPLETE'});
      assert.equal(r.dose,null);assert.equal(r.frequency,null);assert.equal(r.doseGenerated,false);
      assert.match(r.warnings.join(' '), ['DVT','PE'].includes(indication)?/not recommended/:/require caution/);
    }
  }
});
test('India PE and extended phase boundaries match page 2–3 and carry PDF fingerprint', () => {
  for (const [patch,expected] of [[{indication:'PE',treatmentDay:7,hemodynamicallyUnstablePE:false},'10 mg'],[{indication:'PE',treatmentDay:8,hemodynamicallyUnstablePE:false},'5 mg'],[{indication:'EXTENDED_VTE',completedTreatmentMonths:5.99},null],[{indication:'EXTENDED_VTE',completedTreatmentMonths:6},'2.5 mg']]) {
    const r=run(patch);assert.equal(r.dose,expected);
    if(expected)assert.equal(r.doseSource.documentSha256,'a61d98694cf55c1f74e50f4dfc77b1352e922f04cf0fb9733aa1bfb173fda8c0');
  }
});
