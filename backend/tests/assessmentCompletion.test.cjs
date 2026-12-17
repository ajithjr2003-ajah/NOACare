const assert = require("node:assert/strict");
const { validateAssessmentForCompletion } = require("../validation/assessmentCompletion");

function validRecord() {
  return {
    patientId: "P-TEST-001", regulatoryRegion: "USA", age: "65", sex: "male",
    height: "170", weight: "70", creatinine: "1.0",
    clinicalInfo: { indication: "NVAF", treatmentStatus: "Newly diagnosed", activeMajorBleeding: "No" },
    laboratoryVitals: { serumCreatinine: "1.0", activeBleeding: "No" },
    medicationDetails: {
      noacUnderAssessment: "Apixaban",
      medicationReconciliationStatus: "EMPTY_CONFIRMED",
      medicationReviewCompleted: true,
      isSwitching: "No", medications: []
    }
  };
}
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("PASS", name); }
test("accepts structurally complete adult draft", () => {
  const r=validateAssessmentForCompletion(validRecord()); assert.equal(r.valid,true); assert.deepEqual(r.errors,[]);
});
test("rejects missing age", () => { const d=validRecord(); d.age=""; assert.equal(validateAssessmentForCompletion(d).valid,false); });
test("rejects paediatric age", () => { const d=validRecord(); d.age="17"; assert.equal(validateAssessmentForCompletion(d).valid,false); });
test("rejects missing indication", () => { const d=validRecord(); d.clinicalInfo.indication=""; assert.equal(validateAssessmentForCompletion(d).valid,false); });
test("rejects unknown bleeding status in both sources", () => { const d=validRecord(); d.clinicalInfo.activeMajorBleeding="Unknown"; d.laboratoryVitals.activeBleeding="Unknown"; assert.equal(validateAssessmentForCompletion(d).valid,false); });
test("rejects partial negative bleeding confirmation", () => { const d=validRecord(); d.laboratoryVitals.activeBleeding="Unknown"; assert.equal(validateAssessmentForCompletion(d).valid,false); });
test("accepts active bleeding as known-positive for workflow completion without implying dose approval", () => { const d=validRecord(); d.clinicalInfo.activeMajorBleeding="Yes"; d.laboratoryVitals.activeBleeding="Unknown"; assert.equal(validateAssessmentForCompletion(d).valid,true); });
test("rejects unconfirmed medication reconciliation", () => { const d=validRecord(); d.medicationDetails.medicationReconciliationStatus="NOT_PERFORMED"; assert.equal(validateAssessmentForCompletion(d).valid,false); });
test("rejects missing NOAC candidate", () => { const d=validRecord(); d.medicationDetails.noacUnderAssessment=""; assert.equal(validateAssessmentForCompletion(d).valid,false); });
test("rejects inconsistent switching candidate", () => {
  const d=validRecord(); Object.assign(d.medicationDetails,{isSwitching:"Yes",currentAnticoagulant:"Warfarin",newAnticoagulant:"Rivaroxaban",switchReason:"Clinical decision",noacUnderAssessment:"Apixaban"});
  assert.equal(validateAssessmentForCompletion(d).valid,false);
});
test("allows explicit empty medication reconciliation", () => { const d=validRecord(); d.medicationDetails.medicationReconciliationStatus="EMPTY_CONFIRMED"; d.medicationDetails.medications=[]; assert.equal(validateAssessmentForCompletion(d).valid,true); });

test("workflow completion supports the implemented regional clinical indication screens", () => {
  for (const [indication, region, drug] of [
    ["ORTHO_VTEP", "USA", "Dabigatran"],
    ["CAD", "EU", "Rivaroxaban"],
    ["PAD", "USA", "Rivaroxaban"],
    ["ACS", "EU", "Rivaroxaban"],
    ["ACUTELY_ILL_VTE_PROPHYLAXIS", "USA", "Rivaroxaban"],
  ]) {
    const draft = validRecord();
    draft.regulatoryRegion = region;
    draft.clinicalInfo.indication = indication;
    draft.medicationDetails.noacUnderAssessment = drug;
    assert.equal(validateAssessmentForCompletion(draft).valid, true, `${indication} ${region} ${drug}`);
  }
});

