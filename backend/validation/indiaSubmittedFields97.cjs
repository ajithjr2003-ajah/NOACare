'use strict';
// Stateless synthetic-only comparison of submitted fields. Never saves a patient record.
const {isDeepStrictEqual}=require('node:util');
const allowed=new Set(('region product drug scope age weight scr sex crcl submittedMg submittedFrequency leadInDays durationDays hours inr indication syntheticOnly sourceReviewed safetyReviewed indicationConfirmed renalStable noDialysis hepaticNormal medicationReconciliation otherMedicines activeBleeding majorBleedingLesion otherContraindications noConcurrentAnticoagulant leadInVerified previousTreatmentVerified hemostasis neuraxialReview initialRegimenVerified transitionReviewed sourceScheduleVerified monitoringReviewed sourceStopped inrChronologyVerified overlapReviewed continuousIv vtePhaseReviewed untreatedVerified teeNegative adherenceVerified procedurePlanReviewed treatmentDay nvafEligibilityVerified stableVteVerified sixMonthsCompleted extendedTherapyVerified highRecurrenceRisk foreignReferenceReviewed individualBleedingRiskReviewed').split(' '));
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
async function verifySynthetic96(body){
 if(!plain(body)||Object.keys(body).sort().join()!=='input,observed'||!plain(body.input)||!plain(body.observed))return false;
 const input=body.input;
 if(input.syntheticOnly!==true||Object.keys(input).some(k=>!allowed.has(k))||Object.entries(input).some(([k,v])=>k==='otherMedicines'?(!Array.isArray(v)||v.length!==0):!(v===null||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v))||(typeof v==='string'&&v.length<=80))))return false;
 if(body.observed.status==='SYNTHETIC_INTERNATIONAL_COMPARISON'){
  const {compareIndiaInternational102}=await import('../../frontend/src/components/indiaInternationalComparison102.mjs');
  const comparison=compareIndiaInternational102(input);
  return comparison.status==='SYNTHETIC_INTERNATIONAL_COMPARISON'&&isDeepStrictEqual(comparison,body.observed);
 }
 if(body.observed.status==='SYNTHETIC_REFERENCE_CALCULATED'){
  const {predictIndiaSyntheticReference99}=await import('../../frontend/src/components/indiaReferencePrediction99.mjs');
  const prediction=predictIndiaSyntheticReference99(input);
  return prediction.status==='SYNTHETIC_REFERENCE_CALCULATED'&&isDeepStrictEqual(prediction,body.observed);
 }
 const {compareIndiaSubmittedFields96}=await import('../../frontend/src/components/indiaSubmittedFields96.mjs');
 const result=compareIndiaSubmittedFields96(input);
 return result.status==='SYNTHETIC_FIELDS_MATCH'&&isDeepStrictEqual(result,body.observed);
}
module.exports={verifySynthetic96};
