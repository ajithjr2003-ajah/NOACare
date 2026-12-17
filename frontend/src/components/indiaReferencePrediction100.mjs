// Independent fictional PI calculation for the already configured Indian apixaban
// and rivaroxaban reference products. No patient regimen or clinical clearance.
import {calculateCockcroftGault} from './cockcroftGault.mjs';
import {BAYER_XARELTO_SOURCES} from './indiaBayerXareltoReview.mjs';
const sources=Object.freeze({
 PRADAXA:Object.freeze({drug:'Dabigatran',url:null,sha256:'ee0131b0a3b72adf29b58d33841e69a427abeeb43b073ff1143c0491d27ee671',revision:'Historical Indian PI, 03 January 2020; not current authorization',section:'4.1–4.3, pp. 1–4'}),
 AFOGATRAN:Object.freeze({drug:'Dabigatran',url:'https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf',revision:'Public February 2026 insert; controlled revision unverified',section:'4.1–4.3, pp. 2–5'}),
 SANOXABAN_DOCUMENT_ONLY:Object.freeze({drug:'Apixaban',url:'https://www.sanofi.com/assets/countries/india/docs/science-and-innovation/for-healthcare-professionals/product-information/pharmaceuticals/sanoxaban-pi.pdf',revision:'Public insert; controlled current revision not confirmed',section:'Clinical particulars; posology; renal impairment; table 1'}),
 PFIZER_INDIA_PI:Object.freeze({drug:'Apixaban',url:'https://www.pfizerpro.in/medicine/eliquis/support-and-services/summary-of-prescribing-information',revision:'Public Indian prescribing summary; verify current controlled PI',section:'Dosage, contraindications and special populations'}),
 RIVAXA:Object.freeze({drug:'Rivaroxaban',url:'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf',revision:'5.0, 30 May 2024',section:'4.1–4.5, pp. 1–5'}),
 BAYER_XARELTO_INDIA:Object.freeze({drug:'Rivaroxaban',...BAYER_XARELTO_SOURCES.therapeutic,section:'Supplied Indian 15/20 mg PI, 4.1–4.5; no public file redistribution'})
});
export const INDIA100_SCOPES=Object.freeze({PRADAXA:Object.freeze(['NVAF','VTE_AFTER_LEAD_IN','VTE_RECURRENCE']),AFOGATRAN:Object.freeze(['NVAF']),SANOXABAN_DOCUMENT_ONLY:Object.freeze(['NVAF','VTE_INITIAL','VTE_CONTINUATION','VTE_EXTENDED']),PFIZER_INDIA_PI:Object.freeze(['NVAF','VTE_INITIAL','VTE_CONTINUATION','VTE_EXTENDED']),RIVAXA:Object.freeze(['NVAF','VTE_INITIAL','VTE_CONTINUATION','VTE_EXTENDED']),BAYER_XARELTO_INDIA:Object.freeze(['NVAF','VTE_INITIAL','VTE_CONTINUATION'])});
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function predictIndiaFictionalPhase100(i={}){
 const hold=reason=>({status:'HELD',reference:null,candidate:null,dose:null,frequency:null,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,clinicalRelease:'NOT_AUTHORIZED',reason});
 if(!i||typeof i!=='object'||Array.isArray(i)||!Object.hasOwn(sources,i.product))return hold('Exact supported Indian reference product required.');
 const source=sources[i.product];
 if(i.region!=='INDIA'||i.drug!==source.drug||!INDIA100_SCOPES[i.product].includes(i.scope)||i.syntheticOnly!==true||i.sourceReviewed!==true||i.safetyReviewed!==true||i.indicationConfirmed!==true||i.noConcurrentAnticoagulant!==true||Object.hasOwn(i,'submittedMg')||Object.hasOwn(i,'submittedFrequency'))return hold('Exact fictional product, independent source and safety review, and no concurrent anticoagulant required.');
 if(i.medicationReconciliation!=='EMPTY_CONFIRMED'||!Array.isArray(i.otherMedicines)||i.otherMedicines.length||i.renalStable!==true||i.noDialysis!==true||i.hepaticNormal!==true||i.activeBleeding!==false||i.majorBleedingLesion!==false||i.otherContraindications!==false)return hold('Explicit stable renal, hepatic, medication and negative contraindication findings required.');
 if(!Number.isInteger(i.age)||!finite(i.age,18,100)||!finite(i.weight,50,150)||!finite(i.scr,0.1,5))return hold('Outside conservative adult fictional comparison range.');
 const crcl=calculateCockcroftGault({ageYears:i.age,weightKg:i.weight,sex:i.sex,creatinineMgDl:i.scr});
 if(!finite(crcl,30,150)||i.crcl!==crcl)return hold('Unrounded stable Cockcroft–Gault clearance of 30–150 required.');
 if(['PRADAXA','AFOGATRAN'].includes(i.product)){
  if(i.age>74||crcl<=50||i.scr>2.25||i.individualBleedingRiskReviewed!==true)return hold('Historical or public dabigatran comparison limited to conservative adult renal and bleeding-risk scope.');
  if(i.scope==='NVAF'){if(i.indication!=='NVAF'||i.nvafEligibilityVerified!==true)return hold('Verify fictional NVAF eligibility.');}
  else if(!['DVT','PE'].includes(i.indication)||i.vtePhaseReviewed!==true||i.stableVteVerified!==true||i.leadInVerified!==true||!Number.isInteger(i.leadInDays)||i.leadInDays<5||i.leadInDays>365||(i.scope==='VTE_RECURRENCE'&&(i.previousTreatmentVerified!==true||i.sixMonthsCompleted!==true||i.extendedTherapyVerified!==true)))return hold('Confirm fictional therapeutic lead-in, stable VTE phase and completed course where applicable.');
  return {...hold('Historical/public Indian document comparison only; not current brand authorization, a patient regimen or an order.'),status:'SYNTHETIC_REFERENCE_CALCULATED',reference:{doseMg:150,frequency:'BID',source,indication:i.indication,scope:i.scope}};
 }
 const apix=['PFIZER_INDIA_PI','SANOXABAN_DOCUMENT_ONLY'].includes(i.product);
 if(i.product==='SANOXABAN_DOCUMENT_ONLY'&&(i.age>74||crcl<50||i.scr>2.25))return hold('Sanoxaban comparison excludes elderly or unresolved renal cases; current controlled product evidence required.');
 let doseMg,frequency=apix?'BID':'OD';
 if(i.scope==='NVAF'){
  if(i.indication!=='NVAF'||i.nvafEligibilityVerified!==true)return hold('Confirm fictional NVAF indication and stroke-prevention eligibility.');
  doseMg=apix?([i.age>=80,i.weight<=60,i.scr>=1.5].filter(Boolean).length>=2?2.5:5):(crcl<50?15:20);
 }else{
  if(!['DVT','PE'].includes(i.indication)||i.vtePhaseReviewed!==true||i.stableVteVerified!==true)return hold('Confirm exact DVT/PE diagnosis, clinical stability and treatment phase.');
  // Both Indian rivaroxaban sources have a section 4.1 scope issue for acute PE.
  if(!apix&&i.indication==='PE'&&i.scope!=='VTE_EXTENDED')return hold('Acute PE product indication requires authoritative Indian reconciliation; no foreign override.');
  // Renal individualized options are not selected from a fictional standard schedule.
  if(!apix&&crcl<50)return hold('Rivaroxaban VTE renal and individualized continuation review required.');
  const boundary=apix?7:21;
  if(i.scope==='VTE_INITIAL'){
   if(!Number.isInteger(i.treatmentDay)||!finite(i.treatmentDay,1,boundary))return hold('Treatment day does not match the initial phase.');
   doseMg=apix?10:15;frequency='BID';
  }else if(i.scope==='VTE_CONTINUATION'){
   if(!Number.isInteger(i.treatmentDay)||!finite(i.treatmentDay,boundary+1,3650)||i.initialRegimenVerified!==true)return hold('Verify completed initial regimen and continuation day.');
   doseMg=apix?5:20;
  }else{
   if(i.previousTreatmentVerified!==true||i.sixMonthsCompleted!==true||i.extendedTherapyVerified!==true)return hold('Verify at least six completed calendar months and a separate decision for extended prevention.');
   if(!apix&&i.highRecurrenceRisk!==false)return hold('Individualized higher recurrence-risk dosing must be separately reviewed.');
   doseMg=apix?2.5:10;
  }
 }
 return {...hold('Fictional Indian document calculation only; not product authorization, clinical eligibility, DDI clearance or an order.'),status:'SYNTHETIC_REFERENCE_CALCULATED',reference:{doseMg,frequency,source,indication:i.indication,scope:i.scope}};
}
