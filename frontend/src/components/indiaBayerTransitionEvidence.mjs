// Synthetic comparison of submitted relative times only. Source: Bayer India
// Xarelto 15/20 mg PI, section 4.2, p.1. No dates, orders, bridging or VKA dose.
import { BAYER_XARELTO_SOURCES } from './indiaBayerXareltoReview.mjs';
export const BAYER_TRANSITION_TYPES=Object.freeze({LMWH_TO_XARELTO:'LMWH to Xarelto',UFH_TO_XARELTO:'Continuous IV UFH to Xarelto',XARELTO_TO_LMWH:'Xarelto to LMWH',XARELTO_TO_UFH:'Xarelto to continuous IV UFH',VKA_OVERLAP_INR:'Xarelto to VKA — submitted overlap INR timing',VKA_POST_STOP_INR:'Xarelto to VKA — submitted post-stop INR timing'});
export function compareBayerTransition(input={}){
 const result=(status,reason)=>({status,reason,source:BAYER_XARELTO_SOURCES.therapeutic,candidate:null,startTime:null,dose:null,frequency:null,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true});
 if(input.region!=='INDIA'||input.drug!=='Rivaroxaban'||input.product!=='BAYER_XARELTO_INDIA'||input.syntheticOnly!==true||input.sourceReviewed!==true||input.indicationConfirmed!==true||input.safetyReviewed!==true||!['NVAF','DVT'].includes(input.indication)||!Object.hasOwn(BAYER_TRANSITION_TYPES,input.type))return result('HELD','Exact Indian 15/20 mg source, synthetic scope and separate clinical review confirmations required.');
 const n=input.hours;if(typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>168)return result('HELD','Finite submitted relative hours within this synthetic comparison range required.');
 let match=false;
 switch(input.type){
 case 'LMWH_TO_XARELTO':match=input.scheduleVerified===true&&input.previousDrugVerified===true&&input.transitionPlanReviewed===true&&n>=0&&n<=2;break;
 case 'UFH_TO_XARELTO':match=input.continuousIvVerified===true&&input.previousDrugVerified===true&&input.transitionPlanReviewed===true&&n===0;break;
 case 'XARELTO_TO_LMWH':case 'XARELTO_TO_UFH':match=input.scheduleVerified===true&&input.xareltoStopped===true&&input.transitionPlanReviewed===true&&n===0;break;
 case 'VKA_OVERLAP_INR':match=input.concurrentVkaVerified===true&&input.preNextDoseVerified===true&&input.inrInterferenceReviewed===true&&n>=24;break;
 case 'VKA_POST_STOP_INR':match=input.xareltoStopped===true&&input.inrInterferenceReviewed===true&&n>=24;break;
 }
 return result(match?'DOCUMENTARY_TIMING_MATCH':'HELD',match?'Submitted timing matches the limited label field only. No therapeutic transition or INR interpretation is authorized.':'Timing or required source-specific confirmation is missing or inconsistent.');
}
