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

test('Server rejects stale supplementary PE criterion after newly unresolved or abnormal safety finding',async()=>{
 const {buildIndiaSwitchManagement107:build}=await import('../../frontend/src/components/indiaSwitchManagement107.mjs');
 const d={regulatoryRegion:'India',age:68,weight:72,sex:'male',sbp:120,heartRate:75,
  clinicalInfo:{indication:'PE',currentAnticoagulant:'LMWH',treatmentPhase:'TREATMENT',initialParenteralDays:5,activeMajorBleeding:'No',majorBleedingLesion:'No',bleedingHistory:'No',anemia:'No',activeCancer:'No',hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98,mechanicalValve:'No',rheumaticMitralStenosis:'No',antiphospholipidSyndrome:'No',pregnancy:'No'},
  laboratoryVitals:{serumCreatinine:1,serumCreatinineRaw:'1',serumCreatinineUnit:'mg/dL',crcl:72,alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2,renalFunctionStability:'STABLE',renalReplacementStatus:'NONE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No'},
  medicationDetails:{isSwitching:'Yes',noacUnderAssessment:'Dabigatran',indiaPackMode:'dablexa',currentAnticoagulant:'LMWH',newAnticoagulant:'Dabigatran',switchProductName:'Dablexa',switchProductPresentation:'150 mg capsule',switchProductIdentityVerified:true,switchSourceRevisionVerified:true,switchIndicationMappingVerified:true,switch107Confirmed:true,switch107InrTime:'',lastDoseDate:'2026-12-13',lastDoseTime:'20:00',switchDate:'2026-12-14',switchTime:'12:00',scheduledSourceDate:'2026-12-14',scheduledSourceTime:'14:00',confirmedSourceSchedule:true,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',switchingReview:{status:'MANUAL_REVIEW_REQUIRED',severity:'REVIEW',assessmentCompleteness:'PARTIAL_OR_HELD'},doseCandidateReview:{candidate:null,status:'MANUAL_REVIEW_REQUIRED'}}};
 const m=d.medicationDetails;
 m.switchingManagement107=build({region:d.regulatoryRegion,patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:m,switchingReview:m.switchingReview});
 assert.equal(m.switchingManagement107.disposition,'DOCUMENTARY_FIELDS_MATCH');
 for(const [section,key,value] of [['clinicalInfo','majorBleedingLesion','Unknown'],['clinicalInfo','hestiaInstability','Yes'],['clinicalInfo','oxygenSaturation',85],['laboratoryVitals','alt',100],['laboratoryVitals','serumCreatinineRaw',undefined]]){
  const x=structuredClone(d);x[section][key]=value;
  const result=await validate(x);assert.equal(result.valid,false);assert.match(result.errors.join(' '),/supplementary Indian transition review differs/);
 }
});

test('Server rejects stale or forged Supexa supplementary review when history or attestation changes',async()=>{
 const {buildIndiaSwitchManagement107:build}=await import('../../frontend/src/components/indiaSwitchManagement107.mjs');
 const d={regulatoryRegion:'India',age:68,weight:70,sex:'male',sbp:120,heartRate:75,
  clinicalInfo:{indication:'PE',currentAnticoagulant:'LMWH',treatmentPhase:'TREATMENT',initialParenteralDays:5,activeMajorBleeding:'No',majorBleedingLesion:'No',bleedingHistory:'No',anemia:'No',activeCancer:'No',hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98,mechanicalValve:'No',rheumaticMitralStenosis:'No',antiphospholipidSyndrome:'No',pregnancy:'No'},
  laboratoryVitals:{serumCreatinine:1,serumCreatinineRaw:'1',serumCreatinineUnit:'mg/dL',crcl:70,alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2,renalFunctionStability:'STABLE',renalReplacementStatus:'NONE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No'},
  medicationDetails:{isSwitching:'Yes',noacUnderAssessment:'Edoxaban',indiaPackMode:'supexa',currentAnticoagulant:'LMWH',newAnticoagulant:'Edoxaban',switchProductName:'Supexa OD',switchProductPresentation:'60 mg tablet',switchProductIdentityVerified:true,switchSourceRevisionVerified:true,switchIndicationMappingVerified:true,switch107Confirmed:true,switch107InrTime:'',lastDoseDate:'2026-12-14',lastDoseTime:'08:00',switchDate:'2026-12-14',switchTime:'20:00',scheduledSourceDate:'2026-12-14',scheduledSourceTime:'20:00',confirmedSourceSchedule:true,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',doseCandidateReview:{candidate:null},switchingReview:{status:'REVIEW_REQUIRED',severity:'REVIEW',ruleCode:'IN_SUPEXA_FROM_LMWH_MET',assessmentCompleteness:'PARTIAL_OR_HELD',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true}}};
 const m=d.medicationDetails;m.switchingManagement107=build({region:d.regulatoryRegion,patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:m,switchingReview:m.switchingReview});
 assert.equal(m.switchingManagement107.disposition,'DOCUMENTARY_FIELDS_MATCH');
 for(const [section,key,value] of [['clinicalInfo','initialParenteralDays',4],['clinicalInfo','hestiaInstability','Unknown'],['medicationDetails','switch107Confirmed',false],['medicationDetails','switchTime','19:59']]){
  const x=structuredClone(d);x[section][key]=value;const result=await validate(x);assert.equal(result.valid,false);assert.match(result.errors.join(' '),/supplementary Indian transition review differs/);
 }
});

test('Server rejects stale outgoing Supexa VTE comparison after actual regimen or timing changes',async()=>{
 const {buildIndiaSwitchManagement107:build}=await import('../../frontend/src/components/indiaSwitchManagement107.mjs');
 const d={regulatoryRegion:'India',age:68,weight:70,sex:'male',sbp:120,heartRate:75,
  clinicalInfo:{indication:'PE',currentAnticoagulant:'Edoxaban',treatmentPhase:'TREATMENT',initialParenteralDays:5,activeMajorBleeding:'No',majorBleedingLesion:'No',bleedingHistory:'No',anemia:'No',activeCancer:'No',hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98,mechanicalValve:'No',rheumaticMitralStenosis:'No',antiphospholipidSyndrome:'No',pregnancy:'No'},
  laboratoryVitals:{serumCreatinine:1,serumCreatinineRaw:'1',serumCreatinineUnit:'mg/dL',crcl:70,alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2,renalFunctionStability:'STABLE',renalReplacementStatus:'NONE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No'},
  medicationDetails:{isSwitching:'Yes',noacUnderAssessment:'Edoxaban',indiaPackMode:'supexa',currentAnticoagulant:'Edoxaban',newAnticoagulant:'LMWH',switchProductName:'Supexa OD',switchProductPresentation:'60 mg tablet',currentDose:'60 mg',currentFrequency:'Once daily',switchProductIdentityVerified:true,switchSourceRevisionVerified:true,switchIndicationMappingVerified:true,switch107Confirmed:true,switch107InrTime:'',lastDoseDate:'2026-12-13',lastDoseTime:'08:00',switchDate:'2026-12-14',switchTime:'08:00',scheduledSourceDate:'2026-12-14',scheduledSourceTime:'08:00',confirmedSourceSchedule:true,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',doseCandidateReview:{candidate:null},switchingReview:{status:'REVIEW_REQUIRED',severity:'REVIEW',ruleCode:'IN_SUPEXA_TO_PARENTERAL_MET',assessmentCompleteness:'PARTIAL_OR_HELD',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true}}};
 const m=d.medicationDetails;m.switchingManagement107=build({region:d.regulatoryRegion,patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:m,switchingReview:m.switchingReview});
 assert.equal(m.switchingManagement107.disposition,'DOCUMENTARY_FIELDS_MATCH');
 for(const [section,key,value] of [['medicationDetails','currentDose','30 mg'],['medicationDetails','currentFrequency','Twice daily'],['clinicalInfo','initialParenteralDays',4],['medicationDetails','switchTime','08:01']]){
  const x=structuredClone(d);x[section][key]=value;const result=await validate(x);assert.equal(result.valid,false);assert.match(result.errors.join(' '),/supplementary Indian transition review differs/);
 }
});

test('Server rejects stale outgoing Supexa NVAF oral comparison after actual regimen, cardioversion or timing changes',async()=>{
 const {buildIndiaSwitchManagement107:build}=await import('../../frontend/src/components/indiaSwitchManagement107.mjs');
 const d={regulatoryRegion:'India',age:68,weight:70,sex:'male',sbp:120,heartRate:75,
  clinicalInfo:{indication:'NVAF',cardioversionRequested:'No',hypertension:'Yes',currentAnticoagulant:'Edoxaban',treatmentPhase:'TREATMENT',initialParenteralDays:5,activeMajorBleeding:'No',majorBleedingLesion:'No',bleedingHistory:'No',anemia:'No',activeCancer:'No',hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98,mechanicalValve:'No',rheumaticMitralStenosis:'No',antiphospholipidSyndrome:'No',pregnancy:'No'},
  laboratoryVitals:{serumCreatinine:1,serumCreatinineRaw:'1',serumCreatinineUnit:'mg/dL',crcl:70,alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2,renalFunctionStability:'STABLE',renalReplacementStatus:'NONE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No'},
  medicationDetails:{isSwitching:'Yes',noacUnderAssessment:'Apixaban',indiaPackMode:'generic',currentAnticoagulant:'Edoxaban',newAnticoagulant:'Apixaban',switchProductName:'Supexa OD',switchProductPresentation:'60 mg tablet',currentDose:'60 mg',currentFrequency:'Once daily',switchProductIdentityVerified:true,switchSourceRevisionVerified:true,switchIndicationMappingVerified:true,switch107Confirmed:true,switch107InrTime:'',lastDoseDate:'2026-12-13',lastDoseTime:'08:00',switchDate:'2026-12-14',switchTime:'08:00',scheduledSourceDate:'2026-12-14',scheduledSourceTime:'08:00',confirmedSourceSchedule:true,confirmedLastSourceDose:true,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',doseCandidateReview:{candidate:null},switchingReview:{status:'REVIEW_REQUIRED',severity:'REVIEW',ruleCode:'IN_SUPEXA_TO_ORAL_MET',assessmentCompleteness:'PARTIAL_OR_HELD',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true}}};
 const m=d.medicationDetails;m.switchingManagement107=build({region:d.regulatoryRegion,patient:d,clinicalInfo:d.clinicalInfo,laboratoryVitals:d.laboratoryVitals,medicationDetails:m,switchingReview:m.switchingReview});
 assert.equal(m.switchingManagement107.disposition,'DOCUMENTARY_FIELDS_MATCH');
 for(const [section,key,value] of [['medicationDetails','currentDose','30 mg'],['medicationDetails','currentFrequency','Twice daily'],['clinicalInfo','cardioversionRequested','Unknown'],['medicationDetails','switchTime','08:01']]){
  const x=structuredClone(d);x[section][key]=value;const result=await validate(x);assert.equal(result.valid,false);assert.match(result.errors.join(' '),/supplementary Indian transition review differs/);
 }
});
