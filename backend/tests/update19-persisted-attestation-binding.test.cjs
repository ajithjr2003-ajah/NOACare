const test = require('node:test');
const assert = require('node:assert/strict');
const {validateAssessmentForCompletion: validate} = require('../validation/assessmentCompletion');
const {makeReviewInputBinding} = require('../validation/reviewInputBinding.cjs');

function patient() {
 const p={age:72,sex:'male',height:170,weight:66,regulatoryRegion:'USA',
  clinicalInfo:{indication:'NVAF',treatmentStatus:'Already on NOAC',activeMajorBleeding:'No'},
  laboratoryVitals:{serumCreatinine:1.04,crcl:60.713,activeBleeding:'No'},
  medicationDetails:{
   noacUnderAssessment:'Apixaban',isSwitching:'No',currentAnticoagulant:'Apixaban',
   medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',medicationReviewCompleted:true,
   apixabanProfile:'FDA_US_PI',severeHypersensitivity:'No',hepaticCoagulopathy:'No',
   triplePositiveAPS:'No',switchProductPresentation:'',submittedPlanInputs:null,
   euPradaxaCapsuleStrength:'',rivaroxabanRenalContinuationConfirmed:false,
   adherence:'Good', missedDoses:'No',otherMedicationNotes:''
  }};
 p.medicationDetails.doseCandidateReview={candidate:{drug:'Apixaban',region:'USA',indication:'NVAF',dose:'5 mg',frequency:'Twice daily'}};
 p.medicationDetails.interactionReview={checkedAnticoagulant:'Apixaban',regulatoryRegion:'USA',indication:'NVAF',alerts:[]};
 rebind(p);return p;
}
function rebind(p){const b=makeReviewInputBinding({patient:p,clinicalInfo:p.clinicalInfo,laboratoryVitals:p.laboratoryVitals,medicationDetails:p.medicationDetails});
 p.medicationDetails.doseCandidateReview.reviewInputBinding=b;
 p.medicationDetails.interactionReview.reviewInputBinding=b;
}
function rejects(p) {const out=validate(p);assert.equal(out.valid,false,JSON.stringify(out));
 assert.ok(out.errors.some(e=>e.includes('Saved dose candidate does not match')));
 assert.ok(out.errors.some(e=>e.includes('Saved interaction screening does not match')));
}
const changes=[
 ['a changed regional apixaban PI',d=>d.apixabanProfile='EMA_EU_PI'],
 ['a different selected product',d=>d.confirmedIndiaProfile={profile:'INDIA_PI'}],
 ['a different Pradaxa capsule',d=>d.euPradaxaCapsuleStrength='110 mg'],
 ['a Pradaxa prescriber approval',d=>d.euPradaxaClinicalReviewConfirmed=true],
 ['a different renal attestation',d=>d.rivaroxabanRenalContinuationConfirmed=true],
 ['a different switch brand',d=>d.switchProductName='Other'],
 ['a different switch presentation',d=>d.switchProductPresentation='2.5 mg'],
 ['an additional switching plan',d=>d.submittedPlanInputs={startTime:'12:00'}],
 ['a different source schedule',d=>d.scheduledSourceTime='15:00'],
 ['updated hepatic hypersensitivity information',d=>d.severeHypersensitivity='Yes'],
 ['updated adherence',d=>d.adherence='Poor']
];
for(const [name,change] of changes) test(`Update19: backend refuses saved dose and DDI after ${name}`,()=>{
 const p=patient();change(p.medicationDetails);rejects(p);
});
test('Update19: unchanged explicit product evidence remains a documentation-only review',()=>{
 const p=patient();assert.deepEqual(validate(p),{valid:true,errors:[]});
});
test('Update19: re-screening new product evidence restores documentation eligibility',()=>{
 const p=patient();p.medicationDetails.apixabanProfile='EMA_EU_PI'; rejects(p);
 rebind(p);assert.equal(validate(p).valid,true);
});
