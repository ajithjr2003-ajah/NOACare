// Fictional document comparison only. Never promotes a foreign rule to an Indian candidate.
import {calculateCockcroftGault} from './cockcroftGault.mjs';
import {predictIndiaSyntheticReference99} from './indiaReferencePrediction99.mjs';
const products=Object.freeze({PFIZER_INDIA_PI:'Apixaban',RIVAXA:'Rivaroxaban',BAYER_XARELTO_INDIA:'Rivaroxaban',DABLEXA:'Dabigatran',SUPEXA_OD_INDIA_PI:'Edoxaban'});
const labels=Object.freeze({
 Apixaban:['Eliquis','7be1f4c1-bb2f-4ded-ae9a-515d2a22f93e','eliquis','2.1','4.2, p. 3'],
 Rivaroxaban:['Xarelto','d0e105f6-28f3-45ee-83bd-7d458835242b','xarelto','2.1, Table 1','4.2, pp. 54–57'],
 Dabigatran:['Pradaxa','ba74e3cd-b06f-4145-b284-5fd6b84ff3c9','pradaxa','2.2','4.2, Table 2, p. 34'],
 Edoxaban:['Savaysa','e77d3400-56ad-11e3-949a-0800200c9a66','lixiana','2.1–2.2','4.2, Table 1, p. 3']
});
const valid=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
const held=(reason)=>({status:'HELD',reason,indian:null,comparisons:[],candidate:null,dose:null,frequency:null,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,clinicalRelease:'NOT_AUTHORIZED'});
function foreign(i,j){
 const [name,id,ema,usSection,euSection]=labels[i.drug];
 const source={jurisdiction:j,product:j==='USA'?name:i.drug==='Edoxaban'?'Lixiana':name,url:j==='USA'?`https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${id}`:`https://www.ema.europa.eu/en/documents/product-information/${ema}-epar-product-information_en.pdf`,section:j==='USA'?usSection:euSection,reviewed:'2026-12-14'};
 const base={source,doseMg:null,frequency:null,status:'HELD',reason:''};
 const hold=reason=>({...base,reason});
 const calc=(doseMg,frequency)=>({...base,status:'DOCUMENT_REFERENCE',doseMg,frequency,reason:'Foreign label comparison only; not an Indian dose candidate.'});
 const nvaf=i.scope==='NVAF', vte=!nvaf, ap=i.drug==='Apixaban',ri=i.drug==='Rivaroxaban',da=i.drug==='Dabigatran';
 if(ap||ri){
  if(nvaf)return ap?calc([i.age>=80,i.weight<=60,i.scr>=1.5].filter(Boolean).length>=2?2.5:5,'BID'):calc((j==='USA'?i.crcl<=50:i.crcl<50)?15:20,'OD');
  if(ri&&j==='EU'&&i.crcl<50)return hold('EU renal VTE comparison needs individualized review; not selecting a reduced or standard dose.');
  if(i.scope==='VTE_INITIAL')return calc(ap?10:15,'BID');
  if(i.scope==='VTE_CONTINUATION')return calc(ap?5:20,ap?'BID':'OD');
  if(ri&&i.highRecurrenceRisk!==false)return hold('Higher or unknown recurrence risk needs individualized review.');
  return calc(ap?2.5:10,ap?'BID':'OD');
 }
 if(vte&&(i.leadInVerified!==true||!Number.isInteger(i.leadInDays)||i.leadInDays<5||i.leadInDays>365))return hold('Document completed therapeutic parenteral lead-in, including historical lead-in for recurrence comparison.');
 if(vte&&j==='USA'&&i.leadInDays>10)return hold('US initial lead-in comparison limited to 5–10 days; separate historical course review required.');
 if(da){
  if(i.crcl<=30)return hold('Severe renal impairment is excluded from the shared fictional comparison; no foreign override.');
  if(j==='EU'){
   if(i.age>=80){if(vte)return hold('EU reduced VTE regimen has limited clinical evidence; individualized review required.');return calc(110,'BID');}
   if(i.age>=75||i.crcl<=50||i.individualBleedingRiskReviewed!==true)return hold('EU individualized dabigatran bleeding-risk or renal/age review required.');
  }
  return calc(150,'BID');
 }
 if(nvaf&&j==='USA'&&i.crcl>95)return hold('US Savaysa NVAF high-CrCl restriction.');
 if(nvaf&&j==='EU'&&i.crcl>80)return hold('Conservative EU high-clearance comparison hold; EU calls for individual assessment, not a fixed US cutoff.');
 if(j==='USA'&&i.scope==='VTE_RECURRENCE')return hold('US Savaysa has no separate recurrent-VTE prevention indication in this comparison.');
 return calc(i.crcl<=50||((j==='EU'||vte)&&i.weight<=60)?30:60,'OD');
}
export function compareIndiaInternational102(i={}){
 if(!i||typeof i!=='object'||Array.isArray(i)||!Object.hasOwn(products,i.product)||products[i.product]!==i.drug||i.region!=='INDIA'||i.syntheticOnly!==true||i.foreignReferenceReviewed!==true||i.sourceReviewed!==true||i.safetyReviewed!==true||i.indicationConfirmed!==true||i.noConcurrentAnticoagulant!==true||Object.hasOwn(i,'submittedMg')||Object.hasOwn(i,'submittedFrequency'))return held('Explicit fictional Indian and foreign document review required.');
 if(i.medicationReconciliation!=='EMPTY_CONFIRMED'||!Array.isArray(i.otherMedicines)||i.otherMedicines.length||i.renalStable!==true||i.noDialysis!==true||i.hepaticNormal!==true||i.activeBleeding!==false||i.majorBleedingLesion!==false||i.otherContraindications!==false||i.individualBleedingRiskReviewed!==true)return held('Complete all safety and reconciliation checks before a fictional comparison.');
 if(!Number.isInteger(i.age)||!valid(i.age,18,100)||!valid(i.weight,50,150)||!valid(i.scr,0.1,5)||!valid(i.crcl,30,150)||i.crcl!==calculateCockcroftGault({ageYears:i.age,weightKg:i.weight,sex:i.sex,creatinineMgDl:i.scr}))return held('Stable unrounded CrCl and adult fictional range required.');
 const direct=['Apixaban','Rivaroxaban'].includes(i.drug), nvaf=i.scope==='NVAF';
 if(nvaf){if(i.indication!=='NVAF'||i.nvafEligibilityVerified!==true)return held('Verify NVAF stroke-prevention eligibility.');}
 else{
  if(!['DVT','PE'].includes(i.indication)||i.vtePhaseReviewed!==true||i.stableVteVerified!==true||!(direct?['VTE_INITIAL','VTE_CONTINUATION','VTE_EXTENDED']:['VTE_AFTER_LEAD_IN','VTE_RECURRENCE']).includes(i.scope))return held('Exact stable VTE phase required.');
  const boundary=i.drug==='Apixaban'?7:21;
  if(i.scope==='VTE_INITIAL'&&(!Number.isInteger(i.treatmentDay)||!valid(i.treatmentDay,1,boundary)))return held('Initial treatment day required.');
  if(i.scope==='VTE_CONTINUATION'&&(!Number.isInteger(i.treatmentDay)||!valid(i.treatmentDay,boundary+1,3650)||i.initialRegimenVerified!==true))return held('Completed initial phase required.');
  if(i.scope==='VTE_EXTENDED'&&!(i.previousTreatmentVerified===true&&i.sixMonthsCompleted===true&&i.extendedTherapyVerified===true))return held('Six completed months and extended prevention review required.');
  if(i.scope==='VTE_RECURRENCE'&&!(i.previousTreatmentVerified===true&&i.extendedTherapyVerified===true))return held('Prior treatment and recurrence prevention review required.');
 }
 const indian=predictIndiaSyntheticReference99(i);
 const comparisons=['USA','EU'].map(j=>foreign(i,j));
 return {...held('Indian PI remains primary. Foreign numerical references do not clear an Indian hold or establish a regimen.'),status:'SYNTHETIC_INTERNATIONAL_COMPARISON',indian:{status:indian.status,reason:indian.reason,reference:indian.reference},comparisons,agreement:comparisons.every(x=>x.status==='DOCUMENT_REFERENCE')?(comparisons[0].doseMg===comparisons[1].doseMg&&comparisons[0].frequency===comparisons[1].frequency?'NUMERICAL_AGREEMENT_ONLY':'JURISDICTION_DIFFERENCE'):'AT_LEAST_ONE_SOURCE_HELD'};
}
