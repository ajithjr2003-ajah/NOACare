import test from 'node:test';
import assert from 'node:assert/strict';
import { gateSwitchingDoseCandidate, integrateSwitchingReview as run } from './integratedSwitchingReview.js';
const base = { switching:{status:'REVIEW_REQUIRED',severity:'REVIEW',message:'INR criterion met',ruleCode:'US_WARFARIN_TO_APIXABAN_INR_MET',inrChronologyVerified:true,followUpChronologyVerified:true,sources:[{label:'FDA'}]}, submittedPlan:{confirmed:true,currentDose:'3 mg',currentFrequency:'Once daily',targetBrand:'Eliquis',targetPresentation:'5 mg tablet',targetDose:'5 mg',targetFrequency:'Twice daily'},target:'Apixaban', assessedDrug:'apixaban',region:'USA',currentAnticoagulant:'Warfarin',indication:'NVAF',sourceProfile:{status:'EVIDENCE_PROFILE_MATCHED_INR_CRITERION_ONLY',evidenceReady:true,region:'USA',newAnticoagulant:'Apixaban',currentAnticoagulant:'Warfarin',indication:'NVAF',actionable:false,clinicianReviewRequired:true},ddi:{screeningStatus:'COMPLETED',screeningCompleted:true,alerts:[]},dose:{status:'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',ddiScreeningStatus:'COMPLETED',requiresClinicianApproval:true,automatedPrescribing:false,actionable:false,flags:[],candidate:{drug:'apixaban',region:'USA',indication:'NVAF',dose:'5 mg',frequency:'Twice daily',notAnOrder:true,requiresClinicianApproval:true}}};
for (const [name, override, status] of [
 ['valid',{},'REVIEW_REQUIRED'],['missing dose',{dose:null},'MANUAL_REVIEW_REQUIRED'],['blocked dose',{dose:{status:'CONTRAINDICATED'}},'BLOCK_AND_CLINICIAN_REVIEW'],['missing DDI',{ddi:null},'MANUAL_REVIEW_REQUIRED'],['incomplete DDI',{ddi:{...base.ddi,screeningCompleted:false}},'MANUAL_REVIEW_REQUIRED'],['high DDI',{ddi:{...base.ddi,alerts:[{clinicalSeverity:'HIGH'}]}},'BLOCK_AND_CLINICIAN_REVIEW'],['warning DDI',{ddi:{...base.ddi,alerts:[{clinicalSeverity:'WARNING'}]}},'MANUAL_REVIEW_REQUIRED'],['wrong target',{target:'Edoxaban'},'MANUAL_REVIEW_REQUIRED'],['wrong region',{region:'EU'},'MANUAL_REVIEW_REQUIRED'],['missing source',{sourceProfile:null},'MANUAL_REVIEW_REQUIRED'],['existing block',{switching:{...base.switching,status:'BLOCK_AND_CLINICIAN_REVIEW'}},'BLOCK_AND_CLINICIAN_REVIEW'],['existing manual',{switching:{...base.switching,status:'MANUAL_REVIEW_REQUIRED'}},'MANUAL_REVIEW_REQUIRED']]) test(name,()=>{const result=run({...base,...override});assert.equal(result.status,status);assert.equal(result.actionable,false);assert.equal(result.requiresClinicianApproval,true);assert.deepEqual(result.sources,base.switching.sources);});
test('no switch',()=>assert.equal(run({...base,switching:null}),null));

for (const [key,value] of Object.entries({region:'EU',newAnticoagulant:'Edoxaban',currentAnticoagulant:'LMWH',indication:'DVT',evidenceReady:false,actionable:true,clinicianReviewRequired:false})) test('reject source mismatch '+key,()=>assert.equal(run({...base,sourceProfile:{...base.sourceProfile,[key]:value}}).status,'MANUAL_REVIEW_REQUIRED'));
for (const [name,override] of [['switch severity',{switching:{...base.switching,severity:'BLOCK'}}],['switch contraindication',{switching:{...base.switching,status:'CONTRAINDICATED'}}],['conflicting DDI',{ddi:{...base.ddi,alerts:[{clinicalSeverity:'INFO',severity:'BLOCK'}]}}],['conflicting flag',{dose:{...base.dose,flags:[{severity:'INFO',clinicalSeverity:'BLOCK'}]}}]]) test(name,()=>assert.equal(run({...base,...override}).status,'BLOCK_AND_CLINICIAN_REVIEW'));