test("workflow completion rejects cross-region or cross-drug use of a scoped screen", () => {
  for (const [indication, region, drug] of [
    ["CAD", "India", "Rivaroxaban"],
    ["ACS", "USA", "Rivaroxaban"],
    ["ACS", "EU", "Apixaban"],
    ["ACUTELY_ILL_VTE_PROPHYLAXIS", undefined, "Rivaroxaban"],
    ["ORTHO_VTEP", "India", "Apixaban"],
    ["ORTHO_VTEP", "India", "Dabigatran"],
    ["__proto__", "USA", "Rivaroxaban"],
  ]) {
    const draft = validRecord();
    draft.regulatoryRegion = region;
    draft.clinicalInfo.indication = indication;
    draft.medicationDetails.noacUnderAssessment = drug;
    assert.equal(validateAssessmentForCompletion(draft).valid, false, `${indication} ${region} ${drug}`);
  }
});

test("rejects coercible non-measurements and non-string clinical answers", () => {
  for (const serumCreatinine of [true, false, ["1.2"], { value: 1 }, "0x1", "", Infinity]) {
    const draft = validRecord();
    draft.laboratoryVitals.serumCreatinine = serumCreatinine;
    assert.equal(validateAssessmentForCompletion(draft).valid, false);
  }
  for (const field of ["indication", "treatmentStatus", "activeMajorBleeding"]) {
    const draft = validRecord();
    draft.clinicalInfo[field] = [draft.clinicalInfo[field]];
    assert.equal(validateAssessmentForCompletion(draft).valid, false);
  }
  const draft = validRecord();
  draft.sex = ["male"];
  assert.equal(validateAssessmentForCompletion(draft).valid, false);
});

test("requires the reconciled array to agree with its confirmed state", () => {
  for (const [status, medications] of [
    ["EMPTY_CONFIRMED", undefined], ["EMPTY_CONFIRMED", [{ name: "synthetic medicine" }]],
    ["COMPLETE", []], ["COMPLETE", [null]], ["COMPLETE", [""]], ["COMPLETE", "test"]
  ]) {
    const draft = validRecord();
    Object.assign(draft.medicationDetails, { medicationReconciliationStatus: status, medications });
    assert.equal(validateAssessmentForCompletion(draft).valid, false);
  }
  const draft = validRecord();
  Object.assign(draft.medicationDetails, { medicationReconciliationStatus: "COMPLETE", medications: [{ name: "Unresolved medicine" }] });
  assert.equal(validateAssessmentForCompletion(draft).valid, true,
    "documenting a complete list does not resolve unidentified drug interactions");
});

test("holds invalid or inconsistent stored regions even on general assessment paths", () => {
  for (const [assessmentRegion, savedMedicationRegion] of [["EU", "India"], [["USA"], "USA"], ["Other", "USA"], ["EU", ["EU"]]]) {
    const draft = validRecord();
    draft.regulatoryRegion = assessmentRegion;
    draft.medicationDetails.regulatoryRegion = savedMedicationRegion;
    assert.equal(validateAssessmentForCompletion(draft).valid, false);
  }
  const draft = validRecord();
  draft.regulatoryRegion = "EU";
  draft.medicationDetails.regulatoryRegion = "EU";
  assert.equal(validateAssessmentForCompletion(draft).valid, true);
});

test("switching requires a distinct source, a recorded dose and a textual reason", () => {
  const draft = validRecord();
  draft.clinicalInfo.treatmentStatus = "Switching anticoagulant";
  Object.assign(draft.medicationDetails, {
    isSwitching: "Yes", currentAnticoagulant: "Warfarin", currentDose: "Recorded dose",
    newAnticoagulant: "Apixaban", switchReason: "Documented decision"
  });
  assert.equal(validateAssessmentForCompletion(draft).valid, true);
  for (const bad of [{ currentAnticoagulant: "Apixaban" }, { currentDose: "" }, { switchReason: {} }]) {
    const record = { ...draft, medicationDetails: { ...draft.medicationDetails, ...bad } };
    assert.equal(validateAssessmentForCompletion(record).valid, false);
  }
});

console.log(`\n${passed} completion-validation checks passed.`);
