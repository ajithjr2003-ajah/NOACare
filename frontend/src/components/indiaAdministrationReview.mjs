// Clinical documentation review only: never generates medication orders, missed-dose actions,
// stop/restart times, treatment duration, or clinical clearance.
import {validIndiaPack} from './indiaIngredientReference.mjs';
import {reconcileIndiaRegimen} from './indiaRegimenReconciliation.mjs';
const norm=v=>typeof v==='string'?v.trim().toLowerCase():'';
const has=(o,k)=>Object.hasOwn(o,k);
const products=Object.freeze({
 PFIZER_INDIA_PI:Object.freeze({drug:'apixaban',form:'tablet',doses:[2.5,5,10],label:'Eliquis India LPDELI042025, section 4.2 p. 6',url:'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=6',food:'FLEXIBLE'}),
 RIVAXA:Object.freeze({drug:'rivaroxaban',form:'tablet',doses:[10,15,20],label:'Rivaxa v5.0, 30 May 2024, section 4.2 and patient counseling',url:'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf',food:'RIVAXA'}),
 BAYER_XARELTO_INDIA:Object.freeze({drug:'rivaroxaban',form:'tablet',doses:[15,20],label:'Bayer India Xarelto 15/20 mg, 2024_02, section 4.2.1–4.2.2 p. 1',sha256:'e7b01d72cdb5441ecd8bb6041b765ebfe76dd6fbeb342b227864fe68d26c3cb8',food:'WITH_FOOD'}),
 AFOGATRAN:Object.freeze({drug:'dabigatran',form:'capsule',doses:[75,110,150],label:'AFOGATRAN February 2026, section 4.2 p. 7',url:'https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf#page=7',food:'FLEXIBLE',intact:true}),
 SUPEXA_OD_INDIA_PI:Object.freeze({drug:'edoxaban',form:'tablet',doses:[30,60],label:'Supexa OD public PI, section 4.2 (controlled revision unresolved)',url:'https://www.zuventus.com/products/supexa-od-30-tablets',food:'FLEXIBLE'}),
 DABLEXA:Object.freeze({drug:'dabigatran',form:'capsule',doses:[75,110,150],label:'Dablexa v4.0, 20 February 2024 (administration text not independently reverified)',food:'UNVERIFIED'})
});
const named={bayer:'BAYER_XARELTO_INDIA',afogatran:'AFOGATRAN',supexa:'SUPEXA_OD_INDIA_PI',dablexa:'DABLEXA'};
const mg=v=>typeof v==='string'&&/^\d{1,3}(?:\.\d{1,2})?(?:\s*mg)?$/i.test(v.trim())?Number(v.trim().replace(/\s*mg$/i,'')):null;
const choices=Object.freeze({food:['WITH_FOOD','WITHOUT_FOOD','MIXED','UNKNOWN'],form:['WHOLE','ALTERED','TUBE','UNKNOWN'],extra:['Yes','No','Unknown'],interruption:['Yes','No','Unknown'],reviewPlan:['Yes','No','Unknown']});
export const INDIA_ADMINISTRATION_FIELDS=Object.freeze(Object.keys(choices));
function result(status,issues,source=null){return {status,issues,source,candidate:null,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,actualProductAuthorized:false,administrationAuthorized:false,continuationAuthorized:false,adherenceVerified:false};}
export function reviewIndiaAdministration({context,confirmed,observations}={}){
 const i=context?.input,c=i?.clinicalInfo,l=i?.laboratoryVitals,d=norm(i?.drug);
 if(!['india','in'].includes(norm(i?.region))||!['apixaban','rivaroxaban','dabigatran','edoxaban'].includes(d)||c?.treatmentStatus!=='Already on NOAC'||norm(i?.currentAnticoagulant)!==d||norm(c?.currentAnticoagulant)!==d||i?.isSwitching!=='No'||!['NVAF','DVT','PE'].includes(c?.indication))return null;
 // Positive bleeding or possible extra-dose reports must not be masked by missing identity/other fields.
 if(c.activeMajorBleeding==='Yes'||l?.activeBleeding==='Yes')return result('URGENT_CLINICIAN_REVIEW',[{code:'ACTIVE_BLEEDING',message:'Recorded active bleeding requires urgent clinical assessment. Do not use this checklist to decide anticoagulant administration.'}]);
 if(observations?.extra==='Yes')return result('URGENT_CLINICIAN_REVIEW',[{code:'POSSIBLE_EXTRA_DOSE',message:'Possible extra administration requires prompt clinician or pharmacist assessment; verify actual exposure. No catch-up or withholding instruction is generated.'}]);
 const issues=[];const add=(code,message)=>issues.push({code,message});
 const regimenResult=reconcileIndiaRegimen({...context,confirmed});
 const age=i.patient?.age;if(!['number','string'].includes(typeof age)||!/^\d+(?:\.\d+)?$/.test(String(age).trim())||!Number.isFinite(Number(age))||Number(age)<18)add('ADULT_CONTEXT_REQUIRED','Confirm adult patient context.');
 if(confirmed!==true)add('CHART_CONFIRMATION_REQUIRED','Confirm the actual product and current charted regimen before comparing administration.');
 let profile=null;
 if(context.mode==='exact'&&['PFIZER_INDIA_PI','RIVAXA'].includes(context.profile))profile=context.profile;
 else if(has(named,context.mode)&&validIndiaPack(context.pack,d)&&context.pack.mode===context.mode)profile=named[context.mode];
 const p=has(products,profile)?products[profile]:null;
 if(!p||p.drug!==d)add('PRODUCT_REQUIRED','Exact matching product and formulation are required; no ingredient-only instructions are inferred.');
 if(!p||!p.doses.includes(mg(i.currentDose)))add('REGIMEN_FORMAT_REQUIRED','Verify the actual administered dose and labelled presentation; no unit count is inferred.');
 if(c.activeMajorBleeding!=='No'||l?.activeBleeding!=='No')add('BLEEDING_STATUS_REQUIRED','Confirm current bleeding status with the treating clinician.');
 if(c.indication==='NVAF'&&c.cardioversionRequested!=='No')add('PROCEDURE_REVIEW_REQUIRED','Routine maintenance only; procedural treatment needs specialist review.');
 if(c.indication!=='NVAF'&&!['TREATMENT','EXTENDED'].includes(c.treatmentPhase))add('PHASE_REQUIRED','Confirm the VTE treatment phase and planned review.');
 if(!['FIELDS_MATCH_REVIEW_REQUIRED','FIELDS_DIFFER_REVIEW_REQUIRED'].includes(regimenResult?.status))add('REGIMEN_REVIEW_PENDING','Existing dose/frequency and safety review is unresolved; this checklist cannot clear it.');
 else if(regimenResult.status==='FIELDS_DIFFER_REVIEW_REQUIRED')add('REGIMEN_DISCREPANCY','Resolve the recorded dose/frequency discrepancy independently.');
 for(const k of INDIA_ADMINISTRATION_FIELDS)if(!choices[k].includes(observations?.[k])||observations[k]==='Unknown'||observations[k]==='UNKNOWN')add('OBSERVATION_'+k.toUpperCase(),'Record '+({food:'food association',form:'formulation delivery',extra:'possible extra doses',interruption:'treatment interruptions',reviewPlan:'a documented follow-up plan'}[k])+'.');
 if(i.adherence!=='Good')add('ADHERENCE_REVIEW','Confirm actual adherence; partial, poor or unknown reports require reconciliation.');
 if(i.missedDoses!=='No')add('MISSED_DOSE_REVIEW','Recent missed doses or unknown dose history require clinician reconciliation. No catch-up dose is calculated.');
 if(observations?.interruption==='Yes')add('INTERRUPTION_REVIEW','Verify the interruption reason and anticoagulation plan with the prescriber.');
 if(observations?.reviewPlan==='No')add('FOLLOWUP_REVIEW','Document a prescriber follow-up plan for duration, renal function, bleeding and medication changes. No stop date is generated.');
 // Only attach product-specific comparisons after explicit chart/pack confirmation.
 let source=null;
 if(p&&p.drug===d&&confirmed===true&&p.doses.includes(mg(i.currentDose))){
  if(context.mode!=='exact')add('DOCUMENTARY_PRODUCT_REVIEW','Named-product comparison is documentary only; the actual product and prescribing regimen remain unapproved.');
  source={label:p.label,url:p.url??null,sha256:p.sha256??null};
  const dose=mg(i.currentDose);
  if(p.food==='UNVERIFIED')add('ADMINISTRATION_EVIDENCE_HELD','Obtain and independently verify the exact current product administration instructions.');
  if(p.food==='RIVAXA'&&dose===10)add('FOOD_EVIDENCE_CONFLICT','Rivaxa 10 mg administration and counseling wording differs; reconcile the exact product instruction.');
  if(p.food==='WITH_FOOD'||p.food==='RIVAXA'&&[15,20].includes(dose)){
   if(['WITHOUT_FOOD','MIXED'].includes(observations?.food))add('FOOD_DISCREPANCY','Recorded food association differs from the 15/20 mg product-document requirement; reconcile with the prescriber.');
  }
  if(['ALTERED','TUBE'].includes(observations?.form))add(p.intact?'CAPSULE_INTEGRITY_CONCERN':'ALTERED_DELIVERY_REVIEW',p.intact?'AFOGATRAN capsule integrity is required in the public PI; altered delivery may change exposure. Obtain prompt pharmacist/prescriber review.':'Altered tablet or tube delivery requires separate product-specific technique, route and prescriber verification.');
 }
 return result(issues.length?'ADMINISTRATION_REVIEW_REQUIRED':'DOCUMENTED_FIELDS_NO_CONFIGURED_DISCREPANCY',issues,source);
}
