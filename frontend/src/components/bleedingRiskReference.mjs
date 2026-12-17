import { calculateHasBled, calculateCha2ds2vasc } from './clinicalRiskScores.js';
import { indiaRiskReview } from './indiaRiskReview.mjs';

export const ANTICOAGULANTS = Object.freeze(['Apixaban','Rivaroxaban','Dabigatran','Edoxaban','Warfarin']);
export const STROKE_FIELDS = Object.freeze([
 ['heartFailure','Heart failure / LV dysfunction','Confirm clinical heart failure or documented left ventricular dysfunction.'],
 ['hypertension','Hypertension','History of hypertension or antihypertensive treatment; not just current BP.'],
 ['diabetes','Diabetes mellitus','Confirmed diabetes mellitus.'],
 ['strokeHistory','Prior stroke, TIA or systemic arterial thromboembolism','Count once; prior DVT or PE alone is not this criterion.'],
 ['vascularDisease','Vascular disease','Clinician-confirmed qualifying vascular disease for CHA₂DS₂-VASc, e.g. prior myocardial infarction, peripheral arterial disease or aortic plaque.']
]);
export const HAS_FIELDS = Object.freeze([
 ['hasbledRenal','Abnormal renal function','Clinician-confirmed chronic dialysis, renal transplant or serum creatinine meeting the original HAS-BLED criterion (≥200 µmol/L).'],
 ['hasbledLiver','Abnormal liver function','Cirrhosis or significant biochemical hepatic dysfunction: bilirubin >2× ULN with AST, ALT or ALP >3× ULN.'],
 ['hasbledStroke','Previous stroke','Prior ischemic or hemorrhagic stroke.'],
 ['hasbledBleeding','Bleeding history or predisposition','Prior bleeding or a recognized bleeding predisposition, including anemia.'],
 ['hasbledDrugs','Antiplatelet or NSAID use','Concomitant antiplatelet or NSAID therapy.'],
 ['hasbledAlcohol','Excess alcohol','Clinician-confirmed original HAS-BLED alcohol criterion (at least 8 drinks per week); definitions differ across guideline versions.'],
 ['hasbledLabileINR','Labile INR (warfarin only)','Unstable/high INR or time in therapeutic range below 60%.']
]);
export const VTE_FIELDS = Object.freeze([
 ['activeCancer','Active cancer','Cancer diagnosed or treated within 6 months before VTE, or recently recurrent/progressive cancer; exclude basal/squamous skin cancer.'],
 ['anemia','Baseline anemia','Hemoglobin below 13 g/dL in males or below 12 g/dL in females.'],
 ['bleedingHistory','History of bleeding','Prior major or clinically relevant non-major bleeding, rectal bleeding, frequent epistaxis or hematuria.']
]);
export const COMPONENT_NAMES = Object.freeze({heartFailure:"Heart failure / LV dysfunction",hypertension:"Hypertension",age75OrOlder:"Age ≥75 years",diabetes:"Diabetes mellitus",strokeTIAThromboembolism:"Prior stroke / TIA / systemic embolism",vascularDisease:"Vascular disease",age65To74:"Age 65–74 years",femaleSex:"Female sex category",uncontrolledHypertension:'Systolic BP >160 mmHg',abnormalRenalFunction:'Abnormal renal function',abnormalLiverFunction:'Abnormal liver function',previousStroke:'Previous stroke',bleedingHistoryOrPredisposition:'Bleeding history or predisposition',labileINR:'Labile INR (warfarin only)',ageOver65:'Age >65 years',antiplateletOrNSAID:'Antiplatelet or NSAID use',excessiveAlcohol:'Excess alcohol',activeCancer:'Active cancer',maleWithUncontrolledHypertension:'Male with baseline SBP ≥140 mmHg',anemia:'Baseline anemia',historyOfBleeding:'History of bleeding',age60OrOlder:'Age ≥60 years',renalDysfunction:'Baseline CrCl 30 to <60 mL/min'});
export const SOURCES = Object.freeze({stroke:[["2023 ACC/AHA/ACCP/HRS AF guideline – stroke risk assessment","https://doi.org/10.1016/j.jacc.2023.08.017"],["2024 ESC AF guideline – separate CHA₂DS₂-VA approach","https://doi.org/10.1093/eurheartj/ehae176"]],hasbled:[['Pisters et al. Original HAS-BLED (2010)','https://pubmed.ncbi.nlm.nih.gov/20299623/'],['2020 ESC AF guideline – component definitions','https://doi.org/10.1093/eurheartj/ehaa612'],['2024 ESC AF guideline – bleeding risk management','https://doi.org/10.1093/eurheartj/ehae176']],vte:[['Klok et al. Original VTE-BLEED (2016)','https://pubmed.ncbi.nlm.nih.gov/27471209/'],['XALIA validation – Table I','https://pmc.ncbi.nlm.nih.gov/articles/PMC6283241/']]});
const hold = (reason, urgent=false)=>({complete:false,score:null,components:null,status:'Incomplete',reason,urgent,actionable:false});
const num = v => typeof v==='string' && /^\d+(?:\.\d+)?$/.test(v.trim()) ? Number(v) : NaN;
const yn = v => v==='Yes'||v==='No';
const bpValid = v => Number.isFinite(v)&&v>=50&&v<=300;
// Standalone VTE form completeness: no inference of negative/normal values.
export function vteInputIssues(form={}) {
 const issues=[];
 const add=(field,message)=>issues.push({field,message});
 if(form.activeBleeding==='Yes') { add('activeBleeding','Active bleeding requires clinical assessment rather than scoring.'); return issues; }
 if(form.activeBleeding!=='No')add('activeBleeding','Confirm whether active bleeding is present.');
 if(!['DVT','PE'].includes(form.indication))add('indication','Select DVT or PE.');
 if(form.indiaVteStableAfter30Days!=='Yes')add('indiaVteStableAfter30Days','Confirm stable anticoagulation after day 30; acute or early VTE is outside scope.');
 if(!ANTICOAGULANTS.includes(form.currentAnticoagulant))add('currentAnticoagulant','Select the current oral anticoagulant.');
 const age=num(form.age);
 if(!Number.isInteger(age)||age<18||age>120)add('age','Enter age (18–120 years, whole years).');
 if(!['male','female'].includes(form.sex))add('sex','Select Male or Female for the original score definition.');
 if(form.sex==='male'&&!bpValid(num(form.sbp)))add('sbp','Enter baseline systolic BP (50–300 mmHg).');
 const crcl=num(form.indiaVteBaselineCrCl);
 if(!Number.isFinite(crcl)||crcl<30||crcl>250)add('indiaVteBaselineCrCl','Enter baseline Cockcroft–Gault CrCl (30–250 mL/min); outside this range requires review.');
 if(form.indiaVteBaselineCrClConfirmed!=='Yes')add('indiaVteBaselineCrClConfirmed','Confirm baseline Cockcroft–Gault clearance is verified.');
 for(const [key,label] of VTE_FIELDS)if(!yn(form[key]))add(key,`Confirm ${label.toLowerCase()} (Yes or No).`);
 return issues;
}
export function assessBleedingReference(form={}) {
 if(!form||typeof form!=='object')return hold('Complete the score inputs.');
 if(form.method==='stroke'){
  if(form.afConfirmed!=='Yes')return hold('Confirm adult atrial fibrillation. This score is not a general stroke or VTE calculator.');
  const age=num(form.age);
  if(!Number.isInteger(age)||age<18||age>120)return hold('Enter a valid adult age (18–120 years).');
  if(!['male','female'].includes(form.sex))return hold('Confirm the sex category used by CHA₂DS₂-VASc.');
  if(!STROKE_FIELDS.every(([key])=>yn(form[key])))return hold('Confirm all five clinical factors. Unknown is not zero.');
  const r=calculateCha2ds2vasc(form,age,form.sex);
  if(!r.complete)return hold('Incomplete CHA₂DS₂-VASc assessment.');
  // Deliberately do not expose the engine treatment-threshold status in this reference module.
  return {complete:true,score:r.score,components:r.components,nonSexScore:r.nonSexScore,maximum:9,method:'stroke',status:r.nonSexScore>=2?'High':r.nonSexScore===1?'Moderate':'Low',actionable:false};
 }
 if(form.method==='vte') {
  const issues=vteInputIssues(form);
  if(issues.length)return {...hold(form.activeBleeding==='Yes'?'Active bleeding requires prompt clinical assessment; severe or uncontrolled bleeding requires emergency evaluation. Do not use a risk score to triage active bleeding.':'Complete or review the listed VTE-BLEED fields.',form.activeBleeding==='Yes'),issues};
 }
 if(form.activeBleeding==='Yes')return hold('Active bleeding requires prompt clinical assessment; severe or uncontrolled bleeding requires emergency evaluation. Do not use a risk score to triage active bleeding.',true);
 if(form.activeBleeding!=='No')return hold('Confirm whether active bleeding is present.');
 const age=num(form.age);
 if(!Number.isInteger(age)||age<18||age>120)return hold('Enter a valid adult age (18–120 years).');
 if(!ANTICOAGULANTS.includes(form.currentAnticoagulant))return hold('Confirm the current oral anticoagulant.');
 if(form.method==='hasbled'){
  if(form.afConfirmed!=='Yes')return hold('HAS-BLED is restricted here to confirmed adult atrial fibrillation on oral anticoagulation.');
  const sbp=num(form.sbp);
  if(!bpValid(sbp))return hold('Enter a valid measured systolic BP (50–300 mmHg).');
  if(!HAS_FIELDS.filter(([key])=>key!=='hasbledLabileINR'||form.currentAnticoagulant==='Warfarin').every(([key])=>yn(form[key])))return hold('Confirm every applicable HAS-BLED factor. Unknown is not zero.');
  const result=calculateHasBled(form,age,sbp);
  if(!result.complete)return hold('Incomplete HAS-BLED assessment.');
  return {...result,method:'hasbled',maximum:form.currentAnticoagulant==='Warfarin'?9:8,actionable:false};
 }
 if(form.method!=='vte')return hold('Select a supported score.');
 if(!['DVT','PE'].includes(form.indication)||form.indiaVteStableAfter30Days!=='Yes')return hold('Confirm DVT or PE and stable anticoagulation after day 30.');
 if(!['male','female'].includes(form.sex))return hold('Confirm the sex category used in the original score.');
 const sbp=num(form.sbp), crcl=num(form.indiaVteBaselineCrCl);
 if(form.sex==='male'&&!bpValid(sbp))return hold('Enter valid baseline systolic BP.');
 if(form.indiaVteBaselineCrClConfirmed!=='Yes'||!Number.isFinite(crcl)||crcl<30||crcl>250)return hold('Confirm baseline Cockcroft–Gault CrCl within the supported 30–250 mL/min range; outside this range needs separate review.');
 if(!VTE_FIELDS.every(([key])=>yn(form[key])))return hold('Confirm cancer, anemia and bleeding history. Unknown is not zero.');
 const clinical={...form,treatmentStatus:'Ongoing',activeMajorBleeding:form.activeBleeding,indiaPeCancerHistory:form.activeCancer==='Yes'?'Yes':undefined};
 const row=indiaRiskReview({age,sex:form.sex,sbp:form.sex==='male'?sbp:undefined},clinical).find(r=>r.key==='vteBleed');
 if(!row?.result.complete)return hold(row?.result.reason||'Incomplete VTE-BLEED assessment.');
 return {...row.result,method:'vte',maximum:9,actionable:false};
}
