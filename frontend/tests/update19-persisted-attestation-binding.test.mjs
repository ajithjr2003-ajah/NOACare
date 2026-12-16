import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeReviewInputBinding, reviewInputBindingIssue } from '../src/components/reviewInputBinding.mjs';

function fixture() {
  return {
    patient: {age: 72, sex: 'male', height: 170, weight: 66},
    clinicalInfo: {indication: 'NVAF', treatmentStatus:'Already on NOAC', activeMajorBleeding:'No'},
    laboratoryVitals: {serumCreatinine:1.04, crcl:60.713, activeBleeding:'No'},
    medicationDetails: {
      noacUnderAssessment:'Apixaban', isSwitching:'No', currentAnticoagulant:'Apixaban',
      medications:[], medicationReconciliationStatus:'EMPTY_CONFIRMED',
      apixabanProfile:'FDA_US_PI', confirmedIndiaProfile:null,
      severeHypersensitivity:'No', hepaticCoagulopathy:'No', triplePositiveAPS:'No',
      rivaroxabanRenalContinuationConfirmed:false,
      euPradaxaCapsuleStrength:'', euPradaxaClinicalReviewConfirmed:false,
      orthopaedicPradaxaCapsuleStrength:'', orthopaedicPradaxaPlanConfirmed:false,
      switchingSourceProfile:'FDA_US_PI', submittedPlanInputs:null,
      switchProductName:'', switchProductPresentation:'', switchProductIdentityVerified:false,
      switchSourceRevisionVerified:false, switchIndicationMappingVerified:false,
      adherence:'Good', missedDoses:'No', otherMedicationNotes:''
    }
  };
}
function assertHeld(change) {
  const d=fixture(); const previous=makeReviewInputBinding(d);
  change(d.medicationDetails);
  assert.match(reviewInputBindingIssue(previous,d), /changed/);
}

const changes = [
  ['product information profile', d=>d.apixabanProfile='EMA_EU_PI'],
  ['India product evidence attestation', d=>d.confirmedIndiaProfile={sourceProfile:'PFIZER_INDIA_PI'}],
  ['Pradaxa strength confirmation', d=>d.euPradaxaCapsuleStrength='110 mg'],
  ['Pradaxa individual clinical review', d=>d.euPradaxaClinicalReviewConfirmed=true],
  ['Pradaxa orthopedic capsule selection', d=>d.orthopaedicPradaxaCapsuleStrength='75 mg'],
  ['Pradaxa orthopedic plan verification', d=>d.orthopaedicPradaxaPlanConfirmed=true],
  ['Rivaroxaban renal surveillance confirmation', d=>d.rivaroxabanRenalContinuationConfirmed=true],
  ['Rivaroxaban severe renal verification', d=>d.usRivaroxabanVteSevereRenalConfirmed=true],
  ['switch target brand', d=>d.switchProductName='Eliquis'],
  ['switch tablet presentation', d=>d.switchProductPresentation='2.5 mg tablet'],
  ['switch label revision attestation', d=>d.switchSourceRevisionVerified=true],
  ['submitted switching overlap/bridge schedule', d=>d.submittedPlanInputs={startTime:'14:00'}],
  ['last scheduled source dose', d=>d.scheduledSourceTime='14:00'],
  ['source anticoagulant formulation', d=>d.switchingSourceProfile='EMA_EU_PI'],
  ['medication adherence', d=>d.adherence='Poor']
];
for (const [name,change] of changes) test(`Update19: editing ${name} invalidates both saved clinical reviews`,()=>assertHeld(change));

test('Update19: all reviewed medication attestations survive JSON roundtrip with identical binding',()=>{
 const d=fixture();
 d.medicationDetails.warfarinPlanInputs={dose:'1 mg', referenceTime:'2026-12-12T10:00:00+05:30'};
 d.medicationDetails.submittedPlanInputs={patientConfirmed:true, sourceDose:'5 mg'};
 d.medicationDetails.confirmedIndiaProfile={profile:'INDIA_PI', verification:true};
 const bind=makeReviewInputBinding(d);
 assert.ok(bind && bind.length < 65536);
 assert.equal(reviewInputBindingIssue(bind,JSON.parse(JSON.stringify(d))),null);
});

test('Update19: unrelated stored engine outputs never affect upstream input consistency',()=>{
 const d=fixture(), bind=makeReviewInputBinding(d);
 d.medicationDetails.doseCandidateReview={candidate:{dose:'5 mg'}};
 d.medicationDetails.interactionReview={alerts: [{severity:'HIGH'}]};
 d.medicationDetails.switchingReview={status:'MANUAL_REVIEW_REQUIRED'};
 assert.equal(reviewInputBindingIssue(bind,d),null);
});

test('Update19: the Step-4 review binds added product, safety and switching values, not just a test helper',()=>{
 const s=readFileSync(new URL('../src/components/MedicationDetails.jsx',import.meta.url),'utf8');
 const block=s.split('const reviewInputMedicationData = {')[1]?.split('\n  };')[0];
 assert.ok(block);
 for(const key of ['switchProductPresentation','submittedPlanInputs','confirmedIndiaProfile',
  'severeHypersensitivity','apixabanProfile','euPradaxaCapsuleStrength',
  'rivaroxabanRenalContinuationConfirmed','missedDoses']) assert.match(block,new RegExp(`\\b${key}\\b`),key);
 assert.match(s,/medicationDetails: reviewInputMedicationData/);
 assert.match(s,/inr: isWarfarin \? inr : ''/);
});
