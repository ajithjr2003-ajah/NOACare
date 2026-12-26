// Documentary maintenance review, not a prescription, dose change, or proof of label authorization.
// The caller still applies all shared dose/interaction/renal checks before computing a reference.
import { studiedNvafMaintenancePairReferenceApplicable, studiedEdoxabanReducedPairApplicable } from './indiaIngredientEvidenceConsensus.mjs';
const products=Object.freeze({
 dabigatran:Object.freeze({mode:'afogatran',strengths:Object.freeze([110,150]),frequency:'Twice daily',source:'AFOGATRAN February 2026, section 4.2 (renal assessment before and during treatment)',url:'https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf'}),
 edoxaban:Object.freeze({mode:'supexa',strengths:Object.freeze([30,60]),frequency:'Once daily',source:'Supexa OD public PI, sections 4.2 and 4.4 (renal impairment and monitoring)',url:'https://www.zuventus.com/products/supexa-od-30-tablets'})
});
const norm=v=>typeof v==='string'?v.trim().toLowerCase():'';
function doseNumber(v){if(typeof v!=='string'||!/^\d{2,3}(?:\s*mg)?$/i.test(v.trim()))return null;return Number(v.trim().replace(/\s*mg$/i,''));}
const none=(...values)=>values.every(v=>v==='No');
export function indiaMaintenanceContext(input,pack,confirmed,studiedPairConfirmed=false,reducedPairConfirmed=false){
 const drug=norm(input?.drug),spec=Object.hasOwn(products,drug)?products[drug]:null,c=input?.clinicalInfo??{},l=input?.laboratoryVitals??{},s=input?.additionalSafety??{};
 const reject=reason=>({eligible:false,reason});
 if(!spec||!['india','in'].includes(norm(input?.region))||c.indication!=='NVAF'||input.isSwitching!=='No'||norm(input.currentAnticoagulant)!==drug||norm(c.currentAnticoagulant)!==drug||c.treatmentStatus!=='Already on NOAC')return reject('Confirm ongoing same-drug adult NVAF treatment, with no switch or contradictory history.');
 const ingredientOnly=['edoxaban','dabigatran'].includes(drug)&&pack?.mode==='ingredient'&&pack.ingredientOnlyConfirmed===true&&norm(pack.ingredient)===drug&&pack.identityConfirmed!==true&&[pack.brand,pack.strength,pack.form].every(v=>v==null||v==='');
 if(confirmed!==true||(!ingredientOnly&&(pack?.mode!==spec.mode||pack.identityConfirmed!==true)))return reject('Separately confirm the existing regimen and complete maintenance review. An ingredient-only comparison does not verify the actual brand, pack or dose deliverability.');
 const current=doseNumber(input.currentDose);
 if(!spec.strengths.includes(current)||(!ingredientOnly&&String(current)!==pack.strength)||input.currentFrequency!==spec.frequency)return reject('The submitted dose, frequency or unit strength is outside this narrow single-unit maintenance comparison. Verify the actual regimen with the prescriber.');
 if(c.cardioversionRequested!=='No'||!none(c.activeMajorBleeding,c.bleedingHistory,c.anemia,l.activeBleeding)||[c.majorBleedingLesion,s.majorBleedingLesion].some(v=>v!==undefined&&v!=='No'))return reject('Explicitly exclude procedural treatment, current bleeding, prior bleeding, anaemia and any reported or unresolved major bleeding lesion.');
 const sbp=input.patient?.sbp;if(!['number','string'].includes(typeof sbp)||!/^\d+(?:\.\d+)?$/.test(String(sbp).trim())||Number(sbp)<100||Number(sbp)>160)return reject('Document current blood pressure within this conservative comparison scope.');
 const studiedPair=ingredientOnly&&reducedPairConfirmed===true&&studiedEdoxabanReducedPairApplicable(input,'ingredient')==='MAINTENANCE_NVAF'?'digoxin':ingredientOnly&&studiedPairConfirmed===true?studiedNvafMaintenancePairReferenceApplicable(input,'ingredient'):null;
 if(!studiedPair&&(input.medicationReconciliationStatus!=='EMPTY_CONFIRMED'||!Array.isArray(input.medications)||input.medications.length!==0))return reject('The narrow maintenance comparison excludes unreviewed concomitant medicines; use the separate interaction review.');
 return {eligible:true,currentMg:current,frequency:spec.frequency,drug,ingredientOnly,...(studiedPair?{studiedPair}:{})};
}
export function compareIndiaMaintenanceReference(context,reference,patient,labs){
 if(context?.eligible!==true||!Object.hasOwn(products,context.drug)||!reference)return null;
 const spec=products[context.drug],expected=doseNumber(reference.dose);
 if(!spec.strengths.includes(context.currentMg)||context.frequency!==spec.frequency||!spec.strengths.includes(expected)||reference.frequency!==spec.frequency)return null;
 // Ingredient-wide Dablexa overlap has no independently executable lower option.
 if(context.ingredientOnly===true&&context.drug==='dabigatran'&&expected!==150)return null;
 const matches=context.currentMg===expected;
 const notes=['Reassess renal function if deterioration is suspected, including dehydration, hypovolaemia or changes in medicines. Verify the current controlled Indian label and clinician follow-up.'];
 if(context.drug==='dabigatran'&&(Number(patient?.age)>75||Number(labs?.crcl)<=80))notes.push('The public label calls for at least annual renal assessment in older patients and those with mild to moderate renal impairment, with earlier review when clinically indicated.');
 if(context.ingredientOnly===true&&context.drug==='dabigatran')notes.push('Abbott Dablexa and Torrent AFOGATRAN share the standard reference but differ on individualized lower-dose provisions. A discrepancy is not evidence of an incorrect prescription; review the original indication, dose-selection rationale and exact product.');
 if(context.ingredientOnly===true)notes.push('Comparison uses the clinician-confirmed submitted active-ingredient regimen only. No actual product, pack strength, dose deliverability or continued treatment is authorized.');
 if(context.drug==='edoxaban'&&context.ingredientOnly===true&&reference.ruleId==='IN_SUPEXA_NVAF_PRESERVED_RENAL_MAINTENANCE_REFERENCE')notes.push('Higher renal clearance may reduce edoxaban efficacy in NVAF. Confirm individual thromboembolic and bleeding risk, alternatives and renal monitoring with the prescriber. A discrepancy is not a dose-change instruction.');
 if(context.studiedPair)notes.push('The single documented '+context.studiedPair+' pair requires independent clinical review and monitoring. Pharmacokinetic observations do not establish DDI clearance or continued treatment authorization.');
 if(context.drug==='edoxaban')notes.push('Reassess Cockcroft–Gault clearance when clinically indicated. Conflicting elderly and interaction provisions remain excluded.');
 return {status:matches?'REFERENCE_FIELDS_MATCH_REVIEW_REQUIRED':'REFERENCE_DISCREPANCY_REVIEW_REQUIRED',submittedDoseMg:context.currentMg,submittedFrequency:context.frequency,referenceDoseMg:expected,referenceFrequency:spec.frequency,source:context.ingredientOnly===true&&context.drug==='dabigatran'?'Abbott Dablexa v4.0 §4.2 (standard reference)':spec.source,url:context.ingredientOnly===true&&context.drug==='dabigatran'?'https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf':spec.url,...(context.ingredientOnly===true&&context.drug==='dabigatran'?{supportingSource:{name:spec.source,url:spec.url}}:{}),monitoringReview:notes,actionable:false,automatedPrescribing:false,actualProductAuthorized:false,requiresClinicianApproval:true,candidate:null};
}
