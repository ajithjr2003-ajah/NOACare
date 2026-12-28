'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateIndiaCandidateRecomputation:validate}=require('../validation/indiaCandidateRecompute.cjs');
const {indiaDocumentaryProduct}=require('../validation/indiaProductSelection.cjs');
const modes=[['exact','Apixaban','PFIZER_INDIA_PI'],['exact','Rivaroxaban','RIVAXA'],['bayer','Rivaroxaban',null],['sanoxaban','Apixaban',null],['pradaxa','Dabigatran',null],['dablexa','Dabigatran',null],['afogatran','Dabigatran',null],['supexa','Edoxaban',null],['generic','Dabigatran',null],['other','Edoxaban',null]];
async function record(mode,drug,profile,indication='NVAF',active='No'){
 const {evaluateNoacDoseCandidate}=await import('../../frontend/src/components/noacDoseCandidateEngine.js');
 const {analyzeNoacInteractions}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 const {calculateCockcroftGault}=await import('../../frontend/src/components/cockcroftGault.mjs');
 const patient={age:70,sex:'male',height:170,weight:75};
 const clinicalInfo={indication,treatmentStatus:'Newly diagnosed',activeMajorBleeding:active,mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No',antiphospholipidSyndrome:'No'};
 const laboratoryVitals={serumCreatinine:1.1,serumCreatinineRaw:'1.1',serumCreatinineUnit:'mg/dL',crcl:calculateCockcroftGault({ageYears:70,weightKg:75,sex:'male',creatinineMgDl:1.1}),activeBleeding:active,renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2};
 const additionalSafety={severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',indiaProduct:profile?{profile,currentLabelAndAuthorizationConfirmed:true}:null};
 const medicationDetails={indiaPackMode:mode,noacUnderAssessment:drug,currentAnticoagulant:'None',confirmedIndiaProfile:profile,apixabanProfile:drug==='Apixaban'&&profile?profile:'',isSwitching:'No',medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[],severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'};
 const {ruleReview,...review}=evaluateNoacDoseCandidate({drug,currentAnticoagulant:'None',patient,clinicalInfo,laboratoryVitals,medications:[],region:'India',apixabanProfile:medicationDetails.apixabanProfile,medicationReconciliationStatus:'EMPTY_CONFIRMED',additionalSafety});
 medicationDetails.doseCandidateReview={...review,assessmentProjectionVersion:'INDIA-103'};
 medicationDetails.interactionReview=analyzeNoacInteractions({anticoagulant:drug,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',crcl:laboratoryVitals.crcl,indication,regulatoryRegion:'India',indiaProduct:additionalSafety.indiaProduct??indiaDocumentaryProduct(mode,drug),anticoagulantDose:'',anticoagulantFrequency:''});
 return JSON.parse(JSON.stringify({...patient,clinicalInfo,laboratoryVitals,medicationDetails,regulatoryRegion:'India'}));
}
for(const [mode,drug,profile] of modes)test(`U103 full held-dose disposition ${mode} ${drug}`,async()=>{
 for(const indication of ['NVAF','DVT','PE','EXTENDED_VTE']){
  const d=await record(mode,drug,profile,indication,'Yes'),r=d.medicationDetails.doseCandidateReview;
  assert.equal(r.candidate,null);assert.ok(r.flags.length);assert.deepEqual(await validate(d),{valid:true,errors:[]},JSON.stringify({mode,indication,r}));
  for(const change of [x=>x.reason='forged',x=>x.flags=[],x=>x.status='REVIEW_REQUIRED',x=>x.sourceSet='forged',x=>x.ruleVersion='forged',x=>x.ddiScreeningStatus='COMPLETED_FORGED']){const copy=structuredClone(d);change(copy.medicationDetails.doseCandidateReview);assert.equal((await validate(copy)).valid,false,JSON.stringify({mode,indication}));}
 }
});
for(const drug of ['Apixaban','Rivaroxaban'])test(`U103 configured ${drug} complete review replay`,async()=>{
 const d=await record('exact',drug,drug==='Apixaban'?'PFIZER_INDIA_PI':'RIVAXA');assert.ok(d.medicationDetails.doseCandidateReview.candidate);assert.deepEqual(await validate(d),{valid:true,errors:[]});
 d.medicationDetails.doseCandidateReview.reason='forged';assert.equal((await validate(d)).valid,false);
});
test('U103 conflicting legacy held authorization, reference and numerical claims rejected',async()=>{
 const d=await record('generic','Edoxaban',null);delete d.medicationDetails.doseCandidateReview.assessmentProjectionVersion;
 for(const patch of [{actionable:true},{automatedPrescribing:true},{requiresClinicianApproval:false},{doseGenerated:true},{dose:'5 mg'},{frequency:'OD'},{reference:{}},{referenceOnly:true},{status:'CANDIDATE_REQUIRES_CLINICIAN_REVIEW'}]){const c=structuredClone(d);Object.assign(c.medicationDetails.doseCandidateReview,patch);assert.equal((await validate(c)).valid,false);}
 d.medicationDetails.doseCandidateReview={candidate:null,status:'MANUAL_REVIEW_REQUIRED'};delete d.medicationDetails.interactionReview;assert.deepEqual(await validate(d),{valid:true,errors:[]});
});
test('U103 versioned held record requires current DDI and rejects unknown version or pending entries',async()=>{
 const d=await record('generic','Edoxaban',null);for(const change of [m=>delete m.interactionReview,m=>m.doseCandidateReview.assessmentProjectionVersion='forged',m=>m.medicationEntry={name:'aspirin'}]){const c=structuredClone(d);change(c.medicationDetails);assert.equal((await validate(c)).valid,false);}
});
