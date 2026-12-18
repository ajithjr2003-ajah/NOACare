import test from 'node:test';
import assert from 'node:assert/strict';
import {indiaRiskReview,indiaEscVaReview,INDIA_ESC_VA_FIELDS} from './indiaRiskReview.mjs';
import {indiaTreatmentWindow} from './indiaTreatmentWindow91.mjs';
import {indiaCardioversionReview,INDIA_CARDIOVERSION_FIELDS} from './indiaCardioversionReview.mjs';
const af={indication:'NVAF',mechanicalValve:'No',rheumaticMitralStenosis:'No',heartFailure:'No',hypertension:'No',diabetes:'No',strokeHistory:'No',vascularDisease:'No',indiaEscHeartFailure:'No',indiaEscHypertension:'No',indiaEscVascularDisease:'No'};
const keys=['indiaEscHeartFailure','indiaEscHypertension','diabetes','strokeHistory','indiaEscVascularDisease'];
for(const age of [18,64,65,74,75,120])test('ESC independent component oracle age '+age,()=>{
 for(let mask=0;mask<32;mask++){
  const values=keys.map((_,i)=>Boolean(mask&(1<<i)));
  const clinical={...af,...Object.fromEntries(keys.map((k,i)=>[k,values[i]?'Yes':'No']))};
  const expected=values.reduce((n,v,i)=>n+(v?(i===3?2:1):0),age>=75?2:age>=65?1:0);
  for(const sex of ['male','female','unknown']){
   const r=indiaRiskReview({age,sex},clinical).find(row=>row.key==='cha2ds2va');
   assert.equal(r.result.score,expected);assert.equal(r.result.complete,true);
  }
 }
});
for(const {key} of INDIA_ESC_VA_FIELDS)test('ESC field required: '+key,()=>{
 for(const v of [undefined,null,'Unknown',true,false,''])assert.equal(indiaEscVaReview({...af,[key]:v},75).score,null);
});
test('legacy CAD and ESC CAD definitions remain independently scored',()=>{
 const r=indiaRiskReview({age:64,sex:'male'},{...af,indiaEscVascularDisease:'Yes'});
 assert.equal(r[0].result.score,0);assert.equal(r[2].result.score,1);
});
for(const [drug,profile,initialDay,initialDose,nextDose,extDose,initialFreq,nextFreq] of [
 ['apixaban','PFIZER_INDIA_PI',7,'10 mg','5 mg','2.5 mg','Twice daily','Twice daily'],
 ['rivaroxaban','RIVAXA',21,'15 mg','20 mg','10 mg','Twice daily for 21 days','Once daily']]){
 for(const indication of ['DVT','PE'])test(drug+' '+indication+' rejects mismatched dose-phase and duration data',()=>{
  const c=(dose,frequency)=>({drug,dose,frequency});
  const phase=day=>({indication,treatmentPhase:'TREATMENT',[drug+'TreatmentDay']:day});
  assert.match(indiaTreatmentWindow(c(initialDose,initialFreq),profile,phase(initialDay)).duration,/Initial/);
  assert.match(indiaTreatmentWindow(c(nextDose,nextFreq),profile,phase(initialDay+1)).duration,/Continuation/);
  assert.equal(indiaTreatmentWindow(c(initialDose,initialFreq),profile,phase(initialDay+1)),null);
  assert.equal(indiaTreatmentWindow(c(nextDose,nextFreq),profile,phase(initialDay)),null);
  for(const d of [0,-1,'7.1',true,'1e2',Infinity])assert.equal(indiaTreatmentWindow(c(initialDose,initialFreq),profile,phase(d)),null);
  const ext={indication,treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:'6'};
  assert.ok(indiaTreatmentWindow(c(extDose,nextFreq),profile,ext));
  for(const months of ['5.999','1e2',true,undefined,Infinity])assert.equal(indiaTreatmentWindow(c(extDose,nextFreq),profile,{...ext,completedTreatmentMonths:months}),null);
  assert.equal(indiaTreatmentWindow(c(extDose,nextFreq),profile,{...ext,priorVteTreatmentCompleted:'Unknown'}),null);
 });
}
test('Rivaxa exact PI counseling distinguishes food provisions',()=>{
 const r=indiaTreatmentWindow({drug:'rivaroxaban',dose:'10 mg',frequency:'Once daily'},'RIVAXA',{indication:'DVT',treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6});
 assert.match(r.administration,/p\. 14/);assert.match(r.administration,/p\. 4/);
 assert.match(indiaTreatmentWindow({drug:'rivaroxaban',dose:'20 mg',frequency:'Once daily'},'RIVAXA',{indication:'NVAF'}).administration,/evening meal/);
 assert.equal(indiaTreatmentWindow({drug:'rivaroxaban',dose:'10 mg',frequency:'Once daily'},'RIVAXA',{indication:'NVAF'}),null);
});
for(const drug of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])test(drug+' procedural contradictory data remain held',()=>{
 const p={...Object.fromEntries(INDIA_CARDIOVERSION_FIELDS.map(([key])=>[key,'Yes'])),indication:'NVAF',cardioversionRequested:'Yes'};
 for(const key of ['cardioversionImagingNegative','cardioversionHistoryVerified','cardioversionAdherenceVerified','cardioversionPlanVerified']){
  const r=indiaCardioversionReview({...p,[key]:'No'},drug);
  assert.equal(r.status,'HELD');assert.equal(r.allowExistingInitiationCandidate,false);assert.equal(r.procedureAuthorized,false);
 }
});
// Independent synthetic scoring oracles; these are not clinical outcome validation.
for(const drug of ['Warfarin','Apixaban','Rivaroxaban','Dabigatran','Edoxaban'])test('HAS-BLED independent component oracle '+drug,()=>{
 const fields=['hasbledRenal','hasbledLiver','hasbledStroke','hasbledBleeding','hasbledLabileINR','hasbledDrugs','hasbledAlcohol'];
 for(let mask=0;mask<128;mask++){
  const flags=fields.map((_,i)=>Boolean(mask&(1<<i)));
  const c={...af,strokeHistory:'Yes',currentAnticoagulant:drug,...Object.fromEntries(fields.map((k,i)=>[k,flags[i]?'Yes':'No']))};
  for(const [age,bp] of [[65,160],[66,160.1]]){
   const expected=flags.reduce((n,v,i)=>n+(v&&(i!==4||drug==='Warfarin')?1:0),(age>65?1:0)+(bp>160?1:0));
   const r=indiaRiskReview({age,sex:'male',sbp:bp},c).find(x=>x.key==='hasbled').result;
   assert.equal(r.score,expected);assert.equal(r.status,expected>=3?'High':expected>=1?'Moderate':'Low');
  }
 }
});
test('VTE-BLEED independent baseline matrix',()=>{
 for(const indication of ['DVT','PE'])for(const sex of ['male','female'])for(let mask=0;mask<64;mask++){
  const v=Array.from({length:6},(_,i)=>Boolean(mask&(1<<i)));
  const c={indication,currentAnticoagulant:'Apixaban',activeMajorBleeding:'No',activeCancer:v[0]?'Yes':'No',anemia:v[2]?'Yes':'No',bleedingHistory:v[3]?'Yes':'No',indiaVteStableAfter30Days:'Yes',treatmentStatus:'Already on NOAC',indiaVteBaselineCrCl:v[5]?'59.999':'60',indiaVteBaselineCrClConfirmed:'Yes',indiaPeCancerHistory:v[0]?'Yes':'No',chronicCardiopulmonary:'No',oxygenSaturation:'95'};
  const p={age:v[4]?60:59,sex,sbp:v[1]?140:139.999,heartRate:80};
  const expected=(v[0]?2:0)+(sex==='male'&&v[1]?1:0)+v.slice(2).filter(Boolean).length*1.5;
  const r=indiaRiskReview(p,c,{systolic:180}).find(x=>x.key==='vteBleed').result;
  assert.equal(r.score,expected);assert.equal(r.status,expected>=2?'High':'Low');
 }
});
test('sPESI independent six-factor matrix',()=>{
 for(let mask=0;mask<64;mask++){
  const v=Array.from({length:6},(_,i)=>Boolean(mask&(1<<i)));
  const p={age:v[0]?81:80,sex:'male',heartRate:v[3]?110:109,sbp:v[4]?99:100};
  const c={indication:'PE',indiaPePresentationConfirmed:'Yes',indiaPePresentationBinding:JSON.stringify([p.age,p.sbp,p.heartRate,v[5]?89:90]),indiaPeCancerHistory:v[1]?'Yes':'No',activeCancer:'No',chronicCardiopulmonary:v[2]?'Yes':'No',oxygenSaturation:v[5]?89:90};
  const r=indiaRiskReview(p,c).find(x=>x.key==='spesi').result;
  assert.equal(r.score,v.filter(Boolean).length);assert.equal(r.status,mask?'High':'Low');
 }
});
