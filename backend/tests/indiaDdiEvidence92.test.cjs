const test=require('node:test'),assert=require('node:assert/strict');
const {validateIndiaCandidateRecomputation:validate}=require('../validation/indiaCandidateRecompute.cjs');
const {indiaProductSelectionIssue}=require('../validation/indiaProductSelection.cjs');
async function record(){
 const {analyzeNoacInteractions}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 const medications=[{name:'dronedarone',route:'Oral',routeConfirmed:true},{name:'verapamil',route:'Oral',routeConfirmed:true}];
 const m={indiaPackMode:'dablexa',noacUnderAssessment:'Dabigatran',medications,medicationReconciliationStatus:'COMPLETE',confirmedIndiaProfile:null,doseCandidateReview:{candidate:null}};
 const d={regulatoryRegion:'India',medicationDetails:m,laboratoryVitals:{crcl:40},clinicalInfo:{indication:'NVAF'}};
 m.interactionReview=analyzeNoacInteractions({...m,anticoagulant:'Dabigatran',crcl:40,regulatoryRegion:'India',indication:'NVAF',indiaProduct:{profile:'DABLEXA'}});
 return d;
}
test('Dablexa documentary mode reproduces cited held review',async()=>{const d=await record();assert.equal(d.medicationDetails.interactionReview.screeningCompleted,false);assert.equal((await validate(d)).valid,true);});
test('Dablexa altered evidence, route or product is rejected',async()=>{for(const change of [m=>m.interactionReview.alerts=[],m=>m.medications[0].route='Topical',m=>m.interactionReview.screeningCompleted=true,m=>m.noacUnderAssessment='Edoxaban']){const d=await record();change(d.medicationDetails);assert.equal((await validate(d)).valid,false);}});
test('Dablexa manual mode cannot accept a dose or confirmed foreign product',async()=>{for(const m of [{doseCandidateReview:{candidate:{dose:'forged'}}},{confirmedIndiaProfile:'PFIZER_INDIA_PI'},{noacUnderAssessment:'Rivaroxaban'}])assert.ok(indiaProductSelectionIssue({...{indiaPackMode:'dablexa',noacUnderAssessment:'Dabigatran'},...m}));const front=await import('../../frontend/src/components/indiaProductSelection.mjs');assert.equal(front.indiaProductSelectionIssue({indiaPackMode:'dablexa',noacUnderAssessment:'Dabigatran'}),null);});
for(const [mode,drug,profile] of [['sanoxaban','Apixaban','SANOXABAN_DOCUMENT_ONLY'],['pradaxa','Dabigatran','PRADAXA'],['afogatran','Dabigatran','AFOGATRAN'],['supexa','Edoxaban','SUPEXA_OD_INDIA_PI']])test('Named documentary profile recomputation: '+profile,async()=>{
 const front=await import('../../frontend/src/components/indiaProductSelection.mjs');
 const back=require('../validation/indiaProductSelection.cjs');
 const expected={profile,currentLabelAndAuthorizationConfirmed:false};
 assert.deepEqual(front.indiaDocumentaryProduct(mode,drug),expected);assert.deepEqual(back.indiaDocumentaryProduct(mode,drug),expected);
 const {analyzeNoacInteractions}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 const medications=[{name:'amiodarone',route:'Oral',routeConfirmed:true}];
 const m={indiaPackMode:mode,noacUnderAssessment:drug,medications,medicationReconciliationStatus:'COMPLETE',confirmedIndiaProfile:null,doseCandidateReview:{candidate:null}};
 const data={regulatoryRegion:'India',clinicalInfo:{indication:'NVAF'},laboratoryVitals:{crcl:40},medicationDetails:m};
 m.interactionReview=analyzeNoacInteractions({anticoagulant:drug,medications,medicationReconciliationStatus:'COMPLETE',crcl:40,indication:'NVAF',regulatoryRegion:'India',indiaProduct:expected});
 assert.equal(m.interactionReview.screeningCompleted,false);assert.equal((await validate(data)).valid,true);
 m.interactionReview.ruleVersion='forged';assert.equal((await validate(data)).valid,false);
 assert.ok(back.indiaProductSelectionIssue({...m,noacUnderAssessment:'None'}));assert.ok(back.indiaProductSelectionIssue({...m,doseCandidateReview:{candidate:{dose:'forged'}}}));
});
for(const [name,code] of [['digoxin','INDIA93_SUPEXA_DIGOXIN'],['naproxen','INDIA93_SUPEXA_NSAID'],['aspirin','INDIA93_SUPEXA_ASPIRIN']])test('Supexa new evidence is server recomputed: '+name,async()=>{
 const {analyzeNoacInteractions}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 const medications=[{name,route:'Oral',routeConfirmed:true}];const m={indiaPackMode:'supexa',noacUnderAssessment:'Edoxaban',medications,medicationReconciliationStatus:'COMPLETE',confirmedIndiaProfile:null,doseCandidateReview:{candidate:null}};
 const data={regulatoryRegion:'India',clinicalInfo:{indication:'NVAF'},laboratoryVitals:{crcl:40},medicationDetails:m};
 m.interactionReview=analyzeNoacInteractions({anticoagulant:'Edoxaban',medications,medicationReconciliationStatus:'COMPLETE',crcl:40,indication:'NVAF',regulatoryRegion:'India',indiaProduct:{profile:'SUPEXA_OD_INDIA_PI'}});
 assert.ok(m.interactionReview.alerts.some(a=>a.code===code));assert.equal((await validate(data)).valid,true);m.interactionReview.alerts=m.interactionReview.alerts.filter(a=>a.code!==code);assert.equal((await validate(data)).valid,false);
});
test('Update94 supporting evidence is recomputed and cannot be forged',async()=>{
 const d=await record();const r=d.medicationDetails.interactionReview;
 assert.equal((await validate(d)).valid,true);
 const a=r.alerts.find(a=>a.code.startsWith('INDIA94_'));assert.ok(a);a.supportingEvidenceDisposition='CLEARED';assert.equal((await validate(d)).valid,false);
});
