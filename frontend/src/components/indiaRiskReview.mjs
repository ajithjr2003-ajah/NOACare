// Review-only recalculation from saved raw assessment fields; never a treatment or dose rule.
import {indiaAnticoagulantHistoryConflict, indiaCurrentAgent, indiaHasBledReconciliationIssues} from './indiaCrossClinical104.mjs';
import {calculateHasBled, calculateCha2ds2va} from './clinicalRiskScores.js';
import {indiaAfStrokeRisk,indiaVteBaselineRenal,indiaVteRiskContext,indiaPeRisk} from './indiaRiskContext.mjs';
export const INDIA_RISK_VERSION = 'IN-RISK-112.1';
// ESC 2024 Table 10 uses definitions that are not identical to the legacy shared fields.
export const INDIA_ESC_VA_FIELDS = Object.freeze([
 ['indiaEscHeartFailure','ESC: clinical heart failure or asymptomatic LVEF ≤40%'],
 ['indiaEscHypertension','ESC: repeated resting BP >140/90 mmHg or current antihypertensive treatment'],
 ['indiaEscVascularDisease','ESC: documented coronary, peripheral or complex aortic vascular disease']
].map(([key,label])=>Object.freeze({key,label})));
export function indiaEscVaReview(clinical={},age) {
 if(clinical.indication!=='NVAF'||clinical.mechanicalValve!=='No'||clinical.rheumaticMitralStenosis!=='No')return hold('Confirm NVAF valve status before interpreting the score.');
 if(clinical.hasbledStroke==='Yes'&&clinical.strokeHistory==='No')return hold('Reconcile previous stroke and thromboembolism history.');
 if(!INDIA_ESC_VA_FIELDS.every(({key})=>yesNo(clinical[key])))return hold('Record the separate ESC 2024 heart failure, hypertension and vascular disease definitions; older responses cannot automatically be reused.');
 return calculateCha2ds2va({...clinical,heartFailure:clinical.indiaEscHeartFailure,hypertension:clinical.indiaEscHypertension,vascularDisease:clinical.indiaEscVascularDisease},age);
}
const sources = {
 cha2ds2vasc: {title:'Indian consensus AF, section 2',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC4688441/'},
 cha2ds2va: {title:'2024 ESC AF, section 6.1 and Table 10',url:'https://doi.org/10.1093/eurheartj/ehae176'},
 hasbled: {title:'Pisters et al., CHEST 2010, score definitions',url:'https://doi.org/10.1378/chest.10-0134'},
 vteBleed: {title:'Klok et al., 2016, stable VTE anticoagulation',url:'https://pubmed.ncbi.nlm.nih.gov/27471209/'},
 spesi: {title:'2019 ESC PE guidelines, Table 7; 2026 AHA/ACC acute PE guideline, Table 6',url:'https://doi.org/10.1093/eurheartj/ehz405'}
};
const modifiable = {
 uncontrolledHypertension:'Review and manage elevated blood pressure.',
 labileINR:'Review warfarin time in therapeutic range and INR stability.',
 antiplateletOrNSAID:'Reconcile antiplatelets and NSAIDs with the prescriber.',
 excessiveAlcohol:'Discuss alcohol use and modifiable bleeding risk.',
 maleWithUncontrolledHypertension:'Review baseline blood pressure and its current management.',
 anemia:'Investigate anemia and address reversible causes.'
};
const hold=reason=>({score:null,complete:false,status:'Incomplete',reason,components:null});
const number=(v)=>typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim())?Number(v):NaN;
const present=v=>v!==undefined&&v!==null&&v!=='';
const yesNo=v=>v==='Yes'||v==='No';
const bpValid=v=>Number.isFinite(v)&&v>=50&&v<=300;
const same=(a,b)=>a?.complete===true&&b?.complete===true&&a.score===b.score&&Object.keys(b.components||{}).length===Object.keys(a.components||{}).length&&Object.entries(b.components||{}).every(([k,v])=>a.components?.[k]===v);
export function indiaRiskReview(patient={},clinical={},labs={},medication={}){
 const age=number(patient.age), rawSex=String(patient.sex??'').trim().toLowerCase();
 const sex=({m:'male',male:'male',f:'female',female:'female'})[rawSex]||'unknown';
 const baselineBP=number(patient.sbp), latestBP=number(labs.systolic);
 const rows=[];
 const strokeConflict=clinical.hasbledStroke==='Yes'&&clinical.strokeHistory==='No';
 const anticoagulantConflict=present(medication.currentAnticoagulant)&&(indiaAnticoagulantHistoryConflict(clinical,medication.currentAnticoagulant)||indiaCurrentAgent(medication.currentAnticoagulant)!==indiaCurrentAgent(clinical.currentAnticoagulant));
 const add=(key,label,result,context)=>rows.push({
  key,label,result,context,source:sources[key],
  guidance:result.complete&&key==='cha2ds2va'
   ? result.score>=2?'ESC threshold of 2 or more for recommending anticoagulation is met. Confirm independent eligibility.'
     : result.score===1?'ESC threshold for considering anticoagulation is met. Review individual factors.'
     : 'ESC score threshold for considering anticoagulation is not met. Review other clinical indications.'
   : null,
  modifiableFactors:Object.entries(result.components||{}).filter(([component,points])=>points>0&&Object.hasOwn(modifiable,component)).map(([component])=>modifiable[component]),
  recordedMatches:same(clinical.assessments?.[key],result)
 });
 if(clinical.indication==='NVAF'){
  const stroke=strokeConflict?hold('Reconcile previous stroke and thromboembolism history.'):indiaAfStrokeRisk(clinical,age,sex);
  add('cha2ds2vasc','CHA₂DS₂-VASc',stroke,'AF stroke-risk stratification; not a patient-specific annual probability or prescribing order.');
  const useLatest=present(labs.systolic), bp=useLatest?latestBP:baselineBP;
  const invalidBP=(useLatest||present(patient.sbp))&&!bpValid(bp);
  const reconciliationIssues=indiaHasBledReconciliationIssues(clinical,labs,medication);
  // A definite previous stroke cannot coexist with a negative stroke/TIA/systemic embolism history.
  // The reverse is not necessarily contradictory (TIA/systemic embolism without stroke).
  const bleed=(clinical.activeMajorBleeding==='Yes'||labs.activeBleeding==='Yes')?hold('Active bleeding requires clinical assessment rather than a reassuring risk score.'):anticoagulantConflict?hold('Reconcile current anticoagulant in Steps 2 and 4.'):strokeConflict?hold('Reconcile previous stroke and thromboembolism history.'):invalidBP?hold('Latest recorded systolic BP is invalid; repeat measurement entry.'):reconciliationIssues.length?hold(reconciliationIssues.join(' ')):calculateHasBled(clinical,age,bp);
  add('hasbled','HAS-BLED',bleed,`${useLatest?'Latest Step 3 systolic BP':present(patient.sbp)?'Step 1 systolic BP':'Documented manual hypertension response'}; identify modifiable bleeding factors, never automatically reduce or withhold anticoagulation.`);
  const va=indiaEscVaReview(clinical,age);
  add('cha2ds2va','CHA₂DS₂-VA',va,'2024 ESC AF guideline interpretation without a sex point. Clinical eligibility requires separate review.');
 }else if(['DVT','PE'].includes(clinical.indication)){
  // VTE-BLEED uses baseline values, not the most recent follow-up BP.
  const renal=indiaVteBaselineRenal(clinical);
  const maleBP=sex!=='male'||bpValid(baselineBP)||(!present(patient.sbp)&&yesNo(clinical.uncontrolledHypertension));
  let vte=hold('Confirm baseline BP if applicable, age, sex, renal function, cancer, anemia and bleeding history.');
  if(Number.isInteger(age)&&age>=18&&age<=120&&['male','female'].includes(sex)&&maleBP&&renal!==null&&['activeCancer','anemia','bleedingHistory'].every(k=>yesNo(clinical[k]))){
   const components={activeCancer:clinical.activeCancer==='Yes'?2:0,maleWithUncontrolledHypertension:sex==='male'&&(bpValid(baselineBP)?baselineBP>=140:clinical.uncontrolledHypertension==='Yes')?1:0,anemia:clinical.anemia==='Yes'?1.5:0,historyOfBleeding:clinical.bleedingHistory==='Yes'?1.5:0,age60OrOlder:age>=60?1.5:0,renalDysfunction:renal==='Yes'?1.5:0};
   const score=Object.values(components).reduce((a,b)=>a+b,0);
   vte={score,status:score>=2?'High':'Low',complete:true,components};
  }
  add('vteBleed','VTE-BLEED',anticoagulantConflict?hold('Reconcile current anticoagulant in Steps 2 and 4.'):(labs.activeBleeding==='Yes'?hold('Active bleeding requires clinical assessment rather than stable VTE scoring.'):indiaVteRiskContext(clinical,vte)),'Stable anticoagulation after day 30 only; baseline inputs, not a stopping or dosing rule.');
  if(clinical.indication==='PE'){
   const hr=number(patient.heartRate),oxygen=number(clinical.oxygenSaturation);
   const pe=hr>300?hold('Confirm valid presentation heart rate.'):indiaPeRisk(clinical,age,baselineBP,hr,oxygen);
   add('spesi','sPESI',pe,'Presentation measurements only; PE prognosis, not a bleeding score or discharge authorization.');
  }
 }
 return rows;
}

export function buildIndiaRiskSnapshot(data) {
 if(typeof data?.regulatoryRegion!=='string'||data.regulatoryRegion.trim()!=='India')return null;
 const patient=Object.fromEntries(['age','sex','sbp','heartRate'].map(key=>[key,data[key]]));
 const rows=indiaRiskReview(patient,data.clinicalInfo??{},data.laboratoryVitals??{},data.medicationDetails??{});
 return {version:INDIA_RISK_VERSION,rows,actionable:false};
}
