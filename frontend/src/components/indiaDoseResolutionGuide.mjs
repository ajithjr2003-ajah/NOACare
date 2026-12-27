import { classifyRenalContext } from '../clinicalRules/advancedRenalReview.js';
import { hepaticAssessmentIssue } from './childPughCalculator.mjs';
import { doseCorrectionRoute } from './doseCorrectionNavigation.mjs';
import { renalMeasurementAgrees } from './renalMeasurement.mjs';
// Presentation/readiness only. Never returns a candidate, patient dose, frequency,
// authorization, or instructions to start, stop or switch treatment.
const norm=v=>typeof v==='string'?v.trim().toUpperCase():'';
const number=v=>['number','string'].includes(typeof v)&&/^\d+(?:\.\d+)?$/.test(String(v).trim())&&Number.isFinite(Number(v))?Number(v):NaN;
const positive=v=>number(v)>0;
const source=(name,url)=>Object.freeze({name,url});
const sources=Object.freeze({
 APIXABAN:Object.freeze([source('Pfizer India Eliquis, LPDELI042025, §4.2','https://labeling.pfizer.com/ShowLabeling.aspx?id=14028'),source('Torrent India Apixator, §4.2','https://www.torrentpharma.com/pi/storage/Upload/PI_Sheet/3113.pdf')]),
 RIVAROXABAN:Object.freeze([source('Abbott India Rivaxa v5.0, §§4.1–4.5','https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf'),source('Torrent India Rovor, §4.2','https://www.torrentpharma.com/assets/ROVOR_PI_clean_b25aa49979.pdf')]),
 DABIGATRAN:Object.freeze([source('Abbott India Dablexa v4.0, §§4.1–4.5','https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf'),source('Torrent India AFOGATRAN, §4.2','https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf')]),
 EDOXABAN:Object.freeze([source('Zuventus India Supexa OD, §§4.1–4.5','https://www.zuventus.com/products/supexa-od-15-tablets'),source('Zuventus Supexa OD patient leaflet','https://www.zuventus.com/sites/default/files/2025-05/Supexa%20OD%20tablet%20PIL.pdf')])
});
// Fixed label summaries, not selected from any patient's measurements. Retain
// discordant and specialist provisions as review topics, never calculated doses.
const library=Object.freeze({
 APIXABAN:{NVAF:[
  'Pfizer PI: 5 mg twice daily is the usual adult NVAF regimen. The 2.5 mg twice-daily criterion requires at least two of age ≥80, weight ≤60 kg, serum creatinine ≥1.5 mg/dL. Severe renal instructions differ across Indian labels; review separately.'
 ],VTE:[
  'Pfizer PI: acute DVT/PE treatment uses 10 mg twice daily during days 1–7, then 5 mg twice daily. The 2.5 mg twice-daily recurrence-prevention regimen is a separate indication after six completed months of treatment, when indicated.'
 ]},
 RIVAROXABAN:{NVAF:[
  'Rivaxa PI: usual NVAF regimen 20 mg once daily; moderate renal impairment (CrCl 30 to below 50 mL/min) 15 mg once daily. The precise renal boundary and severe renal instructions need separate source review.'
 ],VTE:[
  'Rivaxa/Rovor posology describes 15 mg twice daily for the first 21 days, then 20 mg once daily for continued DVT treatment. Moderate renal continuation requires individual bleeding and recurrence assessment; the lower PK-based regimen is not selected here.',
  'Extended prevention is a distinct decision after at least six completed months. Product-specific authorization and recurrence risk must be verified. Indian acute PE indication wording differs across sources; no acute-PE patient regimen is inferred.'
 ]},
 DABIGATRAN:{NVAF:[
  'Dablexa PI: 150 mg twice daily in the standard CrCl above 30 mL/min reference. AFOGATRAN describes individualized 150 mg or 110 mg twice-daily options in older or moderate renal impairment cases. Lower-dose, severe-renal and interacting-medicine instructions differ and require independent review.'
 ],VTE:[
  'Dablexa PI: 150 mg twice daily in the standard CrCl above 30 mL/min reference after a documented 5–10 day parenteral course; recurrence prevention follows prior treatment. AFOGATRAN individualized options and exact indication wording require review. No reduced regimen or transition is selected here.'
 ]},
 EDOXABAN:{NVAF:[
  'Supexa OD PI lists 60 mg once daily in the usual NVAF pathway and 30 mg once daily with specified reduction factors (renal impairment, low weight, or named P-gp inhibitors). Elderly instructions, high clearance, interacting inhibitors and severe renal contexts require separate review.'
 ],VTE:[
  'Supexa OD PI lists 60 mg once daily after at least five days of therapeutic parenteral treatment, or 30 mg once daily with applicable label reduction factors. Reduction factors are not stacked. Review treatment duration, renal function, interactions and prior course.'
 ]}
});
const no=v=>v==='No';
const validAge=v=>Number.isInteger(number(v))&&number(v)>=18&&number(v)<=120;
const knownSex=v=>['MALE','M','FEMALE','F'].includes(norm(v));
const rawValid=l=>positive(l.serumCreatinineRaw)&&['mg/dL','µmol/L','umol/L','μmol/L'].includes(l.serumCreatinineUnit);
const validPhase=c=>['TREATMENT','INITIAL','CONTINUATION','EXTENDED'].includes(norm(c.treatmentPhase));
const hasOwn=(o,k)=>Object.hasOwn(o,k);
export function indiaDoseResolutionGuide({region,drug,indication,patient={},clinicalInfo={},laboratoryVitals={},medication={},outcome}={}){
 const key=norm(drug),ind=norm(indication);
 if(!['INDIA','IN'].includes(norm(region))||!hasOwn(sources,key)||!['NVAF','DVT','PE'].includes(ind))return null;
 const p=patient??{},c=clinicalInfo??{},l=laboratoryVitals??{},m=medication??{},s=m.additionalSafety??m;
 const tasks=[];
 const add=(section,message,target,review=false)=>tasks.push({section,message,target,kind:review?'CLINICAL_REVIEW':'VERIFY_INFORMATION'});
 const adult=validAge(p.age);
 if(!adult)add('Patient Details','Confirm age from the record; children need specialist dosing review.','age',Number.isFinite(number(p.age))&&number(p.age)<18);
 if(!knownSex(p.sex)||!positive(p.weight))add('Patient Details','Confirm sex used for renal estimation and measured body weight.','body');
 if(!rawValid(l)||!positive(l.serumCreatinine)||!positive(l.crcl)||!renalMeasurementAgrees(p,l))add('Laboratory & Vitals','Enter serum creatinine with its unit and verify calculated Cockcroft–Gault clearance.','creatinine');
 const renalContext=classifyRenalContext(l);
 if(renalContext.conflict)add('Laboratory & Vitals','Recorded dialysis answers disagree. Verify the actual renal replacement modality and retain the accurate clinical findings.','renal',true);
 else if(l.renalFunctionStability!=='STABLE'||l.renalReplacementStatus!=='NONE'||!renalContext.verifiedNonDialysis)add('Laboratory & Vitals','Verify renal stability and dialysis status; actual instability or dialysis requires specialist review.','renal',l.renalFunctionStability==='UNSTABLE'||Boolean(l.renalReplacementStatus&& !['NONE','UNKNOWN'].includes(l.renalReplacementStatus)));
 const hepaticIssue=hepaticAssessmentIssue(l);
 if(hepaticIssue)add('Laboratory & Vitals',hepaticIssue.message,'childPugh',true);
 const hepaticComplete=[l.alt,l.ast,l.bilirubin,l.altUpperLimitNormal,l.astUpperLimitNormal,l.bilirubinUpperLimitNormal].every(positive);
 const hepaticElevated=hepaticComplete&&[[l.alt,l.altUpperLimitNormal],[l.ast,l.astUpperLimitNormal],[l.bilirubin,l.bilirubinUpperLimitNormal]].some(([value,limit])=>number(value)>number(limit));
 if(!hepaticComplete||!no(l.liverDisease)||!no(l.cirrhosis)||hepaticElevated)add('Laboratory & Vitals',hepaticElevated?'Recorded hepatic results exceed their supplied reference limits. Obtain clinician review; do not replace accurate results.':'Verify hepatic results and liver disease status.','liver',hepaticElevated||l.liverDisease==='Yes'||l.cirrhosis==='Yes');
 if(hepaticComplete&&(hepaticElevated||l.liverDisease==='Yes'||l.cirrhosis==='Yes')){
  const hepaticLabel={
   APIXABAN:'Pfizer India Eliquis §4.2: mild or moderate hepatic impairment requires caution; severe impairment is not recommended. Trial exclusion thresholds included AST/ALT above twice ULN or bilirubin at least 1.5 times ULN.',
   RIVAROXABAN:'Rivaxa §4.3 excludes hepatic disease with coagulopathy and clinically relevant bleeding risk, including cirrhosis with Child–Pugh B or C. Review the actual diagnosis and product.',
   DABIGATRAN:'Dablexa §§4.3–4.4 excludes liver disease expected to affect survival; experience is limited with liver enzymes above twice ULN. Review the actual hepatic diagnosis.',
   EDOXABAN:'Supexa OD §§4.2–4.4 requires caution in mild/moderate hepatic impairment and does not recommend severe impairment. Coagulopathy with clinically relevant bleeding risk is contraindicated; trial enzyme and bilirubin exclusions also require review.'
  };
  add('Laboratory & Vitals',hepaticLabel[key]+' No patient dose is determined by this label summary.','liver',true);
 }
 if(positive(l.crcl)&&number(l.crcl)<30)add('Laboratory & Vitals','Recorded clearance is outside this limited documentary guide. Obtain individual renal and product-label review; retain the measured value.','creatinine',true);
 if(!no(s.hepaticCoagulopathy))add('Medication Details','Verify hepatic coagulopathy; a positive finding requires clinician review.','coagulopathy',s.hepaticCoagulopathy==='Yes');
 for(const [value,section,message,target] of [
  [c.activeMajorBleeding,'Clinical Information','Verify active major bleeding; a positive finding requires urgent clinician review.','clinicalBleeding'],
  [c.majorBleedingLesion,'Clinical Information','Verify significant major-bleeding lesion status.','lesion'],
  [c.bleedingHistory,'Clinical Information','Confirm documented bleeding history.','priorBleeding'],
  [c.anemia,'Clinical Information','Confirm anaemia status using the clinical record.','anemia'],
  [l.activeBleeding,'Laboratory & Vitals','Verify current bleeding status; a positive finding requires urgent clinician review.','laboratoryBleeding']
 ])if(!no(value))add(section,message,target,value==='Yes');
 if(![c.mechanicalValve,c.rheumaticMitralStenosis,c.antiphospholipidSyndrome].every(no)||(!['MALE','M'].includes(norm(p.sex))&&!no(c.pregnancy))||c.pregnancy==='Yes')add('Clinical Information','Verify valve/APS status and pregnancy precautions.','valveAps',[c.mechanicalValve,c.rheumaticMitralStenosis,c.antiphospholipidSyndrome,c.pregnancy].includes('Yes'));
 if(![s.severeHypersensitivity,s.triplePositiveAPS,s.breastfeeding].every(no))add('Medication Details','Verify hypersensitivity, triple-positive APS and breastfeeding precautions.','safety',[s.severeHypersensitivity,s.triplePositiveAPS,s.breastfeeding].includes('Yes'));
 if(norm(c.indication)!==ind)add('Clinical Information','Reconcile the clinical indication with the selected assessment.','indication');
 if(ind==='NVAF'){
  if(key==='EDOXABAN'&&number(l.crcl)>80)add('Medication Details','Higher-clearance NVAF requires clinician assessment of efficacy, alternatives and individual thromboembolic and bleeding risk. The separate ingredient reference scope ends at 95 mL/min; retain the measured clearance.','product',true);
  if(!no(c.cardioversionRequested))add('Clinical Information','Verify whether a procedural regimen is requested.','procedure',c.cardioversionRequested==='Yes');
  if(!(number(p.age)>=75||[c.hypertension,c.diabetes,c.heartFailure,c.strokeHistory].includes('Yes')))add('Clinical Information','Review documented NVAF stroke-prevention eligibility.','nvaf',true);
 }
 if(!positive(p.sbp))add('Patient Details','Confirm measured blood pressure.','bp');
 else if(number(p.sbp)<100||number(p.sbp)>160)add('Patient Details','Recorded systolic pressure is outside this limited reference comparison. Obtain clinical assessment and retain the actual result.','bp',true);
 if(ind==='NVAF'&&![c.hasbledHypertension,c.hasbledRenal,c.hasbledLiver,c.hasbledStroke,c.hasbledBleeding,c.hasbledDrugs,c.hasbledAlcohol].every(no))add('Clinical Information','Review incomplete or positive bleeding-risk factors before interpreting reference options.','hasbled',[c.hasbledHypertension,c.hasbledRenal,c.hasbledLiver,c.hasbledStroke,c.hasbledBleeding,c.hasbledDrugs,c.hasbledAlcohol].includes('Yes'));
 if(ind!=='NVAF'){
  if(!no(c.activeCancer))add('Clinical Information','Verify active cancer status and indication-specific treatment review.','cancer',c.activeCancer==='Yes');
  if(!validPhase(c))add('Clinical Information','Confirm acute, continuation or extended VTE treatment phase.','phase');
  if(norm(c.treatmentPhase)==='EXTENDED'&&(c.priorVteTreatmentCompleted!=='Yes'||number(c.completedTreatmentMonths)<6||!Number.isFinite(number(c.completedTreatmentMonths))))add('Clinical Information','Verify completed prior anticoagulant treatment and recurrence-prevention decision.','recurrence',c.priorVteTreatmentCompleted==='No');
  if(key==='RIVAROXABAN'&&norm(c.treatmentPhase)==='EXTENDED'&&!['NOT_HIGH','HIGH'].includes(c.extendedVteRecurrenceRisk))add('Clinical Information','Document the independent recurrence-risk assessment; do not infer a low-risk result from completed treatment.','recurrenceRisk');
  if(key==='RIVAROXABAN'&&norm(c.treatmentPhase)==='EXTENDED'&&c.extendedVteRecurrenceRisk==='HIGH')add('Clinical Information','High recurrence risk requires independent benefit–risk review before selecting an extended regimen. Retain the recorded finding.','recurrenceRisk',true);
  if(key==='APIXABAN'&&norm(c.treatmentPhase)!=='EXTENDED'&&(!Number.isSafeInteger(number(c.apixabanTreatmentDay))||!positive(c.apixabanTreatmentDay)))add('Clinical Information','Confirm apixaban treatment day.','apixabanDay');
  if(key==='RIVAROXABAN'&&norm(c.treatmentPhase)!=='EXTENDED'&&(!Number.isSafeInteger(number(c.rivaroxabanTreatmentDay))||!positive(c.rivaroxabanTreatmentDay)))add('Clinical Information','Confirm rivaroxaban treatment day.','rivaroxabanDay');
  if(['DABIGATRAN','EDOXABAN'].includes(key)&&(!Number.isSafeInteger(number(c.initialParenteralDays))||number(c.initialParenteralDays)<5))add('Clinical Information','Verify original therapeutic parenteral anticoagulation course.','leadIn',Number.isFinite(number(c.initialParenteralDays))&&number(c.initialParenteralDays)<5);
  if(ind==='PE'&&(!no(c.hestiaInstability)||!no(c.hestiaThrombolysis)||c.hemodynamicallyUnstablePE==='Yes'))add('Clinical Information','Verify PE stability and reperfusion requirements.','pe',[c.hestiaInstability,c.hestiaThrombolysis,c.hemodynamicallyUnstablePE].includes('Yes'));
  if(ind==='PE'){
   if(!positive(p.heartRate))add('Patient Details','Confirm heart rate at the PE presentation.','heartRate');
   else if(number(p.heartRate)<40||number(p.heartRate)>=110)add('Patient Details','Recorded heart rate falls outside the limited stable-PE comparison. Obtain clinical assessment and retain the actual measurement.','heartRate',true);
   if(!Number.isFinite(number(c.oxygenSaturation))||number(c.oxygenSaturation)>100||number(c.oxygenSaturation)<0)add('Clinical Information','Confirm measured PE oxygen saturation (0–100%).','oxygen');
   else if(number(c.oxygenSaturation)<90)add('Clinical Information','Recorded low oxygen saturation requires clinical assessment; do not substitute a normal result.','oxygen',true);
  }
 }
 const empty=m.medicationReconciliationStatus==='EMPTY_CONFIRMED'&&Array.isArray(m.medications)&&m.medications.length===0;
 const complete=m.medicationReconciliationStatus==='COMPLETE'&&Array.isArray(m.medications)&&m.medications.length>0;
 if((!empty&&!complete)||(outcome?.productEvidenceOnly!==true&&outcome?.ddiStatus!=='SCREENED_NO_UNRESOLVED_ALERTS'))add('Medication Details','Reconcile all medicines and resolve interaction findings with the prescriber.','medication',outcome?.ddiStatus==='REVIEW_REQUIRED');
 if(outcome?.productEvidenceOnly===true)add('Medication Details','Verify applicable current Indian product information; reconciliation alone cannot resolve this evidence hold.','product',true);
 if(m.isSwitching!=='No'||outcome?.switchStatus!=='NOT_REQUESTED')add('Medication Details','Verify switching intent and prior/target regimen with the prescriber.','switching',m.isSwitching==='Yes');
 const current=norm(m.currentAnticoagulant),clinicalCurrent=norm(c.currentAnticoagulant);
 if(!((current==='NONE'&&['','NONE'].includes(clinicalCurrent)&&c.treatmentStatus==='Newly diagnosed')||
    (current===key&&clinicalCurrent===key&&c.treatmentStatus==='Already on NOAC'))){
  add('Clinical Information','Reconcile recorded treatment status and current anticoagulant.','treatment');
  add('Medication Details','Reconcile the medication record with clinical treatment history.','current');
 }
 if(current===key&&clinicalCurrent===key&&c.treatmentStatus==='Already on NOAC'){
  const documented=v=>typeof v==='string'&&v.trim().length>0&&v.length<=100&&!['UNKNOWN','N/A','NA','NOT KNOWN','NOT DOCUMENTED','NONE','-'].includes(norm(v));
  if(!documented(m.currentDose))add('Medication Details','Record the actual current dose from the medication history; do not substitute a reference value.','currentDose');
  if(!documented(m.currentFrequency))add('Medication Details','Record the actual current frequency.','currentFrequency');
 }
 if(key==='DABIGATRAN'&&ind!=='NVAF'&&number(c.initialParenteralDays)>10)add('Clinical Information','The entered original parenteral course is outside this limited Dablexa comparison; retain the actual duration and obtain clinician review.','leadIn',true);
 // Numerical documentary examples are never offered in an incomplete or blocked
 // assessment. Source links and completion instructions still work for those cases.
 const canShow=outcome?.status==='REVIEW_REQUIRED'&&outcome?.candidate===null&&outcome?.ddiStatus==='SCREENED_NO_UNRESOLVED_ALERTS'&&tasks.length===0&&number(l.crcl)>=30&&number(p.sbp)>=100&&number(p.sbp)<=160&&
  number(l.alt)<=number(l.altUpperLimitNormal)&&number(l.ast)<=number(l.astUpperLimitNormal)&&number(l.bilirubin)<=number(l.bilirubinUpperLimitNormal)&&
  no(c.bleedingHistory)&&no(c.anemia)&&!(ind==='PE'&&key==='RIVAROXABAN')&&
  !(key==='EDOXABAN'&&(number(p.age)>=80||number(l.crcl)>80))&&!(key==='DABIGATRAN'&&number(p.age)>=80)&&
  (!['DABIGATRAN','EDOXABAN'].includes(key)||ind==='NVAF'||(norm(m.currentAnticoagulant)===key&&norm(c.currentAnticoagulant)===key&&c.treatmentStatus==='Already on NOAC'))&&
  !(key==='DABIGATRAN'&&ind!=='NVAF'&&number(c.initialParenteralDays)>10);
 return {tasks:tasks.map(task=>({...task,destination:doseCorrectionRoute(task.target)})),sources:sources[key],documentaryOptions:canShow?[...library[key][ind==='NVAF'?'NVAF':'VTE']]:[],
  referenceOnly:true,patientDose:null,patientFrequency:null,candidate:null,actionable:false,automatedPrescribing:false};
}
