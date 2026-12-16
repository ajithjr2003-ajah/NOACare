'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateIndiaCandidateRecomputation:validate}=require('../validation/indiaCandidateRecompute.cjs');
const {reviewInputBindingIssue,makeReviewInputBinding}=require('../validation/reviewInputBinding.cjs');
async function record(){
 const {buildIndiaSwitchManagement107:build}=await import('../../frontend/src/components/indiaSwitchManagement107.mjs');
 // Legacy held assessment without a clinical transition is not authorized. The
 // supplementary review must still be reproducible and never become a candidate.
 const d={regulatoryRegion:'India',age:68,sex:'male',weight:72,clinicalInfo:{indication:'LVT'},laboratoryVitals:{},medicationDetails:{isSwitching:'Yes',currentAnticoagulant:'Warfarin',newAnticoagulant:'Dabigatran',noacUnderAssessment:'Dabigatran',switch107Confirmed:false,switch107InrTime:'',doseCandidateReview:{candidate:null}}};
 const m=d.medicationDetails;m.switchingManagement107=build({region:d.regulatoryRegion,patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:m});return d;
}
test('Server rejects altered supplementary dispositions, source content, invented dose and omitted review',async()=>{const d=await record();assert.deepEqual(await validate(d),{valid:true,errors:[]});for(const edit of [m=>m.switchingManagement107.disposition='DOCUMENTARY_FIELDS_MATCH',m=>m.switchingManagement107.dose='150 mg',m=>m.switchingManagement107.actionable=true,m=>m.switchingManagement107.refs=[],m=>delete m.switchingManagement107,m=>delete m.switch107Confirmed,m=>delete m.switch107InrTime,m=>m.isSwitching='No']){const x=structuredClone(d);edit(x.medicationDetails);assert.equal((await validate(x)).valid,false);}});
test('Supplementary confirmation and INR time bound identically in frontend and backend',async()=>{const d=await record(),context={patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:d.medicationDetails};const front=await import('../../frontend/src/components/reviewInputBinding.mjs');const b=front.makeReviewInputBinding(context);assert.equal(makeReviewInputBinding(context),b);assert.equal(reviewInputBindingIssue(b,context),null);d.medicationDetails.switch107InrTime='12:30';assert.ok(reviewInputBindingIssue(b,context));});
