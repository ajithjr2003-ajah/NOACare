import test from 'node:test';
import assert from 'node:assert/strict';
import {buildIndiaSwitchManagement107 as build} from './indiaSwitchManagement107.mjs';
import {calculateCockcroftGault} from './cockcroftGault.mjs';
import {makeReviewInputBinding} from './reviewInputBinding.mjs';
const drugs=['Apixaban','Rivaroxaban','Dabigatran','Edoxaban','Warfarin','UFH','LMWH','Fondaparinux'];
const nullFields=['candidate','dose','frequency','startTime','stopTime'];
function safe(r){assert.equal(r.actionable,false);assert.equal(r.automatedPrescribing,false);assert.equal(r.requiresClinicianApproval,true);assert.equal(r.clinicalRelease,'NOT_AUTHORIZED');for(const k of nullFields)assert.equal(r[k],null);}
function fixture(drug='Dabigatran',from='Warfarin',to=drug,indication='NVAF'){
 const dab=drug==='Dabigatran'; const patient={age:68,weight:72,sex:'male',sbp:120,heartRate:75};
 return {region:'INDIA',patient,clinicalInfo:{indication,currentAnticoagulant:from,treatmentPhase:'TREATMENT',initialParenteralDays:5,activeMajorBleeding:'No',majorBleedingLesion:'No',bleedingHistory:'No',anemia:'No',activeCancer:'No',hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98,mechanicalValve:'No',rheumaticMitralStenosis:'No',antiphospholipidSyndrome:'No',pregnancy:'No'},laboratoryVitals:{serumCreatinine:1,serumCreatinineRaw:'1',serumCreatinineUnit:'mg/dL',crcl:72,alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2,renalFunctionStability:'STABLE',renalReplacementStatus:'NONE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No'},switchingReview:{status:'MANUAL_REVIEW_REQUIRED',severity:'REVIEW',ruleCode:'SWITCHING_MANUAL_REVIEW',assessmentCompleteness:'PARTIAL_OR_HELD'},medicationDetails:{isSwitching:'Yes',noacUnderAssessment:drug,indiaPackMode:dab?'dablexa':'bayer',currentAnticoagulant:from,newAnticoagulant:to,switchProductName:dab?'Dablexa':'Bayer India Xarelto',switchProductPresentation:dab?'150 mg capsule':'20 mg tablet',switchProductIdentityVerified:true,switchSourceRevisionVerified:true,switchIndicationMappingVerified:true,switch107Confirmed:true,switch107InrTime:'10:00',lastDoseDate:'2026-12-13',lastDoseTime:'20:00',switchDate:'2026-12-14',switchTime:'12:00',inrDate:'2026-12-14',inr:'1.9',scheduledSourceDate:'2026-12-14',scheduledSourceTime:'14:00',confirmedSourceSchedule:true,confirmedLastSourceDose:true,ufhInfusionStopConfirmed:true,medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'}};
}
const matches=(x,criterion)=>{const r=build(x);safe(r);assert.equal(r.disposition,'DOCUMENTARY_FIELDS_MATCH',r.reason);assert.deepEqual(r.comparison,{criterion,met:true});};
const notMatches=x=>{const r=build(x);safe(r);assert.notEqual(r.disposition,'DOCUMENTARY_FIELDS_MATCH');};
const renal=(x,value)=>{x.patient.weight=value===50?50:80;x.laboratoryVitals.serumCreatinine=x.patient.weight/value;x.laboratoryVitals.serumCreatinineRaw=String(x.laboratoryVitals.serumCreatinine);x.laboratoryVitals.crcl=calculateCockcroftGault({ageYears:x.patient.age,weightKg:x.patient.weight,sex:x.patient.sex,creatinineMgDl:x.laboratoryVitals.serumCreatinine});return x;};
test('All 56 directions × 4 indications return a non-prescribing disposition',()=>{let count=0;for(const from of drugs)for(const to of drugs)if(from!==to)for(const indication of ['NVAF','DVT','PE','LVT']){const x=fixture('Dabigatran',from,to,indication);x.medicationDetails.switchProductName='';const r=build(x);safe(r);assert.ok(r.disposition);if(indication==='LVT')assert.equal(r.disposition,'SPECIALIST_REVIEW');count++;}assert.equal(count,224);});
test('Non-Indian and no-switch context unchanged',()=>{const x=fixture();x.region='EU';assert.equal(build(x),null);x.region='India';x.medicationDetails.isSwitching='No';assert.equal(build(x),null);});
test('Dablexa INR strictly below 2, same-day sample chronology',()=>{const x=fixture();matches(x,'DABLEXA_VKA_INR');for(const inr of ['2','0','NaN','-1','2.1']){x.medicationDetails.inr=inr;notMatches(x);}x.medicationDetails.inr='1.9';for(const t of ['','12:01','25:00']){x.medicationDetails.switch107InrTime=t;notMatches(x);}});
for(const indication of ['NVAF','DVT'])test(`Bayer ${indication} inclusive INR boundary`,()=>{const x=fixture('Rivaroxaban','Warfarin','Rivaroxaban',indication),b=indication==='NVAF'?3:2.5;x.medicationDetails.inr=String(b);matches(x,`BAYER_VKA_${indication}_INR`);x.medicationDetails.inr=String(b+0.01);notMatches(x);});
for(const drug of ['Dabigatran','Rivaroxaban']){
 const prefix=drug==='Dabigatran'?'DABLEXA':'BAYER';
 for(const indication of ['NVAF','DVT'])test(`${prefix} LMWH next-dose window ${indication}`,()=>{const x=fixture(drug,'LMWH',drug,indication);matches(x,`${prefix}_FROM_LMWH`);x.medicationDetails.switchTime='14:00';matches(x,`${prefix}_FROM_LMWH`);for(const t of ['11:59','14:01','']){x.medicationDetails.switchTime=t;notMatches(x);}x.medicationDetails.switchTime='12:00';x.medicationDetails.confirmedSourceSchedule=false;notMatches(x);});
 test(`${prefix} continuous UFH stop comparison`,()=>{const x=fixture(drug,'UFH',drug);Object.assign(x.medicationDetails,{lastDoseDate:'2026-12-14',lastDoseTime:'12:00'});matches(x,`${prefix}_FROM_UFH`);x.medicationDetails.ufhInfusionStopConfirmed=false;notMatches(x);x.medicationDetails.ufhInfusionStopConfirmed=true;x.medicationDetails.switchTime='12:01';notMatches(x);});
 for(const target of ['LMWH','UFH'])test(`${prefix} to ${target}: submitted interval only`,()=>{const x=fixture(drug,drug,target);x.medicationDetails.switchTime=drug==='Dabigatran'?'08:00':'14:00';matches(x,`${prefix}_TO_PARENTERAL`);x.medicationDetails.switchTime=drug==='Dabigatran'?'07:59':'14:01';notMatches(x);});
}
test('Dablexa to VKA overlap comparisons; exact 50 remains held',()=>{const x=fixture('Dabigatran','Dabigatran','Warfarin');x.medicationDetails.warfarinPlanInputs={stopAt:'2026-12-17T12:00',followupAt:'2026-12-19T12:00'};matches(x,'DABLEXA_TO_VKA_OVERLAP');x.medicationDetails.warfarinPlanInputs.followupAt='2026-12-19T11:59';notMatches(x);renal(x,40);x.medicationDetails.warfarinPlanInputs={stopAt:'2026-12-16T12:00',followupAt:'2026-12-18T12:00'};matches(x,'DABLEXA_TO_VKA_OVERLAP');renal(x,50);assert.equal(x.laboratoryVitals.crcl,50);assert.equal(build(x).disposition,'SOURCE_CONFLICT');});
test('Dablexa active VTE lead-in must be documented and LVT held',()=>{const x=fixture('Dabigatran','LMWH','Dabigatran','PE');matches(x,'DABLEXA_FROM_LMWH');for(const days of [4,11,'',5.5]){x.clinicalInfo.initialParenteralDays=days;notMatches(x);}x.clinicalInfo.indication='LVT';assert.equal(build(x).disposition,'SPECIALIST_REVIEW');});
test('Bayer acute PE and extended prevention discrepancy remain held',()=>{const x=fixture('Rivaroxaban','Warfarin','Rivaroxaban','PE');notMatches(x);x.clinicalInfo.indication='DVT';x.clinicalInfo.treatmentPhase='EXTENDED';notMatches(x);});
test('Product, safety, interaction and evidence holds cannot be cleared by a matched interval',()=>{for(const [section,key,value] of [['medicationDetails','indiaPackMode','generic'],['medicationDetails','switchProductName','Afogatran'],['medicationDetails','switchProductPresentation','75 mg capsule'],['medicationDetails','switch107Confirmed',false],['medicationDetails','switchSourceRevisionVerified',false],['medicationDetails','medications',[{name:'Aspirin'}]],['medicationDetails','medicationEntry',{name:'aspirin'}],['medicationDetails','triplePositiveAPS','Unknown'],['clinicalInfo','activeMajorBleeding','Yes'],['clinicalInfo','currentAnticoagulant','LMWH'],['clinicalInfo','mechanicalValve','Yes'],['laboratoryVitals','crcl',50],['laboratoryVitals','renalFunctionStability','UNSTABLE'],['laboratoryVitals','renalReplacementStatus','HEMODIALYSIS'],['patient','age',75],['switchingReview','status','BLOCK_AND_CLINICIAN_REVIEW']]){const x=fixture();x[section][key]=value;notMatches(x);}for(const n of [30,20])notMatches(renal(fixture(),n));});
test('Indian timestamp comparisons invariant across host timezones',()=>{const x=fixture();const expected=build(x),old=process.env.TZ;try{for(const tz of ['UTC','Asia/Kolkata','America/New_York','Europe/Berlin','Australia/Lord_Howe']){process.env.TZ=tz;assert.deepEqual(build(x),expected);}}finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}});
test('New attestations and sample time are input-bound, legacy shape remains valid',()=>{const x=fixture();const b=makeReviewInputBinding(x);x.medicationDetails.switch107Confirmed=false;assert.notEqual(makeReviewInputBinding(x),b);x.medicationDetails.switch107Confirmed=true;x.medicationDetails.switch107InrTime='11:00';assert.notEqual(makeReviewInputBinding(x),b);});

test('Dablexa PE supplementary timing comparison never matches incomplete or abnormal safety findings',()=>{
 const x=fixture('Dabigatran','LMWH','Dabigatran','PE');matches(x,'DABLEXA_FROM_LMWH');
 for(const [section,key,value] of [
  ['clinicalInfo','majorBleedingLesion','Unknown'],['clinicalInfo','majorBleedingLesion','Yes'],['clinicalInfo','anemia','Unknown'],
  ['clinicalInfo','bleedingHistory','Yes'],['clinicalInfo','activeCancer','Unknown'],['clinicalInfo','activeCancer','Yes'],
  ['clinicalInfo','hestiaInstability','Unknown'],['clinicalInfo','hestiaThrombolysis','Yes'],['clinicalInfo','hemodynamicallyUnstablePE',true],
  ['clinicalInfo','oxygenSaturation',80],['clinicalInfo','oxygenSaturation',101],['clinicalInfo','oxygenSaturation',undefined],
  ['patient','heartRate',130],['patient','heartRate',undefined],['patient','sbp',90],['patient','sbp',undefined],
  ['laboratoryVitals','serumCreatinineRaw',undefined],['laboratoryVitals','serumCreatinineUnit','bad'],
  ['laboratoryVitals','alt',100],['laboratoryVitals','bilirubinUpperLimitNormal',undefined]
 ]){
  const changed=structuredClone(x);changed[section][key]=value;notMatches(changed);
 }
});

for(const indication of ['DVT','PE'])for(const from of ['LMWH','UFH'])test('Supexa supplementary '+indication+' '+from+' review independently retains all holds',()=>{
 const x=fixture('Edoxaban',from,'Edoxaban',indication);
 Object.assign(x.medicationDetails,{indiaPackMode:'supexa',switchProductName:'Supexa OD',switchProductPresentation:'60 mg tablet',lastDoseDate:'2026-12-14',lastDoseTime:'08:00',scheduledSourceDate:'2026-12-14',scheduledSourceTime:'20:00',switchTime:from==='LMWH'?'20:00':'12:00'});
 Object.assign(x.switchingReview,{ruleCode:'IN_SUPEXA_FROM_'+from+'_MET',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true});
 x.patient.weight=70;x.laboratoryVitals.crcl=70;
 matches(x,'SUPEXA_FROM_'+from);
 for(const [section,key,value] of [['clinicalInfo','initialParenteralDays',4],['clinicalInfo','initialParenteralDays',5.5],['clinicalInfo','activeCancer','Unknown'],['clinicalInfo','majorBleedingLesion','Unknown'],['laboratoryVitals','activeBleeding','Unknown'],['medicationDetails','medications',[{name:'aspirin'}]],['medicationDetails','switch107Confirmed',false],['medicationDetails','switchProductPresentation','15 mg tablet'],['medicationDetails','switchTime','12:01'],['switchingReview','ruleCode','IN_SUPEXA_FROM_'+from+'_NOT_MET'],['switchingReview','actionable',true],['switchingReview','assessmentCompleteness','COMPLETE_SUBMITTED_PLAN_REVIEW'],['medicationDetails',from==='LMWH'?'confirmedSourceSchedule':'ufhInfusionStopConfirmed',false],...(indication==='PE'?[['clinicalInfo','hestiaInstability','Unknown']]:[])]){
  const y=structuredClone(x);y[section][key]=value;notMatches(y);
 }
});

for(const indication of ['DVT','PE'])for(const to of ['LMWH','UFH'])test('Supexa supplementary '+indication+' outgoing '+to+' comparison remains partial',()=>{
 const x=fixture('Edoxaban','Edoxaban',to,indication);
 Object.assign(x.medicationDetails,{indiaPackMode:'supexa',switchProductName:'Supexa OD',switchProductPresentation:'60 mg tablet',currentDose:'60 mg',currentFrequency:'Once daily',lastDoseDate:'2026-12-13',lastDoseTime:'08:00',scheduledSourceDate:'2026-12-14',scheduledSourceTime:'08:00',switchTime:'08:00'});
 Object.assign(x.switchingReview,{ruleCode:'IN_SUPEXA_TO_PARENTERAL_MET',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true});
 x.patient.weight=70;x.laboratoryVitals.crcl=70;matches(x,'SUPEXA_TO_PARENTERAL');
 for(const [section,key,value] of [['medicationDetails','currentDose','30 mg'],['medicationDetails','currentFrequency','Twice daily'],['medicationDetails','switchProductPresentation','30 mg tablet'],['medicationDetails','switchTime','08:01'],['medicationDetails','confirmedSourceSchedule',false],['medicationDetails','lastDoseTime','07:59'],['clinicalInfo','activeCancer','Unknown'],['clinicalInfo','initialParenteralDays',4],['switchingReview','ruleCode','IN_SUPEXA_TO_PARENTERAL_NOT_MET'],['switchingReview','actionable',true],['medicationDetails','switch107Confirmed',false]]){
  const y=structuredClone(x);y[section][key]=value;notMatches(y);
 }
});

for(const other of ['Apixaban','Rivaroxaban','Dabigatran'])for(const outgoing of [false,true])test('Supexa NVAF oral documentary comparison '+(outgoing?'to ':'from ')+other,()=>{
 const from=outgoing?'Edoxaban':other,to=outgoing?other:'Edoxaban',x=fixture(to,from,to,'NVAF'),daily=['Edoxaban','Rivaroxaban'].includes(from);
 Object.assign(x.clinicalInfo,{hypertension:'Yes',cardioversionRequested:'No',initialParenteralDays:undefined});
 Object.assign(x.medicationDetails,{indiaPackMode:outgoing?'generic':'supexa',switchProductName:'Supexa OD',switchProductPresentation:'60 mg tablet',currentDose:outgoing?'60 mg':({Apixaban:'5 mg',Rivaroxaban:'20 mg',Dabigatran:'150 mg'}[from]),currentFrequency:daily?'Once daily':'Twice daily',lastDoseDate:daily?'2026-12-13':'2026-12-14',lastDoseTime:daily?'20:00':'08:00',scheduledSourceDate:'2026-12-14',scheduledSourceTime:'20:00',switchTime:'20:00'});
 Object.assign(x.switchingReview,{ruleCode:'IN_SUPEXA_'+(outgoing?'TO':'FROM')+'_ORAL_MET',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true});
 x.patient.weight=70;x.laboratoryVitals.crcl=70;matches(x,'SUPEXA_'+(outgoing?'TO':'FROM')+'_ORAL');
 for(const [section,key,value] of [['clinicalInfo','cardioversionRequested','Unknown'],['clinicalInfo','hypertension','No'],['clinicalInfo','activeMajorBleeding','Unknown'],['medicationDetails','currentDose',''],['medicationDetails','currentFrequency',daily?'Twice daily':'Once daily'],['medicationDetails','switchProductPresentation','30 mg tablet'],['medicationDetails','switchTime','20:01'],['medicationDetails','confirmedSourceSchedule',false],['medicationDetails','confirmedLastSourceDose',false],['medicationDetails','switchProductIdentityVerified',false],['medicationDetails','noacUnderAssessment',from],['medicationDetails','medications',[{name:'aspirin'}]],['switchingReview','ruleCode','UNKNOWN'],['switchingReview','actionable',true],['switchingReview','assessmentCompleteness','COMPLETE_SUBMITTED_PLAN_REVIEW']]){
  const changed=structuredClone(x);changed[section][key]=value;notMatches(changed);
 }
});

test('Supexa NVAF incoming VKA independently checks INR, chronology and recorded regimen',()=>{
 const x=fixture('Edoxaban','Warfarin','Edoxaban','NVAF');
 Object.assign(x.clinicalInfo,{hypertension:'Yes',cardioversionRequested:'No',initialParenteralDays:undefined});
 Object.assign(x.medicationDetails,{indiaPackMode:'supexa',switchProductName:'Supexa OD',switchProductPresentation:'60 mg tablet',currentDose:'5 mg',currentFrequency:'Once daily',inr:'2.5'});
 Object.assign(x.switchingReview,{ruleCode:'IN_SUPEXA_FROM_VKA_MET',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true});
 matches(x,'SUPEXA_FROM_VKA');
 for(const [section,key,value] of [['medicationDetails','inr','2.51'],['medicationDetails','inr','0'],['medicationDetails','switch107InrTime','12:01'],['medicationDetails','inrDate','2026-12-13'],['medicationDetails','currentDose',''],['medicationDetails','confirmedLastSourceDose',false],['medicationDetails','switchProductPresentation','30 mg tablet'],['clinicalInfo','cardioversionRequested','Unknown'],['clinicalInfo','hypertension','No'],['switchingReview','actionable',true],['switchingReview','ruleCode','IN_SUPEXA_FROM_VKA_NOT_MET']]){
  const y=structuredClone(x);y[section][key]=value;notMatches(y);
 }
});

for(const from of ['LMWH','UFH'])test('Supexa NVAF from '+from+' requires independent clinical context and chronology',()=>{
 const x=fixture('Edoxaban',from,'Edoxaban','NVAF');
 Object.assign(x.clinicalInfo,{hypertension:'Yes',cardioversionRequested:'No',initialParenteralDays:undefined});
 Object.assign(x.medicationDetails,{indiaPackMode:'supexa',switchProductName:'Supexa OD',switchProductPresentation:'60 mg tablet',lastDoseDate:'2026-12-14',lastDoseTime:'08:00',scheduledSourceDate:'2026-12-14',scheduledSourceTime:'20:00',switchTime:from==='LMWH'?'20:00':'12:00'});
 Object.assign(x.switchingReview,{ruleCode:'IN_SUPEXA_FROM_'+from+'_MET',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true});
 x.patient.weight=70;x.laboratoryVitals.crcl=70;matches(x,'SUPEXA_FROM_'+from);
 for(const [section,key,value] of [['clinicalInfo','cardioversionRequested','Unknown'],['clinicalInfo','hypertension','No'],['clinicalInfo','activeMajorBleeding','Unknown'],['medicationDetails','switchProductPresentation','30 mg tablet'],['medicationDetails','switchTime','12:01'],['medicationDetails',from==='LMWH'?'confirmedLastSourceDose':'ufhInfusionStopConfirmed',false],['switchingReview','actionable',true],['switchingReview','ruleCode','UNKNOWN']]){
  const y=structuredClone(x);y[section][key]=value;notMatches(y);
 }
});
for(const to of ['LMWH','UFH'])test('Supexa NVAF to '+to+' matches only verified outgoing schedule',()=>{
 const x=fixture('Edoxaban','Edoxaban',to,'NVAF');
 Object.assign(x.clinicalInfo,{hypertension:'Yes',cardioversionRequested:'No',initialParenteralDays:undefined});
 Object.assign(x.medicationDetails,{indiaPackMode:'supexa',switchProductName:'Supexa OD',switchProductPresentation:'60 mg tablet',currentDose:'60 mg',currentFrequency:'Once daily',lastDoseDate:'2026-12-13',lastDoseTime:'08:00',scheduledSourceDate:'2026-12-14',scheduledSourceTime:'08:00',switchTime:'08:00'});
 Object.assign(x.switchingReview,{ruleCode:'IN_SUPEXA_TO_PARENTERAL_MET',actionable:false,automatedPrescribing:false,requiresClinicianApproval:true});
 x.patient.weight=70;x.laboratoryVitals.crcl=70;matches(x,'SUPEXA_TO_PARENTERAL');
 for(const [section,key,value] of [['clinicalInfo','cardioversionRequested','Unknown'],['clinicalInfo','hypertension','No'],['medicationDetails','currentDose','30 mg'],['medicationDetails','currentFrequency','Twice daily'],['medicationDetails','confirmedLastSourceDose',false],['medicationDetails','confirmedSourceSchedule',false],['medicationDetails','switchTime','07:59'],['medicationDetails','scheduledSourceTime','07:59'],['switchingReview','actionable',true],['switchingReview','ruleCode','UNKNOWN']]){
  const y=structuredClone(x);y[section][key]=value;notMatches(y);
 }
});
test('Supexa NVAF source deconfliction attestation is available in the actual form',async()=>{
 const {requiresSupexaLastSourceConfirmation:requires}=await import('./indiaSwitchManagement107.mjs');
 const {readFileSync}=await import('node:fs');
 const base={isSwitching:'Yes',indication:'NVAF',productName:'Supexa OD'};
 for(const criterionId of ['IN_SUPEXA_FROM_VKA','IN_SUPEXA_FROM_ORAL','IN_SUPEXA_FROM_LMWH','IN_SUPEXA_TO_ORAL','IN_SUPEXA_TO_PARENTERAL']){
  assert.equal(requires({...base,criterionId}),true);
  for(const patch of [{isSwitching:'No'},{indication:'DVT'},{productName:'Unknown'}])assert.equal(requires({...base,criterionId,...patch}),false);
 }
 for(const criterionId of ['IN_SUPEXA_FROM_UFH','IN_SUPEXA_TO_VKA_BRIDGE','UNKNOWN'])assert.equal(requires({...base,criterionId}),false);
 const ui=readFileSync(new URL('./MedicationDetails.jsx',import.meta.url),'utf8');
 assert.match(ui,/requiresSupexaLastSourceConfirmation\(/);assert.match(ui,/\|\|supexaLastSourceReview/);
 assert.match(ui,/verifiedLastSourceKey === lastSourceKey/);assert.match(ui,/checked=\{confirmedLastSourceDose\}/);
});

test('positive legacy dialysis field cannot be overridden by verified non-dialysis transition record',()=>{
 const x=fixture();x.laboratoryVitals.onDialysis='Yes';notMatches(x);
 for(const modality of ['INTERMITTENT_HEMODIALYSIS','PERITONEAL_DIALYSIS','CONTINUOUS_RENAL_REPLACEMENT']){
  const review=fixture();review.laboratoryVitals.renalReplacementStatus=modality;review.laboratoryVitals.onDialysis='No';notMatches(review);
 }
});
