import {INDIA100_SCOPES,predictIndiaFictionalPhase100} from './indiaReferencePrediction100.mjs';
import {compareIndiaSubmittedFields96} from './indiaSubmittedFields96.mjs';
// Only a fictional reference calculation. Reuse the existing primary-PI comparison
// without weakening its gates. Never used as a patient candidate or transition.
const doseScopes=new Set(['NVAF','VTE_AFTER_LEAD_IN','VTE_RECURRENCE']);
const pairs=Object.freeze({DABLEXA:Object.freeze([[150,'BID']]),SUPEXA_OD_INDIA_PI:Object.freeze([[30,'OD'],[60,'OD']])});
export function predictIndiaSyntheticReference99(input={}){
 if(input&&typeof input==='object'&&Object.hasOwn(INDIA100_SCOPES,input.product))return predictIndiaFictionalPhase100(input);
 const held=()=>({status:'HELD',reference:null,candidate:null,dose:null,frequency:null,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,clinicalRelease:'NOT_AUTHORIZED',reason:'Fictional inputs do not establish one supported Indian label comparison. No regimen or transition authorized.'});
 if(!input||typeof input!=='object'||Array.isArray(input)||!doseScopes.has(input.scope)||!Object.hasOwn(pairs,input.product)||input.syntheticOnly!==true||Object.hasOwn(input,'submittedMg')||Object.hasOwn(input,'submittedFrequency'))return held();
 const matches=pairs[input.product].flatMap(([mg,freq])=>{
  const comparison=compareIndiaSubmittedFields96({...input,submittedMg:mg,submittedFrequency:freq});
  return comparison.status==='SYNTHETIC_FIELDS_MATCH'?[{mg,freq,source:comparison.source}]:[];
 });
 if(matches.length!==1)return held();
 const {mg,freq,source}=matches[0];
 return {...held(),status:'SYNTHETIC_REFERENCE_CALCULATED',reference:{doseMg:mg,frequency:freq,source,indication:input.indication,scope:input.scope},reason:'Calculated from the limited Indian document comparison for fictional inputs only. Not a patient dose, product approval, interaction clearance, or order.'};
}
export const isIndiaSyntheticDoseScope99=scope=>doseScopes.has(scope)||Object.values(INDIA100_SCOPES).some(scopes=>scopes.includes(scope));
