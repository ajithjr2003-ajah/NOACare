import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {doseCorrectionRoute as route,doseCorrectionDecision as decide,focusDoseCorrection as focus,doseFlagCorrectionTarget as flagRoute,referenceCorrectionTargets} from '../src/components/doseCorrectionNavigation.mjs';
import {indiaDoseResolutionGuide as guide} from '../src/components/indiaDoseResolutionGuide.mjs';
import {indiaDoseOutcome} from '../src/components/indiaDoseOutcome.mjs';

const context={step:5,activeAssessment:true,dirtySteps:[]};
const expected={age:1,body:1,bp:1,heartRate:1,indication:2,treatment:2,clinicalBleeding:2,lesion:2,priorBleeding:2,anemia:2,valveAps:2,nvaf:2,procedure:2,hasbled:2,cancer:2,phase:2,recurrence:2,apixabanDay:2,rivaroxabanDay:2,leadIn:2,pe:2,oxygen:2,creatinine:3,renal:3,liver:3,laboratoryBleeding:3,current:4,currentDose:4,currentFrequency:4,medication:4,switching:4,safety:4,coagulopathy:4,product:4};
const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
for(const [key,step] of Object.entries(expected))test('correction route '+key+' opens existing step '+step,()=>{
 const result=decide(key,context);
 assert.equal(result.allowed,true);assert.equal(result.target.step,step);assert.equal(route(key),result.target);
 const form=source('components/'+['','PatientDetails','ClinicalInfo','LaboratoryVitals','MedicationDetails'][step]+'.jsx');
 const target=result.target;
 if(target.id.startsWith('ci-'))assert.ok(form.includes('name="'+target.id.slice(3)+'"'),target.id);
 else if(target.id.startsWith('lv-'))assert.ok(form.includes('name="'+target.id.slice(3)+'"'),target.id);
 else if(target.id==='patient-sbp')assert.match(form,/\['sbp', 'SBP'/);
 else if(target.id==='patient-heartRate')assert.match(form,/\['heartRate', 'Heart Rate'/);
 else assert.ok(form.includes('id="'+target.id+'"'),target.id);
 if(target.fallback)assert.ok(form.includes('id="'+target.fallback+'"'),target.fallback);
});
test('only active Step 4/5 backward or same-step actions are allowed; unsubmitted edits stay protected',()=>{
 for(const invalid of ['__proto__','constructor','https://example.test','',null,{}])assert.equal(decide(invalid,context).allowed,false);
 for(const patch of [{step:2},{activeAssessment:false},{saving:true},{autoBusy:true},{conflict:true}])assert.equal(decide('age',{...context,...patch}).allowed,false);
 assert.equal(decide('age',{...context,step:4,dirtySteps:[4]}).reason,'SAVE_CURRENT_STEP');
 assert.equal(decide('medication',{...context,step:4,dirtySteps:[4]}).allowed,true);
});
test('focus targets the requested field or its conditional parent, never a different step',()=>{
 const calls=[],element={focus:options=>calls.push(['focus',options]),scrollIntoView:options=>calls.push(['scroll',options])};
 const doc={getElementById:id=>id==='ci-apixabanTreatmentDay'?element:null};
 assert.equal(focus('apixabanDay',2,doc),true);assert.equal(calls.length,2);
 assert.equal(focus('apixabanDay',3,doc),false);assert.equal(calls.length,2);
 const fallback={getElementById:id=>id==='nc-dose-treatment'?element:null};
 assert.equal(focus('apixabanDay',2,fallback),true);assert.equal(calls.length,4);
 assert.equal(focus('apixabanDay',2,{getElementById:()=>null}),false);
});
test('separate clinical, laboratory and medication safety tasks use the actual form, not default negative answers',()=>{
 const base={region:'India',drug:'Apixaban',indication:'NVAF'};
 const input={...base,clinicalInfo:{activeMajorBleeding:'Yes'},laboratoryVitals:{activeBleeding:'Unknown'},medication:{additionalSafety:{hepaticCoagulopathy:'Yes'}}};
 const r=guide(input),task=target=>r.tasks.find(t=>t.target===target);
 assert.equal(task('clinicalBleeding').kind,'CLINICAL_REVIEW');assert.equal(task('laboratoryBleeding').kind,'VERIFY_INFORMATION');assert.equal(task('coagulopathy').destination.step,4);
 assert.equal(task('laboratoryBleeding').destination.step,3);assert.equal(task('clinicalBleeding').destination.step,2);
 assert.equal(r.candidate,null);assert.equal(r.documentaryOptions.length,0);
 assert.equal(input.clinicalInfo.activeMajorBleeding,'Yes');
});
test('flag navigation is advisory, with an evidence-review fallback',()=>{
 for(const [code,target] of [['DDI_SCREENING_INCOMPLETE','medication'],['INDIA_PI_NOT_VERIFIED','product'],['ACTIVE_MAJOR_BLEEDING','clinicalBleeding'],['MISSING_CRCL','creatinine'],['INDIA_CARDIOVERSION_HELD','procedure'],['UNKNOWN_CODE','product']])assert.equal(flagRoute(code),target);
});
test('real India outcome retains blocked state and routes its existing messages without selecting a dose',()=>{
 const outcome=indiaDoseOutcome({region:'India',drug:'Apixaban',indication:'NVAF',isSwitching:'No',doseReview:{status:'CONTRAINDICATED',candidate:null,flags:[{severity:'BLOCK',code:'ACTIVE_MAJOR_BLEEDING',message:'Active bleeding recorded.'}]}});
 assert.equal(outcome.status,'BLOCKED');assert.equal(outcome.candidate,null);assert.equal(outcome.dose,null);
 assert.equal(outcome.issueActions.find(i=>i.message==='Active bleeding recorded.').target,'clinicalBleeding');
 assert.deepEqual(outcome.issueActions.map(i=>i.message),outcome.issues);
});
test('correction controls are wired into original Steps 4 and 5 and disabled in completed reports',()=>{
 const app=source('App.jsx'),frame=source('components/AssessmentFrame.jsx'),review=source('components/AssessmentReviewResult.jsx'),meds=source('components/MedicationDetails.jsx'),link=source('components/DoseCorrectionLink.jsx'),clinical=source('components/ClinicalInfo.jsx');
 assert.equal((app.match(/onDoseCorrection=\{openDoseCorrection\}/g)||[]).length,2);
 assert.match(app,/if\(decision\.target\.step!==assessmentStep\)changeAssessmentStep\(decision\.target\.step\)/);
 assert.match(frame,/focusDoseCorrection\(correctionFocus\.key,activeStep,document\)/);
 assert.match(review,/onCorrect=\{reportMode \? undefined : onDoseCorrection\}/);
 assert.match(meds,/onCorrect=\{onDoseCorrection\}/);
 assert.match(link,/type="button"/);assert.doesNotMatch(link,/fetch\(|localStorage|sessionStorage|onNext|submit/);
 const nvaf=clinical.slice(clinical.indexOf('id="nc-dose-nvaf"'),clinical.indexOf('id="nc-dose-vte"'));
 for(const key of ['anemia','bleedingHistory','hasbledHypertension'])assert.ok(nvaf.includes('name="'+key+'"'));
});
test('documentary evidence-only hold is linked to product review, not misleading medication reconciliation',()=>{
 const input={region:'India',drug:'Apixaban',indication:'NVAF',medication:{medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[]},outcome:{productEvidenceOnly:true,ddiStatus:'INCOMPLETE',candidate:null,status:'REVIEW_REQUIRED'}};
 const r=guide(input);assert.ok(r.tasks.some(t=>t.target==='product'));assert.ok(!r.tasks.some(t=>t.target==='medication'));assert.equal(r.candidate,null);assert.equal(r.documentaryOptions.length,0);
});

test('documentary holds route to the original fields without mutating records',()=>{
 for(const [status,expected] of [['RENAL_VERIFICATION_REQUIRED',['creatinine']],['RENAL_CONTEXT_REQUIRED',['renal']],['PROCEDURE_HELD',['procedure']],['TRANSITION_HELD',['current','treatment','switching']],['MAINTENANCE_REVIEW_REQUIRED',['current','treatment']],['IDENTITY_REQUIRED',['product']]]){
  const result={status,reference:null};assert.deepEqual(referenceCorrectionTargets(result),expected);assert.equal(result.reference,null);
 }
 for(const target of ['age','medication','indication','nvaf','procedure','recurrence','apixabanDay','rivaroxabanDay','leadIn'])assert.deepEqual(referenceCorrectionTargets({status:'EVIDENCE_HELD',reference:null,evidence:{status:'REVIEW_REQUIRED',correctionTarget:target}}),[target]);
 assert.deepEqual(referenceCorrectionTargets({status:'SAFETY_HELD',correctionTargets:['lesion','lesion','__proto__','unknown']}),['lesion']);
 assert.deepEqual(referenceCorrectionTargets({status:'REFERENCE_REGIMEN_ONLY',reference:{dose:'reference only'},correctionTargets:['medication']}),[]);
 for(const [flag,target] of [['INDIA_APIXABAN_TREATMENT_DAY_REQUIRED','apixabanDay'],['INDIA_RIVAROXABAN_TREATMENT_DAY_REQUIRED','rivaroxabanDay'],['MEDICATION_RECONCILIATION_NOT_CONFIRMED','medication'],['INDIA_SWITCH_SOURCE_PROFILE_REQUIRED','switching'],['NVAF_STROKE_RISK_UNVERIFIED','nvaf'],['ACTIVE_CANCER_REQUIRED','cancer']])assert.equal(flagRoute(flag),target);
});
test('reference panel links to existing Step 4 correction handler',()=>{
 const panel=source('components/IndiaIngredientReferencePanel.jsx'),meds=source('components/MedicationDetails.jsx');
 assert.match(panel,/referenceCorrectionTargets\(result\)\.map\(target=><DoseCorrectionLink/);
 assert.match(panel,/reviewIssueActions\?\.find/);
 assert.match(meds,/<IndiaIngredientReferencePanel[^>]+onCorrect=\{onDoseCorrection\}/);
 assert.match(panel,/Never change accurate positive findings/);
});
test('switch correction links target the exact INR, last administration and product fields',()=>{
 for(const [code,key,id] of [['SWITCH_INR_REQUIRED','switchInr','md-inr'],['LAST_DOSE_TIME_MISSING','lastDose','md-last-dose-date'],['SWITCH_PRODUCT_UNVERIFIED','switchProduct','md-switch-product-name']]){
  assert.equal(flagRoute(code),key);assert.equal(route(key).id,id);assert.equal(decide(key,context).allowed,true);assert.ok(source('components/MedicationDetails.jsx').includes('id="'+id+'"'));
 }
});

test('hepatic snapshot issues target visible Child–Pugh or parent liver section',()=>{
 assert.equal(flagRoute('CHILD_PUGH_RECORD_CONFLICT'),'childPugh');
 assert.equal(flagRoute('CHILD_PUGH_COMPONENTS_INCOMPLETE'),'childPugh');
 assert.equal(flagRoute('HEPATIC_HISTORY_CONFLICT'),'childPugh');
 assert.equal(route('childPugh').fallback,'nc-dose-liver');
 assert.ok(source('components/LaboratoryVitals.jsx').includes('id="nc-dose-child-pugh"'));
});

test('renal context and specialist review flags focus renal modality rather than changing the measured creatinine',()=>{
 assert.equal(flagRoute('RENAL_CONTEXT_UNVERIFIED'),'renal');
 assert.equal(flagRoute('ADVANCED_RENAL_SPECIALIST_REVIEW'),'renal');
 assert.equal(flagRoute('RENAL_MEASUREMENT_CONFLICT'),'creatinine');
});
