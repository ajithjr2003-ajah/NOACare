'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateIndiaCandidateRecomputation:validate}=require('../validation/indiaCandidateRecompute.cjs');
const {recomputeIndiaSwitchingReview,indiaWallClock}=require('../validation/indiaSwitchRecompute.cjs');
const {indiaDocumentaryProduct}=require('../validation/indiaProductSelection.cjs');
const wall=minutes=>indiaWallClock(new Date(Date.now()+minutes*60000));
async function record(mode,drug,brand,presentation){
 const {analyzeNoacInteractions}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 const {evaluateNoacDoseCandidate}=await import('../../frontend/src/components/noacDoseCandidateEngine.js');
 const {calculateCockcroftGault}=await import('../../frontend/src/components/cockcroftGault.mjs');
 const last=wall(-360),start=wall(360),follow=wall(1800),sample=wall(-60);
 const crcl=calculateCockcroftGault({ageYears:68,weightKg:72,sex:'male',creatinineMgDl:1});
 const c={indication:'NVAF',treatmentStatus:'Switching anticoagulant',activeMajorBleeding:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No'};
 const l={serumCreatinine:1,crcl,activeBleeding:'No',liverDisease:'No',cirrhosis:'No'};
 const m={indiaPackMode:mode,noacUnderAssessment:drug,confirmedIndiaProfile:null,currentAnticoagulant:'Warfarin',newAnticoagulant:drug,isSwitching:'Yes',currentDose:'3 mg',currentFrequency:'Once daily',switchProductName:brand,switchProductPresentation:presentation,switchProductIdentityVerified:true,switchSourceRevisionVerified:true,switchIndicationMappingVerified:true,lastDoseDate:last.slice(0,10),lastDoseTime:last.slice(11,16),switchDate:start.slice(0,10),switchTime:start.slice(11,16),inr:'1.5',inrDate:sample.slice(0,10),submittedPlanInputs:{inrTime:sample.slice(11,16),followUpDate:follow.slice(0,10),followUpTime:follow.slice(11,16)},medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',doseCandidateReview:{candidate:null}};
 const d={age:68,weight:72,sex:'male',regulatoryRegion:'India',clinicalInfo:c,laboratoryVitals:l,medicationDetails:m};
 const ddi=analyzeNoacInteractions({anticoagulant:drug,medications:[],medicationReconciliationStatus:m.medicationReconciliationStatus,crcl,regulatoryRegion:'India',indication:'NVAF',indiaProduct:indiaDocumentaryProduct(mode,drug),anticoagulantDose:'',anticoagulantFrequency:''});
 m.interactionReview=ddi;
 const dose=evaluateNoacDoseCandidate({drug,currentAnticoagulant:m.currentAnticoagulant,patient:{age:68,weight:72,sex:'male'},clinicalInfo:c,laboratoryVitals:l,medications:[],medicationReconciliationStatus:m.medicationReconciliationStatus,region:'India',additionalSafety:{indiaProduct:null}});
 const r=await recomputeIndiaSwitchingReview(d,dose,ddi);assert.equal(r.candidate,null);assert.equal(r.review.assessmentCompleteness,'PARTIAL_OR_HELD');
 m.switchingReview=r.review;m.switchingSourceProfile=r.profile;return JSON.parse(JSON.stringify(d));
}
for(const [mode,drug,brand,presentation] of [['sanoxaban','Apixaban','Eliquis','5 mg film-coated tablet'],['bayer','Rivaroxaban','Rivaxa','20 mg tablet'],['afogatran','Dabigatran','Afogatran','150 mg capsule'],['supexa','Edoxaban','Supexa OD','60 mg tablet']])test(`Held ${drug} switch server verification: valid record and tampering`,async()=>{
 const d=await record(mode,drug,brand,presentation);assert.deepEqual(await validate(d),{valid:true,errors:[]});
 for(const edit of [m=>m.switchingReview.ruleCode='FORGED_MET',m=>m.switchingReview.message='forged',m=>m.switchingSourceProfile.evidenceReady=!m.switchingSourceProfile.evidenceReady,m=>m.switchingReview.assessmentChecks.issues=['forged'],m=>delete m.interactionReview,m=>delete m.switchingSourceProfile]){const changed=structuredClone(d);edit(changed.medicationDetails);assert.equal((await validate(changed)).valid,false);}
});
test('Historical manual switching note without stored result stays nonactionable',async()=>{const d=await record('generic','Dabigatran','Afogatran','150 mg capsule');delete d.medicationDetails.switchingReview;delete d.medicationDetails.switchingSourceProfile;delete d.medicationDetails.interactionReview;assert.equal((await validate(d)).valid,true);});

test('U103 versioned held switching disposition reproduces safety reason and flags for each ingredient',async()=>{
 const {evaluateNoacDoseCandidate}=await import('../../frontend/src/components/noacDoseCandidateEngine.js');
 const {gateSwitchingDoseCandidate}=await import('../../frontend/src/components/integratedSwitchingReview.js');
 for(const [mode,drug,brand,presentation] of [['sanoxaban','Apixaban','Eliquis','5 mg film-coated tablet'],['bayer','Rivaroxaban','Rivaxa','20 mg tablet'],['afogatran','Dabigatran','Afogatran','150 mg capsule'],['supexa','Edoxaban','Supexa OD','60 mg tablet']]){
  const d=await record(mode,drug,brand,presentation),m=d.medicationDetails;
  const {ruleReview,...dose}=evaluateNoacDoseCandidate({drug,currentAnticoagulant:m.currentAnticoagulant,patient:{age:d.age,weight:d.weight,sex:d.sex},clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medications:[],medicationReconciliationStatus:m.medicationReconciliationStatus,region:'India',additionalSafety:{indiaProduct:null}});
  m.doseCandidateReview={...gateSwitchingDoseCandidate(dose,m.switchingReview,'Yes'),assessmentProjectionVersion:'INDIA-103'};
  assert.deepEqual(await validate(d),{valid:true,errors:[]},drug);
  m.doseCandidateReview.flags=[];assert.equal((await validate(d)).valid,false,drug);
 }
});

test('U108 all four held switching assessments require and reproduce both management reviews',async()=>{
 const {evaluateNoacDoseCandidate}=await import('../../frontend/src/components/noacDoseCandidateEngine.js');
 const {gateSwitchingDoseCandidate}=await import('../../frontend/src/components/integratedSwitchingReview.js');
 const {buildIndiaSwitchManagement107}=await import('../../frontend/src/components/indiaSwitchManagement107.mjs');
 const {makeReviewInputBinding}=require('../validation/reviewInputBinding.cjs');
 for(const [mode,drug,brand,presentation] of [['sanoxaban','Apixaban','Eliquis','5 mg film-coated tablet'],['bayer','Rivaroxaban','Rivaxa','20 mg tablet'],['afogatran','Dabigatran','Afogatran','150 mg capsule'],['supexa','Edoxaban','Supexa OD','60 mg tablet']]){
  const d=await record(mode,drug,brand,presentation),m=d.medicationDetails;
  const {ruleReview,...dose}=evaluateNoacDoseCandidate({drug,currentAnticoagulant:m.currentAnticoagulant,patient:{age:d.age,weight:d.weight,sex:d.sex},clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medications:[],medicationReconciliationStatus:m.medicationReconciliationStatus,region:'India',additionalSafety:{indiaProduct:null}});
  Object.assign(m,{indiaIntegrationVersion:'INDIA-108',switch107InrTime:m.submittedPlanInputs.inrTime,switch107Confirmed:false});
  m.switchingManagement107=buildIndiaSwitchManagement107({region:'India',patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:m,switchingReview:m.switchingReview});
  const binding=makeReviewInputBinding({patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:m});
  m.doseCandidateReview={...gateSwitchingDoseCandidate(dose,m.switchingReview,'Yes'),assessmentProjectionVersion:'INDIA-108',reviewInputBinding:binding};m.interactionReview.reviewInputBinding=binding;
  assert.deepEqual(await validate(d),{valid:true,errors:[]},drug);
  for(const change of [x=>delete x.switchingManagement107,x=>delete x.interactionReview.managementReview,x=>x.switchingManagement107.disposition='FORGED',x=>x.switchingManagement107.actionable=true,x=>x.isSwitching='No']){const c=structuredClone(d);change(c.medicationDetails);assert.equal((await validate(c)).valid,false,drug);}
 }
});
