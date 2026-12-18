const test = require('node:test');
const assert = require('node:assert/strict');
const { validateAssessmentForCompletion: validate } = require('../validation/assessmentCompletion');
const { makeReviewInputBinding, reviewInputBindingIssue } = require('../validation/reviewInputBinding.cjs');
const full = () => ({
 age: 68, sex:'female', height:161,weight:63,regulatoryRegion:'USA',
 clinicalInfo: { indication:'DVT',treatmentStatus:'Newly diagnosed',treatmentPhase:'TREATMENT',apixabanTreatmentDay:7,activeMajorBleeding:'No' },
 laboratoryVitals: { serumCreatinine:'1.02',crcl:52.5001,activeBleeding:'No',renalFunctionStability:'STABLE' },
 medicationDetails: {noacUnderAssessment:'Apixaban',isSwitching:'No',currentAnticoagulant:'None',
   medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[],medicationReviewCompleted:true}
});
function withReview() {
 const draft=full();
 draft.medicationDetails.doseCandidateReview = { status:'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',
 candidate:{drug:'Apixaban',region:'USA',indication:'DVT',dose:'10 mg',frequency:'Twice daily'} };
 draft.medicationDetails.interactionReview = {checkedAnticoagulant:'Apixaban',regulatoryRegion:'USA',indication:'DVT',alerts:[]};
 rebind(draft);
 return draft;
}
function rebind(draft) {
 const b=makeReviewInputBinding({patient:draft,clinicalInfo:draft.clinicalInfo,
    laboratoryVitals:draft.laboratoryVitals,medicationDetails:draft.medicationDetails});
 draft.medicationDetails.doseCandidateReview.reviewInputBinding=b;
 draft.medicationDetails.interactionReview.reviewInputBinding=b;
}
function rejects(draft,field) {
 const v=validate(draft);
 assert.equal(v.valid,false,JSON.stringify(v));
 assert.ok(v.errors.some(e=>e.includes(field)),JSON.stringify(v));
}
test('Update18: consistent current review can complete as non-order documentation',()=>{
 assert.deepEqual(validate(withReview()),{ valid:true,errors:[] });
});
test('Update18: absent binding cannot release saved candidate',()=>{
 const d=withReview();delete d.medicationDetails.doseCandidateReview.reviewInputBinding;
 rejects(d,'Saved dose candidate does not match');
});
test('Update18: absent binding cannot validate an empty DDI screen',()=>{
 const d=withReview();delete d.medicationDetails.interactionReview.reviewInputBinding;
 rejects(d,'Saved interaction screening does not match');
});
test('Update18: renal measurement change holds both candidate and DDI',()=>{
 const d=withReview();d.laboratoryVitals.serumCreatinine='1.5';
 rejects(d,'Saved dose candidate does not match');
 rejects(d,'Saved interaction screening does not match');
});
test('Update18: near-identical CrCl display is not enough for reuse',()=>{
 const d=withReview();d.laboratoryVitals.crcl=52.5002;
 rejects(d,'Saved dose candidate does not match');
});
test('Update18: treatment phase and dose day changes hold old result',()=>{
 for (const change of [{treatmentPhase:'EXTENDED'},{apixabanTreatmentDay:8}]){
  const d=withReview();Object.assign(d.clinicalInfo,change);
  rejects(d,'Saved dose candidate does not match');
  rejects(d,'Saved interaction screening does not match');
 }
});
test('Update18: change in recorded medications holds DDI and dose result',()=>{
 const d=withReview();d.medicationDetails.medications=[{name:'warfarin'}];
 d.medicationDetails.medicationReconciliationStatus='COMPLETE';
 rejects(d,'Saved interaction screening does not match');
});
test('Update18: weight change holds result even if indication is unchanged',()=>{
 const d=withReview();d.weight=55;
 rejects(d,'Saved dose candidate does not match');
});
test('Update18: deliberately manual record without dose or interaction still completes',()=>{
 const d=full();d.medicationDetails.doseCandidateReview={status:'MANUAL_REVIEW_REQUIRED',candidate:null};
 assert.equal(validate(d).valid,true);
});
test('Update18: re-screening same updated data restores documentation eligibility',()=>{
 const d=withReview();d.laboratoryVitals.crcl=36.5;
 rejects(d,'Saved dose candidate does not match');
 rebind(d);
 assert.equal(validate(d).valid,true,JSON.stringify(validate(d)));
});
test('Update18: frontend and backend binding algorithms are byte-identical',()=>{
 const fs=require('node:fs');
 const root=require('node:path').resolve(__dirname,'../../frontend/src/components/reviewInputBinding.mjs');
 const frontend=fs.readFileSync(root,'utf8').replace('\nexport { makeReviewInputBinding, reviewInputBindingIssue };\n','');
 const backend=fs.readFileSync(require.resolve('../validation/reviewInputBinding.cjs'),'utf8')
   .replace('\nmodule.exports = { makeReviewInputBinding, reviewInputBindingIssue };\n','');
 assert.equal(frontend,backend);
});
