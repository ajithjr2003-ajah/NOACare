// Raw, clinician-entered observations only. Not a prescription or clinical clearance.
import {isIndiaRegion} from './indiaIndicationScope.mjs';
export const CONTINUITY_CHOICES=Object.freeze({food:Object.freeze(['UNKNOWN','WITH_FOOD','WITHOUT_FOOD','MIXED']),form:Object.freeze(['UNKNOWN','WHOLE','ALTERED','TUBE']),extra:Object.freeze(['Unknown','No','Yes']),interruption:Object.freeze(['Unknown','No','Yes']),reviewPlan:Object.freeze(['Unknown','No','Yes'])});
export const CONTINUITY_LABELS=Object.freeze({food:'Recorded food association',form:'Recorded formulation delivery',extra:'Possible extra administration',interruption:'Recent treatment interruption',reviewPlan:'Prescriber follow-up plan documented'});
export const UNKNOWN_CONTINUITY=Object.freeze(Object.fromEntries(Object.entries(CONTINUITY_CHOICES).map(([k,v])=>[k,v[0]])));
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const exactKeys=(v,keys)=>plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const drugs=['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'];
const text=v=>typeof v==='string'&&v.length<=120?v:null;
export function continuityContext({region,clinicalInfo:c={},medicationDetails:m={}}={}){
 if(!plain(m)||!plain(c)||!isIndiaRegion(region)||!drugs.includes(m.noacUnderAssessment)||m.currentAnticoagulant!==m.noacUnderAssessment||c?.currentAnticoagulant!==m.noacUnderAssessment||c?.treatmentStatus!=='Already on NOAC'||m.isSwitching!=='No'||!['NVAF','DVT','PE'].includes(c?.indication))return null;
 const values=[m.noacUnderAssessment,c.indication,c.treatmentPhase??'',m.currentDose??'',m.currentFrequency??'',m.indiaPackMode??'',m.confirmedIndiaProfile??'',m.lastDoseDate??'',m.lastDoseTime??''];
 if(values.some(v=>text(v)===null))return null;
 return JSON.stringify(values);
}
const validObservations=o=>exactKeys(o,Object.keys(CONTINUITY_CHOICES))&&Object.entries(CONTINUITY_CHOICES).every(([k,choices])=>choices.includes(o[k]));
export function newContinuityRecord(context,observations=UNKNOWN_CONTINUITY){const key=continuityContext(context);if(!key||!validObservations(observations))return null;return {version:'INDIA-CONTINUITY-1',contextKey:key,observations:{...observations}};}
export function continuityRecordIssue(context,record){
 if(record===undefined||record===null)return null; // historical/optional observation record
 if(!exactKeys(record,['version','contextKey','observations'])||record.version!=='INDIA-CONTINUITY-1'||typeof record.contextKey!=='string'||record.contextKey.length>2048||!validObservations(record.observations))return 'Malformed administration observations. Repeat Medication Details.';
 const key=continuityContext(context);if(!key||key!==record.contextKey)return 'Administration observations belong to a different clinical context. Reconcile and re-enter them in Medication Details.';
 return null;
}
export function reviewContinuityRecord(context={},record){
 const issue=continuityRecordIssue(context,record),eligible=!!continuityContext(context),m=context.medicationDetails??{},c=context.clinicalInfo??{},l=context.laboratoryVitals??{};
 const current=record!=null&&!issue,observations=current?record.observations:UNKNOWN_CONTINUITY;
 const flags=[];const add=(code,message)=>flags.push({code,message});
 const positiveBleeding=(eligible||record!=null)&&(c.activeMajorBleeding==='Yes'||l.activeBleeding==='Yes');
 if(positiveBleeding)add('ACTIVE_BLEEDING','Recorded active bleeding requires urgent clinician assessment.');
 if(current&&observations.extra==='Yes')add('POSSIBLE_EXTRA_DOSE','Possible extra administration requires prompt clinician or pharmacist assessment.');
 if(issue){add('RECORD_INVALID_OR_STALE',issue);if(record?.observations?.extra==='Yes')add('PRIOR_EXTRA_DOSE_REPORT','Prior record reported possible extra administration. Verify its relevance urgently before replacing the record.');}
 if(eligible&&!issue){
  if(!current)add('OBSERVATIONS_NOT_RECORDED','Administration observations not recorded. Unknown is not a negative finding.');
  if(c.activeMajorBleeding!=='No'||l.activeBleeding!=='No')add('BLEEDING_STATUS_REVIEW','Confirm bleeding status with the treating clinician.');
  for(const [k,v] of Object.entries(observations))if(v===UNKNOWN_CONTINUITY[k])add('UNKNOWN_'+k.toUpperCase(),CONTINUITY_LABELS[k]+' not confirmed.');
  if(observations.food==='MIXED')add('FOOD_VARIATION','Review food association against the exact product instructions.');
  if(['ALTERED','TUBE'].includes(observations.form))add('FORMULATION_REVIEW','Verify the altered formulation or feeding tube with product-specific evidence.');
  if(observations.interruption==='Yes')add('INTERRUPTION_REVIEW','Reconcile interruption with the prescriber.');
  if(observations.reviewPlan==='No')add('FOLLOWUP_REVIEW','Document the prescriber follow-up plan.');
  if(m.adherence!=='Good')add('ADHERENCE_REVIEW','Confirm adherence with the clinician.');
  if(m.missedDoses!=='No')add('MISSED_DOSE_REVIEW','Reconcile recent missed doses or unknown history.');
 }
 const urgent=flags.some(f=>['ACTIVE_BLEEDING','POSSIBLE_EXTRA_DOSE','PRIOR_EXTRA_DOSE_REPORT'].includes(f.code));
 return {status:urgent?'URGENT_CLINICIAN_REVIEW':issue?'REENTER_REQUIRED':!eligible?'NOT_APPLICABLE':!current?'NOT_RECORDED':flags.length?'RECONCILIATION_REQUIRED':'DOCUMENTED_REVIEW_REQUIRED',eligible,current,issue,flags,actionable:false,clinicalClearance:false,requiresClinicianApproval:true};
}
