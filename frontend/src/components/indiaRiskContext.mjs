// India risk context only. Never supplies a dose, switches therapy or authorizes treatment.
import { calculateCha2ds2vasc } from './clinicalRiskScores.js';
const yesNo = v => v === 'Yes' || v === 'No';
const incomplete = reason => ({score:null,status:'Incomplete',complete:false,components:null,reason});
export const INDIA_RISK_EVIDENCE = Object.freeze({
 af:'https://doi.org/10.1016/j.ihj.2015.10.380',
 currentAf:'https://doi.org/10.1093/eurheartj/ehae176',
 vte:'https://doi.org/10.25259/ANAMS_TFR_01_2024',
 vteBleed:'https://doi.org/10.1183/13993003.00280-2016',
 pe:'https://doi.org/10.1093/eurheartj/ehz405'
});
export function indiaAfStrokeRisk(form,age,sex){
 if(form?.indication!=='NVAF')return incomplete('AF stroke score is not applicable to this indication.');
 if(form.mechanicalValve!=='No'||form.rheumaticMitralStenosis!=='No')return incomplete('Confirm absence of a mechanical valve and moderate-to-severe mitral stenosis before interpreting the NVAF score.');
 return calculateCha2ds2vasc(form,age,sex);
}
export function indiaCancerConflict(form){return form?.activeCancer==='Yes'&&form?.indiaPeCancerHistory==='No';}
export function pePresentationBinding(age,sbp,heartRate,oxygen){
 const vals=[age,sbp,heartRate,oxygen].map(v=>typeof v==='number'?v:typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim())?Number(v):NaN);
 return vals.every(Number.isFinite)?JSON.stringify(vals):null;
}
export function indiaPeRisk(form,age,sbp,heartRate,oxygen){
 if(form?.indication!=='PE')return incomplete('sPESI is for acute PE.');
 if(form.indiaPePresentationConfirmed!=='Yes'||form.indiaPePresentationBinding!==pePresentationBinding(age,sbp,heartRate,oxygen))return incomplete('Confirm that the entered age, blood pressure, pulse and oxygen saturation are from the acute PE presentation, not follow-up measurements.');
 if(form.hestiaInstability==='Yes')return incomplete('Documented haemodynamic instability requires urgent clinical assessment; do not use sPESI to classify this patient as low risk.');
 if(indiaCancerConflict(form))return incomplete('Active cancer conflicts with a negative cancer history. Reconcile both entries.');
 if(!yesNo(form.indiaPeCancerHistory)||!yesNo(form.chronicCardiopulmonary)||!Number.isInteger(age)||age<18||age>120||!Number.isFinite(sbp)||sbp<50||sbp>300||!Number.isFinite(heartRate)||heartRate<=0||heartRate>300||!Number.isFinite(oxygen)||oxygen<=0||oxygen>100)return incomplete('Confirm cancer history, cardiopulmonary history and valid presentation measurements.');
 const components={ageOver80:age>80?1:0,cancer:form.indiaPeCancerHistory==='Yes'?1:0,chronicHeartFailureOrLungDisease:form.chronicCardiopulmonary==='Yes'?1:0,heartRateAtLeast110:heartRate>=110?1:0,systolicBPBelow100:sbp<100?1:0,oxygenSaturationBelow90:oxygen<90?1:0};
 const score=Object.values(components).reduce((a,b)=>a+b,0);
 return {score,status:score===0?'Low':'High',complete:true,components,interpretation:'Acute PE prognostic score only; not a discharge decision or anticoagulant dose rule.'};
}
// Baseline CG clearance, not a laboratory CKD-EPI eGFR. Below 30 is outside the scoped evidence.
export function indiaVteBaselineRenal(form){
 const raw=form?.indiaVteBaselineCrCl;
 if(typeof raw!=='string'||!/^\d+(?:\.\d+)?$/.test(raw.trim())||form.indiaVteBaselineCrClConfirmed!=='Yes')return null;
 const crcl=Number(raw);
 if(!Number.isFinite(crcl)||crcl<30||crcl>250)return null;
 return crcl<60?'Yes':'No';
}
export function indiaVteRiskContext(form,score){
 if(!['DVT','PE'].includes(form?.indication))return incomplete('VTE-BLEED is not applicable to this indication.');
 if(form.indication==='PE'&&indiaCancerConflict(form))return incomplete('Reconcile active cancer and cancer history.');
 // The primary validation endpoint was after day 30. Do not label a patient low risk during acute treatment based on this score.
 if(form.indiaVteStableAfter30Days!=='Yes'||!['Already on NOAC','Ongoing'].includes(form.treatmentStatus))return incomplete('VTE-BLEED interpretation requires confirmed ongoing stable anticoagulation after day 30, not a new start or transition.');
 if(!['Apixaban','Rivaroxaban','Dabigatran','Edoxaban','Warfarin'].includes(form.currentAnticoagulant))return incomplete('Confirm the ongoing oral anticoagulant.');
 if(form.activeMajorBleeding!=='No')return incomplete('Confirm absence of active major bleeding before this stable-treatment risk review.');
 if(indiaVteBaselineRenal(form)===null)return incomplete('Verify baseline Cockcroft–Gault CrCl (30–250 mL/min); use separate specialist assessment outside the supported scope.');
 if(!score?.complete)return incomplete('Complete all applicable VTE-BLEED inputs.');
 return {...score,interpretation:'Risk identification during stable anticoagulation after day 30; not a dose adjustment or stopping rule.'};
}
