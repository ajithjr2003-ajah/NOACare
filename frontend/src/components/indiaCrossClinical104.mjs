// Cross-section clinical consistency only. Never calculates a dose or assigns a risk point.
import { classifyInteractionIngredient, canonicalInteractionIngredient } from './interactionKnowledgeBase.js';
import { canonicalSwitchAgent } from './switchingLabelCriteria.js';
const text = v => typeof v === 'string' ? v.trim() : '';
const known = new Set(['NONE','APIXABAN','RIVAROXABAN','DABIGATRAN','EDOXABAN','WARFARIN','UFH','LMWH','FONDAPARINUX','ACENOCOUMAROL']);
export function indiaCurrentAgent(value) {
 const n = text(canonicalSwitchAgent(value)).toUpperCase();
 return n === 'HEPARIN' ? 'UFH' : n;
}
export function indiaAnticoagulantHistoryConflict(clinical, recorded) {
 const a=indiaCurrentAgent(clinical?.currentAnticoagulant), b=indiaCurrentAgent(recorded);
 return known.has(a)&&known.has(b)&&a!==b;
}
const decimal = v => typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim())?Number(v):NaN;
const systemic = new Set(['oral','intravenous','intramuscular','subcutaneous','rectal']);
function confirmedIngredients(m) {
 if(!m||typeof m!=='object'||Array.isArray(m)||m.routeConfirmed!==true||!systemic.has(text(m.route).toLowerCase()))return [];
 if(m.ingredientResolutionStatus==='resolved'&&Array.isArray(m.ingredients)&&m.ingredients.length) {
  const names=m.ingredients.map(i=>text(typeof i==='string'?i:i?.name));
  if(names.some(n=>!n))return [];
  // Conflicting single-ingredient identities must not establish a positive score.
  if(names.length===1&&[m.genericName,m.activeIngredient,m.active_ingredient,m.ingredient].some(v=>text(v)&&canonicalInteractionIngredient(v)!==canonicalInteractionIngredient(names[0])))return [];
  return names;
 }
 if(m.source==='RxNorm'||m.rxnormId||m.ingredientResolutionStatus!=null&&m.ingredientResolutionStatus!=='resolved'||Array.isArray(m.ingredients)&&m.ingredients.length)return [];
 const names=[m.genericName,m.activeIngredient,m.active_ingredient,m.ingredient,m.name].map(text).filter(Boolean);
 return names.length&&names.every(n=>canonicalInteractionIngredient(n)===canonicalInteractionIngredient(names[0]))?[names[0]]:[];
}
// Positive findings contradict a negative attestation, but do not automatically
// change the score or label an unverified finding as a risk factor. Absence of a
// signal is not proof that the negative answer is correct.
export function indiaHasBledReconciliationIssues(clinical={},labs={},medication={}) {
 const issues=[];
 if(clinical.hasbledRenal==='No'&&(
  decimal(labs.serumCreatinine)>=200/88.4||
  ['INTERMITTENT_HEMODIALYSIS','PERITONEAL_DIALYSIS','CONTINUOUS_RENAL_REPLACEMENT'].includes(labs.renalReplacementStatus)))issues.push('Reconcile the negative HAS-BLED renal response with the recorded creatinine or renal replacement therapy.');
 const ratio=(a,b)=>decimal(a)>0&&decimal(b)>0?decimal(a)/decimal(b):NaN;
 if(clinical.hasbledLiver==='No'&&(labs.liverDisease==='Yes'||labs.cirrhosis==='Yes'||
  ratio(labs.bilirubin,labs.bilirubinUpperLimitNormal)>2&&[ratio(labs.ast,labs.astUpperLimitNormal),ratio(labs.alt,labs.altUpperLimitNormal),ratio(labs.alp,labs.alpUpperLimitNormal)].some(x=>x>3)))issues.push('Reconcile the negative HAS-BLED hepatic response with documented chronic liver disease or qualifying biochemical abnormalities.');
 if(clinical.hasbledBleeding==='No'&&(clinical.activeMajorBleeding==='Yes'||clinical.bleedingHistory==='Yes'||clinical.anemia==='Yes'))issues.push('Reconcile the negative HAS-BLED bleeding or predisposition response with the recorded bleeding or anaemia history.');
 if(clinical.hasbledDrugs==='No'&&medication.medicationReconciliationStatus==='COMPLETE'&&Array.isArray(medication.medications)){
  const names=medication.medications.flatMap(confirmedIngredients).filter(n=>{const c=classifyInteractionIngredient(n);return c.antiplatelets||c.nsaids;});
  if(names.length)issues.push('Reconcile the negative HAS-BLED drug response with the verified systemic antiplatelet or NSAID medicine list.');
 }
 return issues;
}