test('target dose remains hidden for timing or INR criteria without a complete submitted transition plan', () => {
  const partial = { status: 'REVIEW_REQUIRED', severity: 'REVIEW', assessmentCompleteness: 'PARTIAL_OR_HELD' };
  const held = gateSwitchingDoseCandidate(base.dose, partial, 'Yes');
  assert.equal(held.candidate, null);
  assert.equal(held.status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(gateSwitchingDoseCandidate(base.dose, null, 'Yes').candidate, null);
  assert.equal(gateSwitchingDoseCandidate(base.dose, { ...partial, severity: 'BLOCK' }, 'Yes').status, 'BLOCK_AND_CLINICIAN_REVIEW');
  assert.equal(gateSwitchingDoseCandidate(base.dose, run(base), 'Yes'), base.dose);
  assert.equal(gateSwitchingDoseCandidate(base.dose, partial, 'No'), base.dose);
});

for (const status of ['UNKNOWN', 'PENDING', undefined]) test('unrecognized switching status cannot complete: '+status,()=>{
  const result=run({...base,switching:{...base.switching,status}});
  assert.equal(result.assessmentCompleteness,'PARTIAL_OR_HELD');
  assert.equal(result.status,'MANUAL_REVIEW_REQUIRED');
});
test('contradictory complete switch with blocking severity suppresses candidate',()=>{
  const result=gateSwitchingDoseCandidate(base.dose,{status:'REVIEW_REQUIRED',severity:'BLOCK',assessmentCompleteness:'COMPLETE_SUBMITTED_PLAN_REVIEW'},'Yes');
  assert.equal(result.candidate,null);assert.equal(result.status,'BLOCK_AND_CLINICIAN_REVIEW');
});
test('blocking switch status survives missing severity',()=>{
  assert.equal(gateSwitchingDoseCandidate(base.dose,{status:'CONTRAINDICATED'},'Yes').status,'BLOCK_AND_CLINICIAN_REVIEW');
});

test('conflicting nonblocking DDI severities hold transition', () => {
  for (const severity of ['WARNING', 'REVIEW', 'UNKNOWN', '']) {
    const result = run({...base, ddi:{...base.ddi, alerts:[{clinicalSeverity:'INFO', severity}]}});
    assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
    assert.equal(result.assessmentCompleteness, 'PARTIAL_OR_HELD');
  }
});
test('malformed switching rule code holds rather than throws', () => {
  for (const ruleCode of [123, {}, [], true]) {
    assert.equal(run({...base, switching:{...base.switching, ruleCode}}).status, 'MANUAL_REVIEW_REQUIRED');
  }
});


test('India integrated switching requires current matching complete DDI and no pending medicine',()=>{
 const india={...base,region:'INDIA',switching:{...base.switching,ruleCode:'INDIA_ELIQUIS_VKA_INR_MET'},
  sourceProfile:{...base.sourceProfile,region:'INDIA',profileId:'INDIA_ELIQUIS_VKA_INR',strengthMg:5},
  dose:{...base.dose,candidate:{...base.dose.candidate,region:'INDIA',sourceProfile:'PFIZER_INDIA_PI'}},
  ddi:{...base.ddi,checkedAnticoagulant:'Apixaban',regulatoryRegion:'INDIA',indication:'NVAF',coverageIncomplete:false,coverageIssues:[]}};
 const complete=run(india);assert.equal(complete.assessmentCompleteness,'COMPLETE_SUBMITTED_PLAN_REVIEW',JSON.stringify(complete));
 for(const ddi of [{...india.ddi,checkedAnticoagulant:'Rivaroxaban'},{...india.ddi,regulatoryRegion:'EU'},{...india.ddi,indication:'DVT'},{...india.ddi,coverageIncomplete:true},{...india.ddi,coverageIssues:['UNRESOLVED_MEDICINE']},{...india.ddi,coverageIssues:undefined}]){
  const result=run({...india,ddi});assert.equal(result.assessmentCompleteness,'PARTIAL_OR_HELD');assert.equal(gateSwitchingDoseCandidate(india.dose,result,'Yes').candidate,null);
 }
 const pending=run({...india,pendingMedicationIssue:'Unfinished record'});assert.equal(pending.assessmentCompleteness,'PARTIAL_OR_HELD');assert.ok(pending.integrationReasons.some(x=>x.includes('unfinished medicine')));
 const stale=run({...india,dose:{...india.dose,candidate:{...india.dose.candidate,indication:'PE'}}});assert.equal(stale.assessmentCompleteness,'PARTIAL_OR_HELD');
});
