import test from 'node:test';
import assert from 'node:assert/strict';
import {indiaRiskReview} from './indiaRiskReview.mjs';
import {indiaTreatmentWindow} from './indiaTreatmentWindow91.mjs';
import {evaluateAnticoagulantSwitch,getAnticoagulantSwitchCoverage} from './anticoagulantSwitchRules.js';
import {analyzeNoacInteractions} from './medicationInteractionChecker.js';
import {indiaCardioversionReview} from './indiaCardioversionReview.mjs';
import {validIndiaPack} from './indiaIngredientReference.mjs';

const nvaf={indication:'NVAF',mechanicalValve:'No',rheumaticMitralStenosis:'No',heartFailure:'No',hypertension:'No',diabetes:'No',strokeHistory:'No',vascularDisease:'No',indiaEscHeartFailure:'No',indiaEscHypertension:'No',indiaEscVascularDisease:'No'};
for (const [age,expected] of [[64,0],[65,1],[74,1],[75,2]]) test('CHA₂DS₂-VA age '+age,()=>{
 const rows=indiaRiskReview({age,sex:'female'},nvaf);
 assert.equal(rows.find(r=>r.key==='cha2ds2va').result.score,expected);
 assert.equal(rows.find(r=>r.key==='cha2ds2vasc').result.score,expected+1);
});
test('CHA₂DS₂-VA handles independent sex and valve scope',()=>{
 const run=(clinical)=>indiaRiskReview({age:65},clinical).find(r=>r.key==='cha2ds2va').result.score;
 assert.equal(run(nvaf),1);
 assert.equal(run({...nvaf,rheumaticMitralStenosis:'Unknown'}),null);
 assert.equal(run({...nvaf,hasbledStroke:'Yes'}),null);
});
for(const [drug,profile,phaseEnd] of [['apixaban','PFIZER_INDIA_PI',7],['rivaroxaban','RIVAXA',21]]) test(drug+' verified treatment phase changes at the boundary',()=>{
 const candidate={drug,dose:drug==='rivaroxaban'?'15 mg':'10 mg',frequency:'Twice daily'};
 const run=day=>indiaTreatmentWindow(day<=phaseEnd?candidate:{drug,dose:drug==='rivaroxaban'?'20 mg':'5 mg',frequency:drug==='rivaroxaban'?'Once daily':'Twice daily'},profile,{indication:'PE',treatmentPhase:'TREATMENT',[drug+'TreatmentDay']:day});
 assert.match(run(phaseEnd).duration,/Initial/);
 assert.match(run(phaseEnd+1).duration,/Continuation/);
 assert.equal(run('1.5'),null);
 assert.equal(indiaTreatmentWindow(candidate,'DABLEXA',nvaf),null);
});
const meds=(profile,medications,indication='NVAF')=>analyzeNoacInteractions({anticoagulant:profile==='RIVAXA'?'Rivaroxaban':'Apixaban',indiaProduct:{profile,currentLabelAndAuthorizationConfirmed:true},regulatoryRegion:'India',medications,indication,crcl:45,medicationReconciliationStatus:'COMPLETE'});
const oral=name=>({name,route:'Oral',routeConfirmed:true});
test('Systemic inducer does not generate a compensatory dose',()=>{
 const review=meds('PFIZER_INDIA_PI',[oral('rifampicin')],'PE');
 assert.equal(review.alerts.find(x=>x.code==='INDIA91_INDUCER').labelDisposition,'AVOID_DURING_VTE_TREATMENT');
 assert.equal(review.screeningCompleted,false);
 assert.ok(!meds('PFIZER_INDIA_PI',[oral('rifampicin-like')]).alerts.some(x=>x.code==='INDIA91_INDUCER'));
});
test('Route conflict and multiple medicines keep holds',()=>{
 const review=meds('RIVAXA',[oral('enoxaparin'),oral('sertraline'),oral('clarithromycin')]);
 assert.ok(review.coverageIssues.includes('INDIA_EXPOSURE_ROUTE_CONFLICT'));
 assert.ok(review.alerts.some(x=>x.code==='INDIA91_ANTIDEPRESSANT'));
 assert.ok(review.alerts.some(x=>x.code==='INDIA_COMBINED_INTERACTION_REVIEW'));
 assert.equal(review.screeningCompleted,false);
});
test('Directional PK study cannot clear a digoxin screen',()=>{
 const review=meds('PFIZER_INDIA_PI',[oral('digoxin')]);
 assert.equal(review.alerts.find(x=>x.code==='INDIA91_ELIQUIS_DIGOXIN').labelDisposition,'DIRECTIONAL_PK_ONLY');
 assert.equal(review.screeningCompleted,false);
});
test('All 56 directions require initiation and monitoring inputs',()=>{
 for(const {from,to} of getAnticoagulantSwitchCoverage('India')){
  const result=evaluateAnticoagulantSwitch({currentAnticoagulant:from,newAnticoagulant:to,indication:'NVAF',region:'India',age:66});
  assert.ok(result.assessmentChecks.issues.some(x=>x.includes('follow-up')));
  assert.equal(result.actionable,false);
 }
});
test('Cardioversion reconciles medication-history conflicts',()=>{
 const fields={...nvaf,cardioversionRequested:'Yes',indiaCardioStableElective:'Yes',indiaCardioTherapeuticHistory:'Yes',indiaCardioNoKnownThrombus:'Yes',indiaCardioPost28Days:'Yes',indiaCardioLongTermReview:'Yes'};
 assert.equal(indiaCardioversionReview(fields,'Rivaroxaban',{adherence:'Partial'}).status,'HELD');
 assert.equal(indiaCardioversionReview(fields,'Rivaroxaban',{adherence:'Good'}).status,'DOCUMENTARY_ONLY');
});
test('Unknown brand requires explicit ingredient and formulation confirmation',()=>{
 const pack={brand:'Synthetic custom',mode:'other',ingredient:'dabigatran',form:'capsule',strength:'150'};
 assert.equal(validIndiaPack(pack,'Dabigatran'),false);
 assert.equal(validIndiaPack({...pack,identityConfirmed:true},'Dabigatran'),true);
 assert.equal(validIndiaPack({...pack,identityConfirmed:true,form:'tablet'},'Dabigatran'),false);
});
