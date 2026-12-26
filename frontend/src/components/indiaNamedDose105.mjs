// Patient-context reference only. Never produces a prescription, candidate or
// DDI clearance. Conflicting Indian product provisions remain held.
import { BAYER_XARELTO_SOURCES } from './indiaBayerXareltoReview.mjs';
export const NAMED105_SOURCES=Object.freeze({
 sanoxaban:Object.freeze({profile:'SANOXABAN_DOCUMENT_ONLY',name:'Sanofi India Sanoxaban 2.5/5 mg',revision:'Public insert (created May 2023); current controlled revision unverified',section:'Clinical particulars, Posology and Method of Administration, renal impairment, contraindications and interactions',url:'https://www.sanofi.com/assets/countries/india/docs/science-and-innovation/for-healthcare-professionals/product-information/pharmaceuticals/sanoxaban-pi.pdf'}),
 bayer:Object.freeze({profile:'BAYER_XARELTO_INDIA',name:'Bayer India Xarelto 15/20 mg',revision:BAYER_XARELTO_SOURCES.therapeutic.revision,section:BAYER_XARELTO_SOURCES.therapeutic.section,sha256:BAYER_XARELTO_SOURCES.therapeutic.sha256}),
 dablexa:Object.freeze({profile:'DABLEXA',name:'Abbott India Dablexa',revision:'4.0, 20 February 2024',section:'4.1–4.4, pp. 1–4',url:'https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf'})
});
const numeric=v=>['number','string'].includes(typeof v)&&/^\d+(?:\.\d+)?$/.test(String(v).trim())?Number(v):NaN;
const range=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
const negative=(...values)=>values.every(v=>v==='No');
const info=v=>typeof v==='string'&&['INFO','INFORMATIONAL'].includes(v.toUpperCase());
// Invoke only after pack, history, renal measurement, stable renal status,
// and pending medication checks in evaluateIndiaIngredientReference.
export function dabigatranNvafStandardOverlapApplicable(input,mode){
 const age=numeric(input?.patient?.age),crcl=numeric(input?.laboratoryVitals?.crcl);
 return mode==='ingredient'&&String(input?.drug).toLowerCase()==='dabigatran'&&
  input?.clinicalInfo?.indication==='NVAF'&&Number.isInteger(age)&&range(age,18,79)&&
  crcl>30&&crcl<=150&&(age>=75||crcl<=50);
}
// Ongoing VTE only; explicit individual clinical selection, never a start/switch.
export function dabigatranVteStandardOverlapApplicable(input,mode){
 const age=numeric(input?.patient?.age),crcl=numeric(input?.laboratoryVitals?.crcl),c=input?.clinicalInfo??{};
 return mode==='ingredient'&&String(input?.drug).toLowerCase()==='dabigatran'&&
  ['DVT','PE'].includes(c.indication)&&['TREATMENT','EXTENDED'].includes(c.treatmentPhase)&&
  Number.isInteger(age)&&range(age,18,79)&&crcl>30&&crcl<=150&&(age>=75||crcl<=50);
}
export function namedDose105({input,mode,review,emptyScreen,studiedPairScreen=null,studiedMaintenancePair=false,studiedExtendedPair=false,attested,phaseConfirmed,ingredientNvafOverlapReviewed=false,ingredientVteOverlapReviewed=false}){
 const source=NAMED105_SOURCES[mode];
 const hold=reason=>({status:'SAFETY_HELD',reason,reference:null});
 if(!source||attested!==true)return hold('Confirm current controlled product evidence and the complete product-specific clinical review before a reference calculation.');
 const c=input.clinicalInfo??{},p=input.patient??{},l=input.laboratoryVitals??{},s=input.additionalSafety??{};
 const sanoxaban=mode==='sanoxaban',dablexa=mode==='dablexa',nvaf=c.indication==='NVAF';
 const age=numeric(p.age),weight=numeric(p.weight),crcl=numeric(l.crcl),scr=numeric(l.serumCreatinine),sbp=numeric(p.sbp);
 const reviewedNvaf=dablexa&&ingredientNvafOverlapReviewed===true&&dabigatranNvafStandardOverlapApplicable(input,'ingredient');
 const reviewedVte=dablexa&&ingredientVteOverlapReviewed===true&&dabigatranVteStandardOverlapApplicable(input,'ingredient');
 const reviewedOverlap=reviewedNvaf||reviewedVte;
 const studiedPair=dablexa&&(nvaf||c.treatmentPhase==='TREATMENT'||c.treatmentPhase==='EXTENDED'&&studiedExtendedPair===true)&&!reviewedOverlap&&['atorvastatin','digoxin'].includes(studiedPairScreen);

 if(!Number.isInteger(age)||!range(age,18,reviewedOverlap?79:74)||!range(weight,50,150)||!range(crcl,reviewedOverlap?30:dablexa?50:sanoxaban?50:30,150)||dablexa&&!reviewedOverlap&&crcl===50||!range(scr,0.1,2.25)||!range(sbp,100,160))return hold('Outside this conservative adult reference range. Individual renal, age, weight and blood-pressure review is required.');
 if(!negative(c.mechanicalValve,c.rheumaticMitralStenosis,c.antiphospholipidSyndrome,c.activeMajorBleeding,c.bleedingHistory,c.anemia,l.activeBleeding,l.liverDisease,l.cirrhosis,s.severeHypersensitivity,s.hepaticCoagulopathy,s.triplePositiveAPS,s.breastfeeding)||(!['male','m'].includes(String(p.sex).toLowerCase())&&c.pregnancy!=='No')||c.pregnancy==='Yes')return hold('Explicit negative contraindication, bleeding, hepatic and pregnancy findings required.');
 if(!studiedPair&&(input.medicationReconciliationStatus!=='EMPTY_CONFIRMED'||!Array.isArray(input.medications)||input.medications.length!==0))return hold('This reference excludes all concomitant medicines; DDI assessment remains incomplete.');
 for(const [v,u] of [[l.alt,l.altUpperLimitNormal],[l.ast,l.astUpperLimitNormal],[l.bilirubin,l.bilirubinUpperLimitNormal]])if(!(numeric(v)>0&&numeric(u)>0&&numeric(v)<=numeric(u)))return hold('Document hepatic results within the supplied reference limits.');
 if(nvaf){
  if(c.cardioversionRequested!=='No'||![c.heartFailure,c.hypertension,c.diabetes,c.strokeHistory].includes('Yes')||!negative(c.hasbledHypertension,c.hasbledRenal,c.hasbledLiver,c.hasbledStroke,c.hasbledBleeding,c.hasbledDrugs,c.hasbledAlcohol))return hold('Confirm routine NVAF, an applicable stroke-risk factor and complete negative AF bleeding review.');
 }else{
  if(phaseConfirmed!==true||!['DVT','PE'].includes(c.indication)||!negative(c.activeCancer)||!['TREATMENT','EXTENDED'].includes(c.treatmentPhase))return hold('Verify the exact VTE treatment phase, clinical stability and previous treatment course.');
  if(c.indication==='PE'&&(!negative(c.hestiaInstability,c.hestiaThrombolysis)||((reviewedVte||studiedPair)&&c.hemodynamicallyUnstablePE!=null&&c.hemodynamicallyUnstablePE!=='No'&&c.hemodynamicallyUnstablePE!==false)||!range(numeric(p.heartRate),40,109)||!range(numeric(c.oxygenSaturation),90,100)))return hold('Uncertain or unstable PE requires specialist review.');
  if(!sanoxaban&&!dablexa&&(c.indication!=='DVT'||c.treatmentPhase!=='TREATMENT'))return hold('Bayer acute PE and extended prevention presentation/indication discrepancies remain held.');
 }
 // Product-specific provenance flags alone can coexist with a *document reference*.
 // Any additional clinical finding or blocking status holds it. Only the separately
 // verified limited studied-pair screen may coexist with the source review.
 const allowed=new Set(['DDI_INDIA_LABEL_CONFIRMATION_REQUIRED','DDI_SCREENING_INCOMPLETE',...(sanoxaban?['APIXABAN_WARNING_1']:dablexa?['INDIA_PRADAXA_SOURCE_VERIFICATION_PENDING','SOURCE_VERIFICATION_REQUIRED',...(!nvaf?['INDIA_VTE_PARENTERAL_LEAD_IN_CONFIRMATION']:[]),...(reviewedOverlap?['INDIA_AGE_75_TO_79_INDIVIDUAL_ASSESSMENT','INDIA_CRCL_30_TO_50_BLEEDING_REVIEW']:[])]:['INDIA_RIVAROXABAN_BRAND_PI_FOUND_REGULATORY_CONFIRMATION_PENDING'])]);
 if(studiedPair){allowed.add('DDI_MEDICINE_NOT_CLASSIFIED');allowed.add('DDI_INDIA94_STUDIED_PK_OBSERVATION');}
 const base=review?.ruleReview;
 if(review?.candidate||!base||!['INFO','REVIEW'].includes(base.clinicalStatus)||(!emptyScreen&&!studiedPair)||!Array.isArray(base.flags)||!Array.isArray(base.ddiAlerts)||base.ddiAlerts.some(a=>(a.code!=='INDIA_LABEL_CONFIRMATION_REQUIRED'&&!(studiedPair&&['MEDICINE_NOT_CLASSIFIED','INDIA94_STUDIED_PK_OBSERVATION'].includes(a.code)&&typeof a.medicine==='string'&&a.medicine.trim().toLowerCase()===studiedPairScreen))||!['REVIEW','INFO','INFORMATIONAL'].includes(String(a.severity).toUpperCase())||a.clinicalSeverity!=null&&!info(a.clinicalSeverity))||base.flags.some(f=>!f||(!info(f.severity)&&!(f.severity==='REVIEW'&&allowed.has(f.code)))||f.clinicalSeverity!=null&&!info(f.clinicalSeverity)))return hold('Shared clinical or interaction findings remain unresolved.');
 let dose,frequency,phase,ruleId;
 if(sanoxaban){
  // Public Sanoxaban text is not a current controlled label or permission.
  // Never bypass the actual product hold. Conservative range above excludes
  // advanced renal impairment, age uncertainty and all other medicines.
  frequency='Twice daily';
  if(nvaf){
   const reduced=[age>=80,weight<=60,scr>=1.5].filter(Boolean).length>=2;
   dose=reduced?'2.5 mg':'5 mg';phase='NVAF';ruleId='IN_SANOXABAN_NVAF_'+(reduced?'REDUCED':'STANDARD')+'_REFERENCE115';
  }else if(c.treatmentPhase==='EXTENDED'){
   if(input.currentAnticoagulant!=='Apixaban'||c.currentAnticoagulant!=='Apixaban'||c.treatmentStatus!=='Already on NOAC'||c.priorVteTreatmentCompleted!=='Yes'||!range(numeric(c.completedTreatmentMonths),6,120))return hold('Verify ongoing apixaban, six completed months and a separate extended-prevention review.');
   dose='2.5 mg';phase='Extended prevention reference';ruleId='IN_SANOXABAN_VTE_EXTENDED_REFERENCE115';
  }else{
   const day=numeric(c.apixabanTreatmentDay);
   if(!Number.isInteger(day)||!range(day,1,3650))return hold('Verify exact apixaban treatment day.');
   if(day>1&&(input.currentAnticoagulant!=='Apixaban'||c.currentAnticoagulant!=='Apixaban'||c.treatmentStatus!=='Already on NOAC'))return hold('Confirm ongoing apixaban and reviewed initial treatment history.');
   dose=day<=7?'10 mg':'5 mg';phase=day<=7?'Initial treatment reference':'Continuation reference';ruleId='IN_SANOXABAN_'+c.indication+'_'+(day<=7?'INITIAL':'CONTINUATION')+'_REFERENCE115';
  }
 }else if(dablexa){
  if(!nvaf){
   // Reference for established oral treatment, not a start/switch instruction.
   const lead=numeric(c.initialParenteralDays);
   if(input.currentAnticoagulant!=='Dabigatran'||c.currentAnticoagulant!=='Dabigatran'||c.treatmentStatus!=='Already on NOAC'||!Number.isInteger(lead)||!range(lead,5,10))return hold('Confirm ongoing dabigatran after the recorded 5–10 day therapeutic parenteral course. No initiation or transition.');
   if(c.treatmentPhase==='EXTENDED'&&(c.priorVteTreatmentCompleted!=='Yes'||!range(numeric(c.completedTreatmentMonths),6,120)))return hold('Verify completed prior treatment and the separate extended-prevention decision (conservative six-month reference scope).');
  }
  dose='150 mg';frequency='Twice daily';phase=nvaf?'NVAF':c.treatmentPhase==='EXTENDED'?'Extended prevention reference':'Ongoing treatment reference';ruleId=studiedPair?'IN_DABIGATRAN_'+c.indication+(studiedMaintenancePair?'_MAINTENANCE':studiedExtendedPair?'_EXTENDED':'')+'_STUDIED_'+studiedPairScreen.toUpperCase()+'_REFERENCE':reviewedNvaf?'IN_DABIGATRAN_NVAF_STANDARD_OVERLAP_REFERENCE':reviewedVte?'IN_DABIGATRAN_'+c.indication+'_'+(c.treatmentPhase==='EXTENDED'?'EXTENDED':'CONTINUATION')+'_STANDARD_OVERLAP_REFERENCE': 'IN_DABLEXA_'+(nvaf?'NVAF':c.treatmentPhase==='EXTENDED'?'VTE_EXTENDED':'VTE_CONTINUATION')+'_REFERENCE105';
 }else if(nvaf){dose=crcl<50?'15 mg':'20 mg';frequency='Once daily';phase='NVAF';ruleId='IN_BAYER_NVAF_'+(crcl<50?'RENAL':'STANDARD')+'_REFERENCE105';}
 else{
  const day=numeric(c.rivaroxabanTreatmentDay);
  if(crcl<50||!Number.isInteger(day)||!range(day,1,3650))return hold('Bayer DVT reference requires verified treatment day and CrCl at least 50; renal individualized cases held.');
  if(day>1&&(input.currentAnticoagulant!=='Rivaroxaban'||c.currentAnticoagulant!=='Rivaroxaban'||c.treatmentStatus!=='Already on NOAC'))return hold('Confirm ongoing rivaroxaban and the verified initial regimen history.');
  dose=day<=21?'15 mg':'20 mg';frequency=day<=21?'Twice daily':'Once daily';phase=day<=21?'DVT initial phase reference':'DVT continuation reference';ruleId='IN_BAYER_DVT_'+(day<=21?'INITIAL':'CONTINUATION')+'_REFERENCE105';
 }
 return {status:'REFERENCE_REGIMEN_ONLY',reason:studiedPair?'Clinician-selected '+(nvaf?(studiedMaintenancePair?'ongoing NVAF':'standard NVAF'):studiedExtendedPair?'ongoing extended VTE':'ongoing active VTE')+' reference with a single documented oral '+studiedPairScreen+' medicine. Dablexa and AFOGATRAN describe the studied PK pair; no clinical DDI clearance, initiation or actual product approval. '+(studiedPairScreen==='digoxin'?'Retain clinically indicated digoxin monitoring.':''):reviewedOverlap?'Abbott Dablexa and Torrent AFOGATRAN overlap on the clinician-selected standard '+(reviewedNvaf?'NVAF':'ongoing VTE')+' reference. The lower Torrent option remains an individual clinical decision; actual product and regimen remain unapproved.':'Limited Indian product-document reference from the entered assessment. Product authorization, clinical DDI clearance and treatment decision remain held.',reference:{dose,frequency,ruleId,indication:c.indication,treatmentPhase:phase,instructions:[sanoxaban?'Public Sanoxaban label permits with or without food; verify current controlled PI.':dablexa?'Capsule formulation; confirm current controlled PI and swallow-whole instructions.':'15/20 mg label requires food.', 'Do not initiate, change or administer treatment from this reference. Independent clinical and product adjudication required.']}};
}
