// Presentation-only. Existing engine and risk results remain authoritative.
const labels=Object.freeze({
 REPEAT_CURRENT_REVIEW:'Repeat current review',
 PROVISIONAL_CANDIDATE_REVIEW:'Provisional dose review',
 HELD_OR_REFERENCE_ONLY:'Held / reference only',
 SPECIALIST_REVIEW:'Specialist review',
 CONFIGURED_SCREEN_REVIEW_ONLY:'Configured screen — review only',
 SCREEN_INCOMPLETE:'Screen incomplete',
 CLINICAL_REVIEW_REQUIRED:'Clinical review required',
 NOT_REQUESTED:'No switching requested',
 SUBMITTED_PLAN_REVIEW_ONLY:'Submitted plan — review only',
 HELD_OR_PARTIAL_REVIEW:'Held / partial review',
 CALCULATED_REVIEW_ONLY:'Calculated — review only',
 INCOMPLETE_OR_NOT_APPLICABLE_TO_PHASE:'Incomplete / not applicable to phase',
 NOT_APPLICABLE_TO_INDICATION:'Not applicable to indication'
});
const sections=[['dose','Dose and frequency','nc80-dose',[]],['ddi','Drug–drug interactions','nc80-ddi',[]],['switch','Anticoagulant switching','nc81-switch',[]],['bleeding','Bleeding risk','nc80-risk',['hasbled','vteBleed']],['stroke','AF stroke risk','nc80-risk',['cha2ds2vasc','cha2ds2va']]];
const validScore=r=>r?.complete===true&&typeof r.score==='number'&&Number.isFinite(r.score)&&r.score>=0;
export function riskDisplay(result,{recalculated=false,recordedMatches, separateReference=false}={}){
 if(!validScore(result))return {value:'Not calculated',note:typeof result?.reason==='string'&&result.reason.trim()?result.reason:result?.complete===true?'Recorded review; no valid numerical score shown':'Incomplete or not applicable'};
 if(recalculated&&recordedMatches!==true&&!separateReference)return {value:'Review discrepancy',note:'Recalculated score available in the detailed review; reconcile the saved result.'};
 return {value:String(result.score),note:separateReference?'Separate recalculated reference — review only':recalculated?'Recalculated and recorded score agrees — review only':'Recorded score — review only'};
}
export function clinicalWorkspaceOverview(integrated,riskRows=[],{switchRequested=false}={}){
 if(!integrated||!Array.isArray(integrated.rows))return [];
 const risk=Array.isArray(riskRows)?riskRows:[];
 return sections.map(([key,label,target,keys])=>{
  const matches=integrated.rows.filter(row=>row?.key===key);
  const status=matches.length===1&&Object.hasOwn(labels,matches[0].status)?matches[0].status:'REVIEW_REQUIRED';
  const scores=keys.flatMap(k=>{const matching=risk.filter(r=>r?.key===k);return matching.length===1?[{key:k,label:matching[0].label,...riskDisplay(matching[0].result,{recalculated:true,recordedMatches:matching[0].recordedMatches,separateReference:k==='cha2ds2va'})}]:[];});
  const destination=(key==='switch'&&!switchRequested)||(keys.length&&!scores.length)?null:target;
  return {key,label,displayStatus:labels[status]||'Review required',destination,scores};
 });
}
