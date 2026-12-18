import { validIndiaPack } from './indiaIngredientReference.mjs';
import { renalMeasurementAgrees } from './renalMeasurement.mjs';
// Read-only comparison of recorded administration fields against an already gated result.
// No dose calculation, tablet count, duration, transition or recommendation is generated.
const norm=v=>typeof v==='string'?v.trim().toLowerCase():'';
const strengths=Object.freeze({apixaban:[2.5,5,10],rivaroxaban:[10,15,20],dabigatran:[75,110,150],edoxaban:[15,30,60]});
const frequency=Object.freeze({'once daily':1,'every 24 hours':1,'twice daily':2,'every 12 hours':2,'three times daily':3,'every 8 hours':3});
const exactProfiles=Object.freeze({apixaban:'PFIZER_INDIA_PI',rivaroxaban:'RIVAXA'});
const namedModes=Object.freeze({rivaroxaban:'bayer',dabigatran:'afogatran',edoxaban:'supexa'});
function mg(v){return typeof v==='string'&&/^\d{1,3}(?:\.\d{1,2})?(?:\s*mg)?$/i.test(v.trim())?Number(v.trim().replace(/\s*mg$/i,'')):null;}
function daily(v){const key=norm(v);return Object.hasOwn(frequency,key)?frequency[key]:null;}
const safe=()=>({actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,candidate:null});
const held=(reason)=>({...safe(),status:'RECONCILIATION_REQUIRED',reason,differences:[]});
export function reconcileIndiaRegimen({input,mode,profile,outcome,documentary,pack,confirmed}={}){
 const d=norm(input?.drug),c=input?.clinicalInfo??{};
 if(!Object.hasOwn(strengths,d)||!['india','in'].includes(norm(input?.region))||c.treatmentStatus!=='Already on NOAC'||norm(input.currentAnticoagulant)!==d||norm(c.currentAnticoagulant)!==d||input.isSwitching!=='No'||!['NVAF','DVT','PE'].includes(c.indication))return null;
 if(mode==='exact'&&!Object.hasOwn(exactProfiles,d)||mode!=='exact'&&mode!==namedModes[d]&&!(d==='dabigatran'&&mode==='dablexa'))return null;
 if(confirmed!==true)return held('Confirm the current administered dose per administration and recorded frequency against the medication chart; do not infer dose from tablet strength.');
 if(c.indication==='NVAF'&&c.cardioversionRequested!=='No')return held('Confirm routine NVAF and no requested cardioversion.');
 if(c.indication!=='NVAF'&&!['TREATMENT','EXTENDED'].includes(c.treatmentPhase))return held('Confirm the current VTE treatment phase.');
 const l=input.laboratoryVitals??{};
 if(c.activeMajorBleeding!=='No'||l.activeBleeding!=='No'||l.renalFunctionStability!=='STABLE'||l.renalReplacementStatus!=='NONE'||!Object.hasOwn(l,'serumCreatinineRaw')||!Object.hasOwn(l,'serumCreatinineUnit')||!renalMeasurementAgrees(input.patient,l))return held('Current bleeding and reproducible stable renal assessment are required.');
 const observed=mg(input.currentDose),observedDaily=daily(input.currentFrequency);
 if(!strengths[d].includes(observed)||observedDaily===null)return held('Recorded dose or frequency is outside the supported comparison format. Reconcile the actual regimen with the prescriber.');
 let reference,kind;
 if(mode==='exact'&&Object.hasOwn(exactProfiles,d)&&profile===exactProfiles[d]&&outcome?.status==='CANDIDATE_FOR_CLINICIAN_REVIEW'&&outcome.ddiStatus==='SCREENED_NO_UNRESOLVED_ALERTS'&&outcome.switchStatus==='NOT_REQUESTED'&&outcome.actionable===false&&outcome.automatedPrescribing===false&&outcome.requiresClinicianApproval===true&&Array.isArray(outcome.issues)&&outcome.issues.length===0){
  const candidate=outcome.candidate;
  if(candidate?.notAnOrder!==true||candidate.requiresClinicianApproval!==true||norm(candidate.drug)!==d||!['india','in'].includes(norm(candidate.region))||!([norm(c.indication),...(c.indication==='NVAF'?[]:['vte','dvt_pe',...(c.treatmentPhase==='EXTENDED'?['extended_vte']:[])])].includes(norm(candidate.indication)))||candidate.dose!==outcome.dose||candidate.frequency!==outcome.frequency)return held('Candidate does not match the current drug, indication or assessment.');
  if(c.indication!=='NVAF'&&(c.treatmentPhase==='EXTENDED'?candidate.treatmentPhase!=='EXTENDED':!['INITIAL','CONTINUATION'].includes(candidate.treatmentPhase)))return held('Existing candidate treatment phase does not match the recorded VTE phase.');
  reference=candidate;kind='GATED_ENGINE_FIELDS';
 }else if((mode===namedModes[d]||d==='dabigatran'&&mode==='dablexa')&&documentary?.status==='REFERENCE_REGIMEN_ONLY'&&documentary.referenceOnly===true&&documentary.actualProductAuthorized===false&&documentary.actionable===false&&documentary.automatedPrescribing===false&&documentary.requiresClinicianApproval===true&&documentary.candidate===null&&norm(documentary.reference?.indication)===norm(c.indication)){
  const expected={bayer:'BAYER_XARELTO_INDIA',afogatran:'AFOGATRAN',dablexa:'DABLEXA',supexa:'SUPEXA_OD_INDIA_PI'}[mode];
  if(!validIndiaPack(pack,d)||pack.mode!==mode||documentary.source?.profile!==expected)return held('Reference-product evidence does not match the selected named product.');
  reference=documentary.reference;kind='DOCUMENTARY_FIELDS_ONLY';
 }else return held('No eligible existing candidate or named documentary reference is available. Resolve the existing clinical and evidence holds first.');
 const expected=mg(reference.dose),expectedDaily=kind==='GATED_ENGINE_FIELDS'&&d==='rivaroxaban'&&reference.ruleId==='RIVAROXABAN_INDIA_VTE_INITIAL'&&reference.treatmentPhase==='INITIAL'&&reference.frequency==='Twice daily for 21 days'?2:daily(reference.frequency);
 if(!strengths[d].includes(expected)||![1,2].includes(expectedDaily))return held('Existing output is outside the supported comparison format.');
 // Compare administration dose and count independently; identical daily totals do not imply equivalence.
 const differences=[];if(observed!==expected)differences.push('DOSE_PER_ADMINISTRATION');if(observedDaily!==expectedDaily)differences.push('ADMINISTRATIONS_PER_DAY');
 return {...safe(),status:differences.length?'FIELDS_DIFFER_REVIEW_REQUIRED':'FIELDS_MATCH_REVIEW_REQUIRED',kind,differences,reason:differences.length?'Recorded fields differ; reconcile with the prescriber. No change is authorized.':'Recorded fields match this limited comparison; this is not proof of correct treatment or safety.',scheduleVerified:false,adherenceVerified:false,deliveryVerified:false};
}
