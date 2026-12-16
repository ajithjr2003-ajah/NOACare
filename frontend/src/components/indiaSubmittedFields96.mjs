// Synthetic review only. Never used by the prescribing candidate gate.
// Numeric comparisons of submitted fictional fields, not a generated regimen.
import {calculateCockcroftGault} from './cockcroftGault.mjs';
const DABLEXA='DABLEXA', SUPEXA='SUPEXA_OD_INDIA_PI';
const sources=Object.freeze({
 [DABLEXA]:Object.freeze({url:'https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf',revision:'4.0, 20 February 2024',section:'4.1–4.4, pp. 1–4'}),
 [SUPEXA]:Object.freeze({url:'https://www.zuventus.com/products/supexa-od-30-tablets',revision:'Public manufacturer page; controlled revision unresolved',section:'4.1–4.4'})
});
export const INDIA96_SCOPES=Object.freeze({
 [DABLEXA]:Object.freeze(['NVAF','VTE_AFTER_LEAD_IN','VTE_RECURRENCE','HIP_INITIAL','HIP_CONTINUATION','VKA_TO_DABLEXA','DABLEXA_TO_VKA','LMWH_TO_DABLEXA','UFH_TO_DABLEXA','DABLEXA_TO_LMWH','DABLEXA_TO_UFH','DABLEXA_POST_STOP_INR']),
 [SUPEXA]:Object.freeze(['NVAF','VTE_AFTER_LEAD_IN','VTE_RECURRENCE','TEE_CARDIOVERSION'])
});
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const matched=(i,mg,freq)=>i.submittedMg===mg&&i.submittedFrequency===freq;
const vte=i=>['DVT','PE'].includes(i.indication);
export function compareIndiaSubmittedFields96(i={}){
 const source=Object.hasOwn(sources,i?.product)?sources[i.product]:null;
 const out=(status,reason)=>({status,reason,source,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,clinicalRelease:'NOT_AUTHORIZED',candidate:null,dose:null,frequency:null,startTime:null,stopTime:null});
 const held=reason=>out('HELD',reason);
 if(!source||i.region!=='INDIA'||i.syntheticOnly!==true||i.sourceReviewed!==true||i.safetyReviewed!==true||i.indicationConfirmed!==true||!INDIA96_SCOPES[i.product].includes(i.scope))return held('Exact product, fictional review, evidence and indication confirmation required.');
 if(i.drug!==(i.product===DABLEXA?'Dabigatran':'Edoxaban'))return held('Product and ingredient do not match.');
 if(i.medicationReconciliation!=='EMPTY_CONFIRMED'||!Array.isArray(i.otherMedicines)||i.otherMedicines.length!==0||i.renalStable!==true||i.noDialysis!==true||i.hepaticNormal!==true)return held('Resolve renal, hepatic and other medication fields; interaction combinations are excluded from this comparison.');
 if(!Number.isInteger(i.age)||!finite(i.age,18,74)||!finite(i.weight,50,150)||!finite(i.scr,0.1,5))return held('Fictional comparison limited to ages 18–74, weight 50–150 kg and valid creatinine.');
 const crcl=calculateCockcroftGault({ageYears:i.age,weightKg:i.weight,sex:i.sex,creatinineMgDl:i.scr});
 if(!finite(crcl,i.product===DABLEXA?50:30,i.product===DABLEXA?150:80)||i.crcl!==crcl)return held('Reproduce unrounded clearance within the conservative comparison range. Conflicted or out-of-scope renal cases remain held.');
 if(i.activeBleeding!==false||i.majorBleedingLesion!==false||i.otherContraindications!==false)return held('Explicit negative bleeding and contraindication findings are required.');
 let match=false;
 if(i.product===DABLEXA){
  switch(i.scope){
   case 'NVAF': match=i.indication==='NVAF'&&i.noConcurrentAnticoagulant===true&&matched(i,150,'BID');break;
   case 'VTE_AFTER_LEAD_IN': match=vte(i)&&i.noConcurrentAnticoagulant===true&&i.leadInVerified===true&&Number.isInteger(i.leadInDays)&&finite(i.leadInDays,5,10)&&matched(i,150,'BID');break;
   case 'VTE_RECURRENCE': match=vte(i)&&i.noConcurrentAnticoagulant===true&&i.previousTreatmentVerified===true&&matched(i,150,'BID');break;
   case 'HIP_INITIAL': match=i.indication==='HIP'&&i.noConcurrentAnticoagulant===true&&i.hemostasis===true&&i.neuraxialReview===true&&finite(i.hours,1,4)&&matched(i,110,'ONCE');break;
   case 'HIP_CONTINUATION': match=i.indication==='HIP'&&i.noConcurrentAnticoagulant===true&&i.hemostasis===true&&i.neuraxialReview===true&&i.initialRegimenVerified===true&&Number.isInteger(i.durationDays)&&finite(i.durationDays,28,35)&&matched(i,220,'OD');break;
   default:
    if(!['NVAF','DVT','PE'].includes(i.indication)||i.transitionReviewed!==true||i.sourceScheduleVerified!==true||i.monitoringReviewed!==true)return held('Separate fictional transition, source schedule and monitoring review required.');
    if(vte(i)&&['VKA_TO_DABLEXA','LMWH_TO_DABLEXA','UFH_TO_DABLEXA'].includes(i.scope)&&i.vtePhaseReviewed!==true)return held('Verify VTE treatment phase and lead-in separately.');
    switch(i.scope){
     case 'VKA_TO_DABLEXA':match=i.sourceStopped===true&&i.inrChronologyVerified===true&&finite(i.inr,0.1,20)&&i.inr<2;break;
     case 'DABLEXA_TO_VKA':match=crcl>50&&i.overlapReviewed===true&&i.hours===72;break; // exactly 50 held due to overlapping source intervals
     case 'LMWH_TO_DABLEXA':match=i.sourceStopped===true&&finite(i.hours,0,2);break;
     case 'UFH_TO_DABLEXA':match=i.sourceStopped===true&&i.continuousIv===true&&i.hours===0;break;
     case 'DABLEXA_TO_LMWH':case 'DABLEXA_TO_UFH':match=i.sourceStopped===true&&i.hours===12;break;
     case 'DABLEXA_POST_STOP_INR':match=i.sourceStopped===true&&i.inrChronologyVerified===true&&finite(i.hours,48,168);break;
    }
  }
 }else{
  if(i.scope==='TEE_CARDIOVERSION'){
   match=i.indication==='NVAF'&&i.noConcurrentAnticoagulant===true&&i.untreatedVerified===true&&i.teeNegative===true&&i.adherenceVerified===true&&i.procedurePlanReviewed===true&&finite(i.hours,2,12);
  }else{
   const phase=i.scope==='NVAF'?i.indication==='NVAF':vte(i)&&(i.scope==='VTE_AFTER_LEAD_IN'?i.leadInVerified===true&&Number.isInteger(i.leadInDays)&&finite(i.leadInDays,5,365):i.previousTreatmentVerified===true);
   match=phase&&i.noConcurrentAnticoagulant===true&&matched(i,crcl<=50||i.weight<=60?30:60,'OD');
  }
 }
 return match?out('SYNTHETIC_FIELDS_MATCH','Submitted fictional fields match this limited document comparison. Product authorization, clinical eligibility, interactions and treatment plan remain unresolved.'):held('Submitted fictional fields do not establish the scoped document comparison. No alternative dose or transition is generated.');
}
