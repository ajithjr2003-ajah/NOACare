import test from 'node:test';
import assert from 'node:assert/strict';
import {indiaDocumentaryProduct} from './indiaProductSelection.mjs';
import {indiaIntegratedReview108 as review} from './indiaIntegratedReview108.mjs';
import {makeReviewInputBinding} from './reviewInputBinding.mjs';
import {analyzeNoacInteractions} from './medicationInteractionChecker.js';
import {evaluateNoacDoseCandidate} from './noacDoseCandidateEngine.js';
import {calculateCockcroftGault} from './cockcroftGault.mjs';
import {buildIndiaSwitchManagement107} from './indiaSwitchManagement107.mjs';
import {recomputeIndiaSwitchingReview} from './indiaSwitchRecompute117.mjs';
import {gateSwitchingDoseCandidate} from './integratedSwitchingReview.js';
const profileFor={Apixaban:'PFIZER_INDIA_PI',Rivaroxaban:'RIVAXA',Dabigatran:'INDIA_PRADAXA_PI',Edoxaban:'SUPEXA_OD_INDIA_PI'};
const modes={Apixaban:'exact',Rivaroxaban:'exact',Dabigatran:'dablexa',Edoxaban:'supexa'};
function record(drug='Apixaban',indication='NVAF',isSwitching='No'){
 const patient={age:70,sex:'male',weight:75,sbp:128,heartRate:80};
 const clinicalInfo={indication,treatmentStatus:'Newly diagnosed',currentAnticoagulant:isSwitching==='Yes'?'Warfarin':'None',activeMajorBleeding:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No',antiphospholipidSyndrome:'No',heartFailure:'No',hypertension:'No',diabetes:'Yes',strokeHistory:'No',vascularDisease:'No',indiaEscHeartFailure:'No',indiaEscHypertension:'No',indiaEscVascularDisease:'No',hasbledRenal:'No',hasbledLiver:'No',hasbledStroke:'No',hasbledBleeding:'No',hasbledDrugs:'No',hasbledAlcohol:'No'};
 const laboratoryVitals={serumCreatinine:1.1,serumCreatinineRaw:'1.1',serumCreatinineUnit:'mg/dL',crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.1}),activeBleeding:'No',renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2};
 const safety={severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'};
 const configured=['Apixaban','Rivaroxaban'].includes(drug),profile=configured?profileFor[drug]:null;
 const indiaProduct=configured?{profile,currentLabelAndAuthorizationConfirmed:true}:null;
 const m={...safety,indiaIntegrationVersion:'INDIA-108',indiaPackMode:modes[drug],noacUnderAssessment:drug,currentAnticoagulant:clinicalInfo.currentAnticoagulant,confirmedIndiaProfile:profile,apixabanProfile:drug==='Apixaban'?profile:'',isSwitching,medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[]};
 const context={region:'India',patient,clinicalInfo,laboratoryVitals,medicationDetails:m};
 const {ruleReview,...dose}=evaluateNoacDoseCandidate({drug,currentAnticoagulant:m.currentAnticoagulant,patient,clinicalInfo,laboratoryVitals,medications:[],region:'India',apixabanProfile:m.apixabanProfile,medicationReconciliationStatus:m.medicationReconciliationStatus,additionalSafety:{...safety,indiaProduct}});
 if(isSwitching==='Yes'){
  Object.assign(m,{newAnticoagulant:drug,switch107InrTime:'',switch107Confirmed:false,switchingReview:{status:'REVIEW_REQUIRED',severity:'REVIEW',assessmentCompleteness:'PARTIAL_OR_HELD',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true}});
  const ddi=analyzeNoacInteractions({anticoagulant:drug,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',crcl:laboratoryVitals.crcl,indication,regulatoryRegion:'India',indiaProduct:indiaProduct??indiaDocumentaryProduct(m.indiaPackMode,drug)});
  const sw=recomputeIndiaSwitchingReview({...patient,regulatoryRegion:'India',clinicalInfo,laboratoryVitals,medicationDetails:m},dose,ddi);
  m.switchingReview=sw.review;m.switchingSourceProfile=sw.profile;
  m.switchingManagement107=buildIndiaSwitchManagement107({...context,switchingReview:m.switchingReview});
 }
 const binding=makeReviewInputBinding(context);
 m.doseCandidateReview={...gateSwitchingDoseCandidate(dose,m.switchingReview??null,isSwitching),assessmentProjectionVersion:'INDIA-108',reviewInputBinding:binding};
 m.interactionReview={...analyzeNoacInteractions({anticoagulant:drug,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',crcl:laboratoryVitals.crcl,indication,regulatoryRegion:'India',indiaProduct:indiaProduct??indiaDocumentaryProduct(m.indiaPackMode,drug)}),reviewInputBinding:binding};
 return context;
}
const status=(r,key)=>r.rows.find(x=>x.key===key).status;
for(const drug of Object.keys(profileFor))for(const ind of ['NVAF','DVT','PE','LVT'])test(`${drug} ${ind}: all five engine statuses, no authorization`,()=>{
 const d=record(drug,ind),r=review(d);assert.equal(r.rows.length,5);assert.equal(r.currentWorkflowRecorded,true);assert.equal(r.actionable,false);assert.equal(r.clinicalRelease,'NOT_AUTHORIZED');assert.equal(status(r,'switch'),'NOT_REQUESTED');
 if(ind!=='NVAF')assert.equal(status(r,'stroke'),'NOT_APPLICABLE_TO_INDICATION');if(ind==='LVT'){assert.equal(status(r,'dose'),'SPECIALIST_REVIEW');assert.equal(status(r,'bleeding'),'NOT_APPLICABLE_TO_INDICATION');}
 if(['Dabigatran','Edoxaban'].includes(drug)&&ind!=='LVT')assert.equal(status(r,'dose'),'HELD_OR_REFERENCE_ONLY');
});
test('current configured candidate does not imply approval and stale review never shows candidate status',()=>{const d=record(),r=review(d);assert.equal(status(r,'dose'),'PROVISIONAL_CANDIDATE_REVIEW');for(const change of [x=>x.patient.sbp=170,x=>x.patient.heartRate=120,x=>x.medicationDetails.indiaIntegrationVersion='INDIA-104',x=>delete x.medicationDetails.interactionReview.managementReview,x=>x.medicationDetails.interactionReview.managementReview.clinicalClearance=true]){const x=structuredClone(d);change(x);const y=review(x);assert.equal(y.currentWorkflowRecorded,false);assert.equal(status(y,'dose'),'REPEAT_CURRENT_REVIEW');}});
test('held switching record needs management even if no candidate exists',()=>{const d=record('Dabigatran','NVAF','Yes');assert.equal(status(review(d),'switch'),'HELD_OR_PARTIAL_REVIEW');delete d.medicationDetails.switchingManagement107;assert.equal(status(review(d),'switch'),'REPEAT_CURRENT_REVIEW');});
test('foreign regions retain existing workflow; stale no-switch fields hold current integrated review',()=>{const d=record();assert.equal(review({...d,region:'EU'}),null);d.medicationDetails.switch107Confirmed=false;assert.equal(review(d).currentWorkflowRecorded,false);});

test('saved numerical result, DDI and supplementary transition tampering holds final summary before server completion',()=>{for(const alter of [m=>m.doseCandidateReview.candidate.dose='999 mg',m=>m.doseCandidateReview.reason='changed',m=>m.interactionReview.managementReview.rows=[{}],m=>m.interactionReview.alerts=[{severity:'INFO'}],m=>m.interactionReview.screeningCompleted=false]){const d=record();alter(d.medicationDetails);assert.equal(review(d).currentWorkflowRecorded,false);assert.equal(status(review(d),'dose'),'REPEAT_CURRENT_REVIEW');}const s=record('Dabigatran','NVAF','Yes');s.medicationDetails.switchingManagement107.reason='changed';assert.equal(review(s).currentWorkflowRecorded,false);});

// The attacker can re-bind all inputs and regenerate the supplementary result;
// replay must still reject an invented underlying transition or source profile.
for(const drug of Object.keys(profileFor))for(const indication of ['NVAF','DVT','PE','LVT']){
 test(`U117 ${drug} ${indication}: altered transition rejected even when supplementary review regenerated`,()=>{
  const d=record(drug,indication,'Yes'),m=d.medicationDetails;
  assert.equal(review(d).currentWorkflowRecorded,true);
  m.switchingReview={...m.switchingReview,ruleCode:'FABRICATED_MET',message:'Fabricated result'};
  m.switchingManagement107=buildIndiaSwitchManagement107({...d,switchingReview:m.switchingReview});
  assert.equal(review(d).currentWorkflowRecorded,false);
  assert.equal(status(review(d),'switch'),'REPEAT_CURRENT_REVIEW');
 });
 test(`U117 ${drug} ${indication}: altered DDI output rejected`,()=>{
  const d=record(drug,indication),m=d.medicationDetails;
  m.interactionReview.managementReview={...m.interactionReview.managementReview,rows:[{name:'Invented'}]};
  assert.equal(review(d).replayChecks.ddi,false);
  assert.equal(review(d).currentWorkflowRecorded,false);
 });
}
test('U117 switching source profile must reproduce exactly',()=>{const d=record('Apixaban','NVAF','Yes');d.medicationDetails.switchingSourceProfile={...d.medicationDetails.switchingSourceProfile,evidenceReady:true,profileId:'INVENTED'};assert.equal(review(d).currentWorkflowRecorded,false);});
test('U117 no-switch record rejects fabricated saved transition',()=>{const d=record();d.medicationDetails.switchingReview={status:'REVIEW_REQUIRED',severity:'REVIEW'};assert.equal(review(d).currentWorkflowRecorded,false);});
