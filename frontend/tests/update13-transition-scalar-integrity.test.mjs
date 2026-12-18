import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewSubmittedNoacPlan, isActiveVtePlan } from '../src/components/warfarinToNoacPlanReview.js';
import { integrateSwitchingReview, gateSwitchingDoseCandidate } from '../src/components/integratedSwitchingReview.js';

const valid = {
  switching: { status:'REVIEW_REQUIRED', severity:'REVIEW', ruleCode:'US_WARFARIN_TO_APIXABAN_INR_MET',
    message:'INR criterion only', inrChronologyVerified:true, followUpChronologyVerified:true },
  submittedPlan: { confirmed:true, currentDose:'3 mg', currentFrequency:'Once daily',
    targetBrand:'Eliquis', targetPresentation:'5 mg tablet', targetDose:'5 mg', targetFrequency:'Twice daily' },
  target:'Apixaban', assessedDrug:'apixaban', region:'USA', currentAnticoagulant:'Warfarin', indication:'NVAF',
  sourceProfile:{ status:'EVIDENCE_PROFILE_MATCHED_INR_CRITERION_ONLY', evidenceReady:true, region:'USA',
    newAnticoagulant:'Apixaban', currentAnticoagulant:'Warfarin', indication:'NVAF',
    actionable:false, clinicianReviewRequired:true },
  ddi:{ screeningStatus:'COMPLETED', screeningCompleted:true, alerts:[] },
  dose:{ status:'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL', ddiScreeningStatus:'COMPLETED',
    requiresClinicianApproval:true, automatedPrescribing:false, actionable:false, flags:[],
    candidate:{ drug:'apixaban', region:'USA', indication:'NVAF', dose:'5 mg', frequency:'Twice daily',
      notAnOrder:true, requiresClinicianApproval:true } }
};
const run = (changes={}) => integrateSwitchingReview({ ...valid, ...changes });
const changePlan = (field, value) => run({submittedPlan: { ...valid.submittedPlan, [field]:value }});
const held = review => { assert.equal(review.status,'MANUAL_REVIEW_REQUIRED'); assert.equal(review.assessmentCompleteness,'PARTIAL_OR_HELD'); assert.equal(review.actionable,false); };

test('Update13: ordinary verified US warfarin-to-Eliquis submitted plan remains complete but nonactionable', () => {
  const result=run(); assert.equal(result.assessmentCompleteness,'COMPLETE_SUBMITTED_PLAN_REVIEW',result.message);
  assert.equal(result.actionable,false); assert.equal(result.requiresClinicianApproval,true);
});
test('Update13: malformed source dose cannot satisfy the recorded warfarin regimen', () => {
  for (const value of [['3 mg'], {toString:()=> '3 mg'}, 3, true]) held(changePlan('currentDose',value));
});
test('Update13: malformed source frequency cannot satisfy the submitted regimen', () => {
  for (const value of [['Once daily'], {toString:()=> 'Once daily'}, true]) held(changePlan('currentFrequency',value));
});
test('Update13: malformed target brand cannot verify the regional product', () => {
  for (const value of [['Eliquis'], {toString:()=> 'Eliquis'}, true]) held(changePlan('targetBrand',value));
});
test('Update13: malformed target presentation cannot verify tablet strength', () => {
  for (const value of [['5 mg tablet'], {toString:()=> '5 mg tablet'}, 5]) held(changePlan('targetPresentation',value));
});
test('Update13: malformed target dose and frequency cannot match a candidate', () => {
  for (const value of [['5 mg'], {toString:()=> '5 mg'}, 5]) held(changePlan('targetDose',value));
  for (const value of [['Twice daily'], {toString:()=> 'Twice daily'}, true]) held(changePlan('targetFrequency',value));
});
test('Update13: unit-count coercions cannot verify an otherwise eligible presentation', () => {
  for (const value of [[1], true, '0x1', '1e0', ' 1', {}, '0', -1, 1.5]) held(changePlan('targetUnitsPerDose',value));
  for (const value of [1,'1']) assert.equal(changePlan('targetUnitsPerDose',value).assessmentCompleteness,'COMPLETE_SUBMITTED_PLAN_REVIEW');
});
test('Update13: only text indications can select the active VTE plan branch', () => {
  assert.equal(isActiveVtePlan('DVT'),true); assert.equal(isActiveVtePlan('PE'),true);
  for (const value of [['DVT'],['PE'],{toString:()=> 'DVT'},undefined]) assert.equal(isActiveVtePlan(value),false);
});
test('Update13: missing or malformed switching status never bypasses a target-dose hold', () => {
  for (const value of [undefined,null,'',['No'],'no','Unknown',{},true]) {
    const result=gateSwitchingDoseCandidate(valid.dose, null, value);
    assert.equal(result.candidate,null,`unexpected candidate for ${String(value)}`);
    assert.equal(result.status,'MANUAL_REVIEW_REQUIRED');
  }
  assert.equal(gateSwitchingDoseCandidate(valid.dose,null,'No'),valid.dose);
  assert.equal(gateSwitchingDoseCandidate(valid.dose,run(),'Yes'),valid.dose);
});
test('Update13: verified source ingredient cannot be supplied as an array', () => {
  const switching={ followUpChronologyVerified:true, sourceIntervalMinutes:1440 };
  const candidate={dose:'5 mg',frequency:'Twice daily',treatmentPhase:'initial'};
  const submitted={...valid.submittedPlan,currentBrand:'Pradaxa'};
  const base={plan:submitted,candidate,region:'USA',current:'Dabigatran',target:'Apixaban',indication:'NVAF',switching};
  assert.equal(reviewSubmittedNoacPlan(base).some(x=>x.includes('brand')),false);
  assert.equal(reviewSubmittedNoacPlan({...base,plan:{...submitted,currentBrand:['Pradaxa']}}).some(x=>x.includes('brand')),true);
});
