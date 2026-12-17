'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateIndiaCandidateRecomputation:validate}=require('../validation/indiaCandidateRecompute.cjs');
const {indiaDocumentaryProduct}=require('../validation/indiaProductSelection.cjs');
const {verifySynthetic96}=require('../validation/indiaSubmittedFields97.cjs');
const profiles=[['exact','Apixaban','PFIZER_INDIA_PI'],['exact','Rivaroxaban','RIVAXA'],['bayer','Rivaroxaban'],['sanoxaban','Apixaban'],['pradaxa','Dabigatran'],['dablexa','Dabigatran'],['afogatran','Dabigatran'],['supexa','Edoxaban'],...['generic','other',''].flatMap(mode=>['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'].map(drug=>[mode,drug]))];
async function record(mode,drug,profile,medicines=['aspirin']){
 const {analyzeNoacInteractions}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 const {calculateCockcroftGault}=await import('../../frontend/src/components/cockcroftGault.mjs');
 const medications=medicines.map(name=>({name,route:'Oral',routeConfirmed:true}));
 const data={age:70,sex:'male',weight:72,regulatoryRegion:'India',clinicalInfo:{indication:'NVAF'},laboratoryVitals:{serumCreatinine:1,crcl:calculateCockcroftGault({ageYears:70,sex:'male',weightKg:72,creatinineMgDl:1})},medicationDetails:{indiaPackMode:mode,noacUnderAssessment:drug,confirmedIndiaProfile:profile??null,currentAnticoagulant:'None',isSwitching:'No',medications,medicationReconciliationStatus:medications.length?'COMPLETE':'EMPTY_CONFIRMED',doseCandidateReview:{candidate:null}}};
 const m=data.medicationDetails;m.interactionReview=analyzeNoacInteractions({anticoagulant:drug,medications,medicationReconciliationStatus:m.medicationReconciliationStatus,crcl:data.laboratoryVitals.crcl,regulatoryRegion:'India',indication:'NVAF',indiaProduct:profile?{profile,currentLabelAndAuthorizationConfirmed:true}:indiaDocumentaryProduct(mode,drug)});
 return data;
}
for(const [mode,drug,profile] of profiles)test(`Held review integrity: ${mode||'unselected'} ${drug}`,async()=>{
 const data=await record(mode,drug,profile);assert.equal((await validate(data)).valid,true);
 for(const change of [m=>m.interactionReview.alerts=[],m=>m.interactionReview.coverageIssues=['forged'],m=>m.interactionReview.ruleVersion='forged',m=>m.interactionReview.reviewStatus='cleared',m=>m.interactionReview.alertCount=999,m=>m.interactionReview.coverageIncomplete=!m.interactionReview.coverageIncomplete,m=>m.interactionReview.screeningCompleted=!m.interactionReview.screeningCompleted,m=>m.medications[0].name='ketoconazole']){
  const d=structuredClone(data);change(d.medicationDetails);assert.equal((await validate(d)).valid,false);
 }
});
test('Even a manual completed screen cannot conceal a changed calculated renal value',async()=>{
 const data=await record('exact','Apixaban','PFIZER_INDIA_PI',[]);assert.equal(data.medicationDetails.interactionReview.screeningCompleted,true);assert.equal((await validate(data)).valid,true);data.weight+=10;assert.match((await validate(data)).errors[0],/Cockcroft/);
});
test('No candidate cannot be paired with a completed or actionable switch',async()=>{
 const data=await record('generic','Edoxaban');for(const transition of [{actionable:true},{automatedPrescribing:true},{requiresClinicianApproval:false},{assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW'}]){data.medicationDetails.switchingReview=transition;assert.equal((await validate(data)).valid,false);}
 data.medicationDetails.switchingReview={actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'PARTIAL_OR_HELD'};assert.equal((await validate(data)).valid,true);
});
test('Manual documentation without an interaction result remains allowed but not cleared',async()=>{const d=await record('generic','Dabigatran');delete d.medicationDetails.interactionReview;assert.equal((await validate(d)).valid,true);});
const base={region:'INDIA',product:'DABLEXA',drug:'Dabigatran',syntheticOnly:true,sourceReviewed:true,safetyReviewed:true,indicationConfirmed:true,medicationReconciliation:'EMPTY_CONFIRMED',otherMedicines:[],renalStable:true,noDialysis:true,hepaticNormal:true,age:68,weight:72,scr:1,sex:'male',activeBleeding:false,majorBleedingLesion:false,otherContraindications:false,indication:'NVAF',noConcurrentAnticoagulant:true,submittedMg:150,submittedFrequency:'BID',leadInVerified:true,leadInDays:5,previousTreatmentVerified:true,hemostasis:true,neuraxialReview:true,initialRegimenVerified:true,durationDays:28,transitionReviewed:true,sourceScheduleVerified:true,monitoringReviewed:true,vtePhaseReviewed:true,sourceStopped:true,inrChronologyVerified:true,inr:1.99,overlapReviewed:true,continuousIv:true,untreatedVerified:true,teeNegative:true,adherenceVerified:true,procedurePlanReviewed:true};
const cases={NVAF:{},VTE_AFTER_LEAD_IN:{indication:'DVT'},VTE_RECURRENCE:{indication:'PE'},HIP_INITIAL:{indication:'HIP',submittedMg:110,submittedFrequency:'ONCE',hours:1},HIP_CONTINUATION:{indication:'HIP',submittedMg:220,submittedFrequency:'OD'},VKA_TO_DABLEXA:{},DABLEXA_TO_VKA:{hours:72},LMWH_TO_DABLEXA:{hours:2},UFH_TO_DABLEXA:{hours:0},DABLEXA_TO_LMWH:{hours:12},DABLEXA_TO_UFH:{hours:12},DABLEXA_POST_STOP_INR:{hours:48}};
for(const [scope,fields] of Object.entries(cases))test(`Dablexa server replay ${scope}`,async()=>{
 const {compareIndiaSubmittedFields96}=await import('../../frontend/src/components/indiaSubmittedFields96.mjs');const input={...base,...fields,scope,crcl:72};const observed=compareIndiaSubmittedFields96(input);assert.equal(observed.status,'SYNTHETIC_FIELDS_MATCH');assert.equal(await verifySynthetic96({input,observed}),true);assert.equal(await verifySynthetic96({input,observed:{...observed,actionable:true}}),false);assert.equal(await verifySynthetic96({input:{...input,syntheticOnly:false},observed}),false);
});
for(const scope of ['NVAF','VTE_AFTER_LEAD_IN','VTE_RECURRENCE','TEE_CARDIOVERSION'])test(`Supexa server replay ${scope}`,async()=>{
 const {compareIndiaSubmittedFields96}=await import('../../frontend/src/components/indiaSubmittedFields96.mjs');const input={...base,product:'SUPEXA_OD_INDIA_PI',drug:'Edoxaban',scope,scr:1.2,crcl:(140-68)*72/(72*1.2),submittedMg:60,submittedFrequency:'OD',hours:2,indication:scope.startsWith('VTE')?'PE':'NVAF'};const observed=compareIndiaSubmittedFields96(input);assert.equal(observed.status,'SYNTHETIC_FIELDS_MATCH');assert.equal(await verifySynthetic96({input,observed}),true);assert.equal(await verifySynthetic96({input:{...input,patientId:'not allowed'},observed}),false);assert.equal(await verifySynthetic96({input,observed:{...observed,dose:'forged'}}),false);
});
test('Synthetic comparator rejects extra fields, unsupported values and nonmatching held results',async()=>{
 const {compareIndiaSubmittedFields96}=await import('../../frontend/src/components/indiaSubmittedFields96.mjs');const input={...base,scope:'NVAF',crcl:72};const observed=compareIndiaSubmittedFields96(input);for(const patch of [{crcl:71},{patientId:'X'},{otherMedicines:['aspirin']},{submittedMg:{value:150}},{scope:'INVALID'},{age:80}])assert.equal(await verifySynthetic96({input:{...input,...patch},observed}),false);assert.equal(await verifySynthetic96({input,observed,extra:true}),false);const held={...input,syntheticOnly:false};assert.equal(await verifySynthetic96({input:held,observed:compareIndiaSubmittedFields96(held)}),false);
});
// Exhaustive integrity replay of the existing two audit denominators. These are
// synthetic software assertions; accepting a faithfully held record is not DDI clearance.
const modes={PFIZER_INDIA_PI:'exact',RIVAXA:'exact',BAYER_XARELTO_INDIA:'bayer',SANOXABAN_DOCUMENT_ONLY:'sanoxaban',PRADAXA:'pradaxa',DABLEXA:'dablexa',AFOGATRAN:'afogatran',SUPEXA_OD_INDIA_PI:'supexa'};
async function replay(rows){
 const {analyzeNoacInteractions}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 let accepted=0,rejected=0;
 for(const row of rows){
  const drug=row.drug[0].toUpperCase()+row.drug.slice(1),mode=modes[row.profile],medications=[{name:row.ingredient,route:row.route,routeConfirmed:row.route!=='Unknown'}],indication=row.indication||'NVAF';
  const data={age:68,sex:'male',weight:row.crcl,regulatoryRegion:'India',clinicalInfo:{indication},laboratoryVitals:{serumCreatinine:1,crcl:row.crcl},medicationDetails:{indiaPackMode:mode,noacUnderAssessment:drug,confirmedIndiaProfile:row.configured?row.profile:null,currentAnticoagulant:'None',isSwitching:'No',medications,medicationReconciliationStatus:'COMPLETE',doseCandidateReview:{candidate:null}}};
  const m=data.medicationDetails;m.interactionReview=analyzeNoacInteractions({anticoagulant:drug,medications,medicationReconciliationStatus:'COMPLETE',crcl:row.crcl,indication,regulatoryRegion:'India',indiaProduct:{profile:row.profile,currentLabelAndAuthorizationConfirmed:row.configured}});
  assert.equal(m.interactionReview.screeningStatus,row.screeningStatus??m.interactionReview.screeningStatus);
  const valid=await validate(data);assert.equal(valid.valid,true,JSON.stringify({row,valid}));accepted++;
  m.interactionReview.screeningCompleted=!m.interactionReview.screeningCompleted;const altered=await validate(data);assert.equal(altered.valid,false,JSON.stringify(row));rejected++;
 }
 return {accepted,rejected};
}
test('Historical 1440-case DDI ledger: authentic saved screens accepted, tampered screens rejected',async()=>{
 const {auditIndiaDdiCoverage}=await import('../../frontend/src/components/indiaTherapeuticAdjudication.mjs');
 const rows=auditIndiaDdiCoverage().rows;assert.equal(rows.length,1440);assert.deepEqual(await replay(rows),{accepted:1440,rejected:1440});
});
test('Expanded 2448-case route-scoped DDI ledger: authentic saved screens accepted, tampered screens rejected',async()=>{
 const {DDI_AUDIT_PROFILES,DDI_AUDIT_MEDICINES}=await import('../../frontend/src/components/indiaTherapeuticAdjudication.mjs');
 const meds=[...DDI_AUDIT_MEDICINES.filter(m=>m!=='synthetic-unclassified'),'diltiazem','quinidine','itraconazole','sertraline','duloxetine','ibuprofen','omeprazole','atenolol','famotidine','fondaparinux','dalteparin','heparin','ticagrelor','acenocoumarol','synthetic-unclassified'];
 const routes={enoxaparin:'Subcutaneous',fondaparinux:'Subcutaneous',dalteparin:'Subcutaneous',heparin:'Intravenous'};const rows=[];
 for(const p of DDI_AUDIT_PROFILES)for(const ingredient of meds)for(const crcl of [25,40,70])for(const indication of ['NVAF','DVT','PE'])rows.push({...p,ingredient,crcl,indication,route:routes[ingredient]||'Oral'});
 assert.equal(rows.length,2448);assert.deepEqual(await replay(rows),{accepted:2448,rejected:2448});
});
test('Rivaroxaban browser merged alert projection is reproducible; changes to display or original evidence are rejected',async()=>{
 const {mergeNoacAlerts}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 const {evaluateNoacDoseCandidate}=await import('../../frontend/src/components/noacDoseCandidateEngine.js');
 for(const [mode,profile] of [['exact','RIVAXA'],['bayer',undefined]]){
  const data=await record(mode,'Rivaroxaban',profile,['ketoconazole','rifampicin']);const m=data.medicationDetails;
  const rule=evaluateNoacDoseCandidate({drug:'Rivaroxaban',currentAnticoagulant:m.currentAnticoagulant,patient:{age:data.age,weight:data.weight,sex:data.sex},clinicalInfo:data.clinicalInfo,medicationHistory:{},laboratoryVitals:data.laboratoryVitals,medications:m.medications,region:'India',medicationReconciliationStatus:'COMPLETE',additionalSafety:{indiaProduct:profile?{profile,currentLabelAndAuthorizationConfirmed:true}:null}}).ruleReview;
  const flags=(rule?.flags||[]).filter(f=>['STRONG_PGP_CYP3A_INHIBITOR','STRONG_INDUCER'].includes(f.code)).flatMap(flag=>{const matched=m.medications.filter(med=>String(flag.message||'').toLowerCase().includes(med.name.toLowerCase()));return(matched.length?matched:[null]).map(med=>({...flag,medicine:med?.name||'',title:flag.code.replace(/_/g,' ').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),explanation:flag.message||'',action:'Verify the exact regional product information and obtain prescriber/pharmacist review. No automatic dose change is generated.'}));});
  m.interactionReview.alerts=mergeNoacAlerts(m.interactionReview.alerts,flags,m.medications);assert.ok(m.interactionReview.alerts.every(a=>a.sources?.length));assert.equal((await validate(data)).valid,true);
  const changed=structuredClone(data);changed.medicationDetails.interactionReview.alerts[0].clinicalSeverity='INFO';assert.equal((await validate(changed)).valid,false);
  m.interactionReview.alerts[0].sources=[];assert.equal((await validate(data)).valid,false);
 }
});

test('Versioned held DDI record rejects inconsistent creatinine units and patient measurements',async()=>{
 const d=await record('generic','Edoxaban');Object.assign(d.laboratoryVitals,{serumCreatinineRaw:'1',serumCreatinineUnit:'mg/dL'});assert.equal((await validate(d)).valid,true);
 for(const change of [x=>x.laboratoryVitals.serumCreatinineRaw='2',x=>x.laboratoryVitals.serumCreatinineUnit='µmol/L',x=>x.creatinine=2,x=>delete x.laboratoryVitals.serumCreatinineUnit]){const v=structuredClone(d);change(v);assert.equal((await validate(v)).valid,false);}
});

test('Indian recomputation refuses unsupported diagnoses and LVT numerical candidates',async()=>{const d=await record('generic','Edoxaban');for(const indication of ['HIP','KNEE','ACS','CAD','PAD','VTE','DVT_PE']){const v=structuredClone(d);v.clinicalInfo.indication=indication;assert.equal((await validate(v)).valid,false);}const l=structuredClone(d);l.clinicalInfo.indication='LVT';l.medicationDetails.doseCandidateReview.candidate={dose:'forged'};assert.equal((await validate(l)).valid,false);});

test('U99 synthetic prediction server independently verifies and rejects altered reference',async()=>{
 const {predictIndiaSyntheticReference99:predict}=await import('../../frontend/src/components/indiaReferencePrediction99.mjs');
 const input={...base,scope:'NVAF',crcl:72}; delete input.submittedMg;delete input.submittedFrequency;
 const observed=predict(input);assert.equal(observed.status,'SYNTHETIC_REFERENCE_CALCULATED');assert.equal(await verifySynthetic96({input,observed}),true);
 assert.equal(await verifySynthetic96({input,observed:{...observed,reference:{...observed.reference,doseMg:75}}}),false);
 assert.equal(await verifySynthetic96({input:{...input,syntheticOnly:false},observed}),false);
 assert.equal(await verifySynthetic96({input:{...input,patientId:'not allowed'},observed}),false);
});

test('Update106 management checklist is recomputed for all named and custom profiles when supplied',async()=>{
 for(const [mode,drug,profile] of profiles){const d=await record(mode,drug,profile,['ketoconazole','rifampicin','aspirin']);assert.equal((await validate(d)).valid,true);for(const mutate of [x=>x.actionable=true,x=>x.rows[0].actions=[],x=>x.rows[0].foreignReference=null,x=>x.combined=[]]){const altered=structuredClone(d);mutate(altered.medicationDetails.interactionReview.managementReview);if(JSON.stringify(altered)===JSON.stringify(d))continue;assert.equal((await validate(altered)).valid,false);}}
});

test('Update110 exact-product findings and PK directions are server-recomputed, not client assertions',async()=>{
 for(const [mode,drug,profile,ingredient] of [['exact','Apixaban','PFIZER_INDIA_PI','diltiazem'],['exact','Rivaroxaban','RIVAXA','erythromycin'],['dablexa','Dabigatran',null,'dronedarone'],['supexa','Edoxaban',null,'digoxin']]){
  const d=await record(mode,drug,profile,[ingredient]);
  const evidence=d.medicationDetails.interactionReview.managementReview.rows[0].productEvidence110;
  assert.ok(evidence);assert.equal((await validate(d)).valid,true);
  for(const modify of [r=>delete r.productEvidence110,r=>r.productEvidence110.actionable=true,r=>r.productEvidence110.source.url='https://example.invalid',r=>r.productEvidence110.observations=[{direction:'NOAC_ON_CO_MEDICINE',aucRatio:1,cmaxRatio:1}],r=>r.productEvidence110.disposition='CLEARED']){
   const x=structuredClone(d);modify(x.medicationDetails.interactionReview.managementReview.rows[0]);assert.equal((await validate(x)).valid,false);
  }
 }
});

test('Update111 exact AFOGATRAN and Bayer evidence is recomputed and not transferable across products',async()=>{
 for(const [mode,drug,name] of [['afogatran','Dabigatran','verapamil'],['bayer','Rivaroxaban','erythromycin']]){
  const d=await record(mode,drug,null,[name]);const row=d.medicationDetails.interactionReview.managementReview.rows[0];assert.ok(row.productEvidence110);assert.equal((await validate(d)).valid,true);
  for(const mutate of [r=>delete r.productEvidence110,r=>r.productEvidence110.source.revision='forged',r=>r.productEvidence110.source.sha256='forged',r=>r.productEvidence110.observations=[],r=>r.productEvidence110.disposition='CLEARED',r=>r.priority='VERIFY_REFERENCE']){
   const x=structuredClone(d);mutate(x.medicationDetails.interactionReview.managementReview.rows[0]);if(JSON.stringify(x)!==JSON.stringify(d))assert.equal((await validate(x)).valid,false);
  }
 }
});
