import {calculateCockcroftGault} from './cockcroftGault.mjs';
import {BAYER_XARELTO_SOURCES as sources,BAYER_XARELTO_SCOPES as scopes,reviewBayerXareltoPlan,bayerXareltoEvidence,reviewBayerXareltoCriterion} from './indiaBayerXareltoReview.mjs';
import {BAYER_REVIEW_EXCLUSIONS} from './indiaTherapeuticAdjudication.mjs';
import {indiaCardioversionReview} from './indiaCardioversionReview.mjs';
import {compareBayerTransition} from './indiaBayerTransitionEvidence.mjs';

export const version='IN-XARELTO-89.1';
const phases={
 NVAF:['While stroke or systemic embolism risk persists','With food'],
 DVT_INITIAL:['Days 1–21','With food'],
 DVT_CONTINUATION:['From day 22 until reassessment for extended prevention','With food'],
 HIP:['35 days','With or without food'],
 KNEE:['14 days','With or without food']
};
const held=(...issues)=>({issues,status:'HELD',reference:null,candidate:null,actionable:false,requiresClinicianApproval:true,procedureAuthorized:false,startTime:null});
const time=value=>{
 if(typeof value!=='string'||!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(value))return NaN;
 const t=Date.parse(value+'Z');
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,16)===value?t:NaN;
};
// All timestamps use the same India local clock. Only elapsed intervals are used.
export function assessBayer89(i={}){
 const s=i?.scope;
 if(typeof s!=='string'||!Object.hasOwn(scopes,s)||i.region!=='INDIA'||i.product!=='BAYER_XARELTO_INDIA'||i.drug!=='Rivaroxaban'||i.syntheticOnly!==true||i.version!==version||i.digest!==sources[scopes[s]].sha256||i.formulation!=='TABLET'||i.fullInsertReviewed!==true||i.clinicalSafetyReviewed!==true)return held('Verify product, formulation, insert revision and synthetic review scope.');
 const renal=calculateCockcroftGault({ageYears:i.age,weightKg:i.weight,sex:i.sex,creatinineMgDl:i.scr});
 if(!Number.isInteger(i.age)||!Number.isFinite(i.weight)||!Number.isFinite(i.scr)||!renal||renal<30||renal>200||i.crcl!==renal||i.noDialysis!==true||i.renalStable!==true||i.hepatic!=='NORMAL')return held('Confirm normal hepatic assessment and reproduce stable adult CrCl 30–200 from raw values. Other cases require specialist review.');
 const missing=BAYER_REVIEW_EXCLUSIONS.filter(({key})=>i.exclusions?.[key]!==false);
 if(missing.length||i.specialistRisksExcluded!==true)return held('Resolve specialist risks and all exclusions.',...missing.map(x=>x.label));
 if(['ACS','CAD','PAD'].includes(s)){
  if(i.transition!=='NONE'||i.medicationReconciliation!=='COMPLETE'||!Array.isArray(i.medications)||i.combinationReviewed!==true)return held('Verify all antiplatelets and other medicines independently.');
  const expected=i.additionalAntiplatelet==='NONE'?['aspirin']:s==='ACS'&&i.additionalAntiplatelet==='CLOPIDOGREL_75'?['aspirin','clopidogrel']:[];
  if(!expected.length||expected.length!==i.medications.length||!expected.every(name=>i.medications.some(m=>m?.ingredient===name&&m.route==='Oral'&&m.identityConfirmed===true&&m.dailyMg===(name==='aspirin'?i.asaMg:75))))return held('Unverified agent, dose, route, duplicate or additional medication.');
  const check=reviewBayerXareltoPlan(i);
  if(check.status!=='DOCUMENTARY_FIELDS_MATCH')return held(...check.issues);
  return {...held('Additive bleeding risk persists. Independent antiplatelet, duration and monitoring review required.'),status:'VASCULAR_FIELDS_ONLY',screeningCompleted:false};
 }
 if(!Array.isArray(i.medications)||i.medications.length||i.medicationReconciliation!=='EMPTY_CONFIRMED')return held('Independent medication review required. No combination clearance.');
 if(s==='CARDIOVERSION'){
  const review=indiaCardioversionReview({...i.cardio,cardioversionRequested:'Yes',indication:'NVAF'},i.drug);
  if(!Number.isFinite(time(i.procedure))||review.status!=='DOCUMENTARY_ONLY'||i.adherence!==true||i.transition!=='NONE'||i.packStrength!==(renal<50?15:20)||i.withFood!==true)return held(...review.issues,'Verify adherence, NVAF presentation, food and separate transition status.');
  if(i.cvMode==='INITIATION'&&i.cardio.indiaCardioTherapeuticHistory==='No'&&i.cardio.indiaCardioToeNegative==='Yes'&&i.ongoing!==true&&i.untreated===true){
   const hours=(time(i.procedure)-time(i.first))/3600000;
   if(!(hours>=4))return held('Verify valid TEE initiation chronology and minimum interval.');
  }else if(i.cvMode!=='CONTINUATION'||i.cardio.indiaCardioTherapeuticHistory!=='Yes'||i.untreated!==false)return held('Verify initiation or uninterrupted continuation history.');
  return {...held('Specialist procedural decision required.'),status:'PROCEDURAL_FIELDS_ONLY',path:i.cvMode};
 }
 if(!Object.hasOwn(phases,s))return held('Combination or indication requires separate adjudication.');
 if(i.transition!=='NONE'){
  if(!['NVAF','DVT_INITIAL','DVT_CONTINUATION'].includes(s)||i.transitionReviewed!==true||i.withFood!==true||i.packStrength!==(s==='DVT_INITIAL'||(s==='NVAF'&&renal<50)?15:20))return held('Check indication, strength and previous regimen.');
  const last=time(i.last),start=time(i.start),event=time(i.event);
  const indication=s==='NVAF'?'NVAF':'DVT';
  let match=false;
  if(i.transition==='VKA'&&last<=event&&event<=start&&i.preDose===true&&i.stopped===true){
   match=reviewBayerXareltoCriterion({...i,type:'VKA_TO_XARELTO',value:i.inr,indication,sourceReviewed:true,preXareltoInrVerified:true,vkaStopped:true}).status==='DOCUMENTARY_CRITERION_MATCH';
  }else if(['LMWH','UFH'].includes(i.transition)&&last<start&&last<event&&i.schedule===true&&i.stopped===true){
   match=compareBayerTransition({...i,indication,type:i.transition+'_TO_XARELTO',sourceReviewed:true,indicationConfirmed:true,safetyReviewed:true,hours:(event-start)/3600000,scheduleVerified:true,previousDrugVerified:true,continuousIvVerified:i.continuous,transitionPlanReviewed:true}).status==='DOCUMENTARY_TIMING_MATCH';
  }
  return match?{...held('Review monitoring, INR validity, overlap and full chronology separately.'),status:'TRANSITION_FIELDS_ONLY'}:held('Unverified transition, INR or inconsistent time sequence.');
 }
 if(s==='DVT_CONTINUATION'&&i.beforeExtension!==true)return held('Confirm continuation phase before extended prevention review.');
 const mg=s==='NVAF'?(renal<50?15:20):s==='DVT_INITIAL'?15:s==='DVT_CONTINUATION'?20:10;
 const frequency=s==='DVT_INITIAL'?'BID':'OD';
 if((i.submittedDose!=null&&i.submittedDose!==mg)||(i.submittedFrequency&&i.submittedFrequency!==frequency))return held('Submitted regimen differs from the reference. Review independently.');
 const check=reviewBayerXareltoPlan({...i,submittedDose:mg,submittedFrequency:frequency});
 if(check.status!=='DOCUMENTARY_FIELDS_MATCH')return held(...check.issues);
 const [duration,administration]=phases[s];
 return {...held('Independent review required. Synthetic reference only.'),status:'SYNTHETIC_REFERENCE_ONLY',reference:{mg,frequency,duration,administration,scope:s,crcl:renal,source:bayerXareltoEvidence(i.region,i.drug,s).source,version}};
}
