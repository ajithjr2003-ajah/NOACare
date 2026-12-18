import test from 'node:test';
import assert from 'node:assert/strict';
import {version,assessBayer89 as run} from './india89.mjs';
import {BAYER_REVIEW_EXCLUSIONS} from './indiaTherapeuticAdjudication.mjs';
import {BAYER_XARELTO_SOURCES as pi} from './indiaBayerXareltoReview.mjs';
import {INDIA_CARDIOVERSION_FIELDS} from './indiaCardioversionReview.mjs';
import {validIndiaPack} from './indiaIngredientReference.mjs';
import {bayerSignal} from './bayerInteraction89.mjs';
const base={version,digest:pi.therapeutic.sha256,scope:'NVAF',region:'INDIA',drug:'Rivaroxaban',product:'BAYER_XARELTO_INDIA',formulation:'TABLET',syntheticOnly:true,fullInsertReviewed:true,clinicalSafetyReviewed:true,age:68,weight:50,sex:'M',scr:1,crcl:50,renalStable:true,noDialysis:true,hepatic:'NORMAL',exclusions:Object.fromEntries(BAYER_REVIEW_EXCLUSIONS.map(x=>[x.key,false])),specialistRisksExcluded:true,medications:[],medicationReconciliation:'EMPTY_CONFIRMED',transition:'NONE',packStrength:20,withFood:true};
for(const [weight,mg] of [[29,null],[30,15],[49,15],[50,20],[51,20],[201,null]])test('Bayer renal boundary '+weight,()=>{
 const r=run({...base,weight,crcl:weight,packStrength:mg||15});
 assert.equal(r.reference?.mg??null,mg);assert.equal(r.candidate,null);assert.equal(r.actionable,false);
});
for(const [key,value] of Object.entries({region:'EU',product:'RIVAXA',version:'old',digest:'bad',age:17,hepatic:'B',specialistRisksExcluded:null,medications:[{}],sex:'F',scr:0,weight:49.99,transition:'',exclusions:{},withFood:false,syntheticOnly:false,submittedDose:15,formulation:'CAPSULE'}))test('Fail closed '+key,()=>assert.equal(run({...base,[key]:value}).status,'HELD'));
for(const [scope,day,mg] of [['DVT_INITIAL',21,15],['DVT_CONTINUATION',22,20]])test(scope,()=>{
 const i={...base,scope,day,packStrength:mg,beforeExtension:true};
 assert.equal(run(i).reference.mg,mg);assert.equal(run({...i,day:43-day}).reference,null);
});
for(const [scope,durationDays] of [['HIP',35],['KNEE',14]])test(scope,()=>{
 const i={...base,scope,digest:pi.orthopedic.sha256,packStrength:10,durationDays,electiveReplacement:true,hemostasis:true,firstDoseHours:6};
 assert.equal(run(i).reference.mg,10);assert.equal(run({...i,firstDoseHours:10.1}).reference,null);
});
const t=h=>'2026-12-10T'+h+':00';
for(const [transition,h] of [['VKA','09'],['LMWH','12'],['UFH','10']])test('Chronology '+transition,()=>{
 const i={...base,transition,last:t('07'),event:t(h),start:t('10'),schedule:true,transitionReviewed:true,continuous:true,stopped:true,preDose:true,inr:3};
 assert.equal(run(i).status,'TRANSITION_FIELDS_ONLY');assert.equal(run({...i,last:t('14')}).status,'HELD');
 assert.equal(run({...i,event:'2026-02-30T09:00'}).status,'HELD');
 if(transition==='VKA')for(const [scope,inr] of [['NVAF',3],['DVT_CONTINUATION',2.5]]){
  assert.equal(run({...i,scope,inr}).status,'TRANSITION_FIELDS_ONLY');assert.equal(run({...i,scope,inr:inr+.01}).status,'HELD');
 }
});
test('TEE and continuation gates',()=>{
 const cardio=Object.fromEntries(INDIA_CARDIOVERSION_FIELDS.map(([k])=>[k,'Yes']));
 const i={...base,scope:'CARDIOVERSION',cardio,cvMode:'CONTINUATION',untreated:false,adherence:true,procedure:t('14')};
 assert.equal(run(i).status,'PROCEDURAL_FIELDS_ONLY');
 const j={...i,cardio:{...cardio,indiaCardioTherapeuticHistory:'No'},cvMode:'INITIATION',untreated:true,first:t('10')};
 assert.equal(run(j).status,'PROCEDURAL_FIELDS_ONLY');assert.equal(run({...j,first:t('11')}).status,'HELD');
 assert.equal(run({...i,adherence:false}).status,'HELD');
});
test('Exact and route specific DDI',()=>{
 assert.equal(bayerSignal('sertraline XR','SYSTEMIC'),null);
 assert.equal(bayerSignal('sertraline','SYSTEMIC').code,'PLATELETS');
 assert.equal(bayerSignal('erythromycin','SYSTEMIC',40).severity,'high');
 assert.equal(bayerSignal('erythromycin','LOCAL',40).code,'ROUTE');
});
test('Brand ambiguity held',()=>{
 for(const brand of ['Dablexa','unknown 5 mg / 5 mg','unknown 5 mcg'])assert.equal(validIndiaPack({brand,mode:'other',ingredient:'apixaban',strength:'5',form:'tablet',identityConfirmed:true},'apixaban'),false);
});
import {indiaCardioversionReview} from './indiaCardioversionReview.mjs';
for(const drug of ['Apixaban','Rivaroxaban','Edoxaban','Dabigatran'])test(drug+' contradictory adherence',()=>{
 const c={...Object.fromEntries(INDIA_CARDIOVERSION_FIELDS.map(([k])=>[k,'Yes'])),indication:'NVAF',cardioversionRequested:'Yes',missedDoses:'Yes'};
 assert.equal(indiaCardioversionReview(c,drug).status,'HELD');
});
for(const scope of ['ACS','CAD','PAD'])test(scope+' requires exact co-therapy and never clears',()=>{
 const aspirin={ingredient:'aspirin',dailyMg:80,route:'Oral',identityConfirmed:true};
 const i={...base,scope,digest:pi.vascular.sha256,medications:[aspirin],medicationReconciliation:'COMPLETE',combinationReviewed:true,submittedDose:2.5,submittedFrequency:'BID',packStrength:2.5,asaMg:80,additionalAntiplatelet:'NONE',acsBiomarkers:true,stable:true,hoursSinceAdmission:24,parenteralEnded:true,noPriorStrokeTia:true,highIschemicRisk:true,strokeRestrictionsExcluded:true,symptomaticPad:true};
 assert.equal(run(i).status,'VASCULAR_FIELDS_ONLY');assert.equal(run(i).screeningCompleted,false);assert.equal(run(i).reference,null);
 for(const medications of [[],[aspirin,aspirin],[{...aspirin,dailyMg:81}],[{...aspirin,route:'Unknown'}]])assert.equal(run({...i,medications}).status,'HELD');
 const dual={...i,additionalAntiplatelet:'CLOPIDOGREL_75',medications:[aspirin,{...aspirin,ingredient:'clopidogrel',dailyMg:75}]};
 assert.equal(run(dual).status,scope==='ACS'?'VASCULAR_FIELDS_ONLY':'HELD');
});
