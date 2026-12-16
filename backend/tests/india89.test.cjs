const test=require('node:test'),assert=require('node:assert/strict');
const {verifySynthetic89}=require('../validation/india89.cjs');
const {validateIndiaCandidateRecomputation:validate}=require('../validation/indiaCandidateRecompute.cjs');
test('Recompute exact synthetic source, numbers, flags and result',async()=>{
 const path='../../frontend/src/components/';
 const {version,assessBayer89}=await import(path+'india89.mjs');
 const {BAYER_REVIEW_EXCLUSIONS}=await import(path+'indiaTherapeuticAdjudication.mjs');
 const input={version,digest:'e7b01d72cdb5441ecd8bb6041b765ebfe76dd6fbeb342b227864fe68d26c3cb8',scope:'NVAF',region:'INDIA',drug:'Rivaroxaban',product:'BAYER_XARELTO_INDIA',formulation:'TABLET',syntheticOnly:true,fullInsertReviewed:true,clinicalSafetyReviewed:true,age:68,weight:50,sex:'M',scr:1,crcl:50,renalStable:true,noDialysis:true,hepatic:'NORMAL',exclusions:Object.fromEntries(BAYER_REVIEW_EXCLUSIONS.map(x=>[x.key,false])),specialistRisksExcluded:true,medications:[],medicationReconciliation:'EMPTY_CONFIRMED',transition:'NONE',packStrength:20,withFood:true};
 const observed=assessBayer89(input);
 assert.equal(await verifySynthetic89({input,observed}),true);
 for(const extra of [{version:'88'},{digest:null},{crcl:51},{actionable:true},{medications:[{}]}])assert.equal(await verifySynthetic89({input:{...input,...extra},observed}),false);
 observed.reference.mg=15;assert.equal(await verifySynthetic89({input,observed}),false);
});
test('Manual Bayer DDI integrity and multiple medicines',async()=>{
 const {analyzeNoacInteractions}=await import('../../frontend/src/components/medicationInteractionChecker.js');
 const medications=['ketoconazole','sertraline'].map(name=>({name,route:'Oral',routeConfirmed:true}));
 const m={indiaPackMode:'bayer',noacUnderAssessment:'Rivaroxaban',medications,medicationReconciliationStatus:'COMPLETE'};
 const data={regulatoryRegion:'India',medicationDetails:m,laboratoryVitals:{crcl:40},clinicalInfo:{indication:'NVAF'}};
 m.interactionReview=analyzeNoacInteractions({...m,anticoagulant:m.noacUnderAssessment,crcl:40,regulatoryRegion:'India',indication:'NVAF',indiaProduct:{profile:'BAYER_XARELTO_INDIA'}});
 assert.ok(m.interactionReview.alerts.some(x=>x.code==='INDIA_COMBINED_INTERACTION_REVIEW'));
 assert.equal((await validate(data)).valid,true);
 m.interactionReview.alerts=[];assert.equal((await validate(data)).valid,false);
});
