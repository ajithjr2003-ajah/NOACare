const test = require('node:test');
const assert = require('node:assert/strict');
const { validateAssessmentForCompletion: validate } = require('../validation/assessmentCompletion');
const { makeReviewInputBinding } = require('../validation/reviewInputBinding.cjs');

const valid = () => ({
  age: 65, sex: 'female', height: 170, weight: 72,
  regulatoryRegion: 'USA',
  clinicalInfo: { indication: 'NVAF', treatmentStatus: 'Newly diagnosed', activeMajorBleeding: 'No' },
  laboratoryVitals: { serumCreatinine: '1.1', activeBleeding: 'No' },
  medicationDetails: { noacUnderAssessment: 'Apixaban', isSwitching: 'No',
    medicationReconciliationStatus: 'EMPTY_CONFIRMED', medications: [], medicationReviewCompleted: true }
});
const doseCandidate = () => ({ drug:'Apixaban', region:'USA', indication:'NVAF',dose:'5 mg',frequency:'Twice daily' });
const interaction = () => ({ checkedAnticoagulant:'Apixaban', regulatoryRegion:'USA',indication:'NVAF',screeningStatus:'COMPLETED',alerts:[] });
function withReview() {
  const draft=valid();
  draft.medicationDetails.doseCandidateReview = { status:'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',
    candidate:doseCandidate(), ddiScreeningStatus:'COMPLETED' };
  draft.medicationDetails.interactionReview = interaction();
  rebind(draft);
  return draft;
}
function rebind(draft) {
  const reviewInputBinding = makeReviewInputBinding({ patient: draft, clinicalInfo: draft.clinicalInfo,
    laboratoryVitals: draft.laboratoryVitals, medicationDetails: draft.medicationDetails });
  if (draft.medicationDetails.doseCandidateReview)
    draft.medicationDetails.doseCandidateReview.reviewInputBinding = reviewInputBinding;
  if (draft.medicationDetails.interactionReview)
    draft.medicationDetails.interactionReview.reviewInputBinding = reviewInputBinding;
}
function rejects(draft, phrase) {
  const result=validate(draft);
  assert.equal(result.valid, false, JSON.stringify(result));
  assert.ok(result.errors.some(e => e.includes(phrase)), JSON.stringify(result));
}
test('Update17: same drug, region, indication reviews allow a documented assessment to complete',()=>{
  assert.deepEqual(validate(withReview()), { valid:true,errors:[] });
});
test('Update17: absent dose candidate does not forbid manual-review records',()=>{
  const draft=valid(); draft.medicationDetails.doseCandidateReview={candidate:null,status:'MANUAL_REVIEW_REQUIRED'};
  assert.equal(validate(draft).valid,true);
});
test('Update17: changing NOAC without re-screening rejects stale candidate and DDI',()=>{
  const draft=withReview();draft.medicationDetails.noacUnderAssessment='Edoxaban';
  rejects(draft,'Saved dose candidate is out of date');
  rejects(draft,'Saved interaction screening is out of date');
});
test('Update17: changed indication rejects both saved result contexts',()=>{
  const draft=withReview();draft.clinicalInfo.indication='DVT';
  rejects(draft,'Saved dose candidate is out of date');
  rejects(draft,'Saved interaction screening is out of date');
});
test('Update17: changed prescribing region rejects both saved result contexts',()=>{
  const draft=withReview();draft.regulatoryRegion='EU';
  rejects(draft,'Saved dose candidate is out of date');
  rejects(draft,'Saved interaction screening is out of date');
});
test('Update17: exact India and EU saved region aliases remain valid',()=>{
  for (const region of ['EU','India']) {
    const draft=withReview();draft.regulatoryRegion=region;
    draft.medicationDetails.doseCandidateReview.candidate.region=region === 'India'?'INDIA':'EU';
    draft.medicationDetails.interactionReview.regulatoryRegion=region;
    if (region === 'India') {
      draft.clinicalInfo.majorBleedingLesion='No';
      draft.medicationDetails.confirmedIndiaProfile='PFIZER_INDIA_PI';
      Object.assign(draft.medicationDetails.doseCandidateReview,{requiresClinicianApproval:true,automatedPrescribing:false,actionable:false,flags:[]});
      Object.assign(draft.medicationDetails.doseCandidateReview.candidate,{notAnOrder:true,requiresClinicianApproval:true});
      draft.medicationDetails.interactionReview.screeningCompleted=true;
    }
    rebind(draft);
    assert.equal(validate(draft).valid,true,region);
  }
});
test('Update17: malformed region or NOAC stored in a candidate cannot be coerced',()=>{
  for (const value of [['USA'],{ toString: ()=>'USA' },0]) {
    const draft=withReview();draft.medicationDetails.doseCandidateReview.candidate.region=value;
    rejects(draft,'Saved dose candidate is out of date');
  }
  for (const value of [['Apixaban'],{ toString: ()=>'Apixaban' },null]) {
    const draft=withReview();draft.medicationDetails.doseCandidateReview.candidate.drug=value;
    rejects(draft,'Saved dose candidate is out of date');
  }
});
test('Update17: malformed DDI screening identity never passes with zero alerts',()=>{
  for (const field of ['checkedAnticoagulant','regulatoryRegion','indication']) {
    const draft=withReview();draft.medicationDetails.interactionReview[field]=['USA'];
    rejects(draft,'Saved interaction screening is out of date');
  }
});
test('Update17: recorded DVT or PE may match a collective VTE evidence category',()=>{
  for (const active of ['DVT','PE']) {
    const draft=withReview();draft.clinicalInfo.indication=active;
    draft.medicationDetails.doseCandidateReview.candidate.indication='DVT_PE';
    draft.medicationDetails.interactionReview.indication='VTE';
    rebind(draft);
    assert.equal(validate(draft).valid,true,active);
  }
});
test('Update17: recorded orthopedic clinical indication matches its engine alias',()=>{
  const draft=withReview();draft.clinicalInfo.indication='ORTHO_VTEP';
  draft.medicationDetails.doseCandidateReview.candidate.indication='ORTHOPAEDIC_VTE_PROPHYLAXIS';
  draft.medicationDetails.interactionReview.indication='ORTHO_VTEP';
  rebind(draft);
  assert.equal(validate(draft).valid,true);
});
test('Update17: bad DDI container causes completion hold without losing dose review',()=>{
  const draft=withReview();draft.medicationDetails.interactionReview=['completed'];
  rejects(draft,'Saved interaction screening is out of date');
});
test('Update17: unrelated clinical safety still blocks even if result metadata matches',()=>{
  const draft=withReview();draft.laboratoryVitals.activeBleeding='Unknown';
  rejects(draft,'Confirm active bleeding status');
});
test('Update17: no saved interaction result leaves existing completion semantics unchanged',()=>{
  const draft=withReview(); delete draft.medicationDetails.interactionReview;
  assert.equal(validate(draft).valid,true);
});
