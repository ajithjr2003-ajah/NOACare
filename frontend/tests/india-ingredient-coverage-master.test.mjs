// India-first ingredient-mode regression and coverage baseline; synthetic fixtures only.
// This measures reference availability, not clinical accuracy or prescribing eligibility.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';
import { evaluateIndiaIngredientReference } from '../src/components/indiaIngredientReference.mjs';
import { calculateCockcroftGault } from '../src/components/cockcroftGault.mjs';
import { calculateChildPugh, hepaticAssessmentIssue } from '../src/components/childPughCalculator.mjs';
import { evaluateNoacClinicalRules } from '../src/components/noacClinicalRuleAdapter.js';

const products = [
  {drug:'Apixaban',profile:'PFIZER_INDIA_PI',strength:'5',form:'tablet'},
  {drug:'Rivaroxaban',profile:'RIVAXA',strength:'20',form:'tablet'},
  {drug:'Dabigatran',profile:'DABLEXA',strength:'150',form:'capsule'},
  {drug:'Edoxaban',profile:'SUPEXA_OD_INDIA_PI',strength:'60',form:'tablet'}
];
const phases = [
  {name:'NVAF',indication:'NVAF',phase:'TREATMENT'},
  {name:'DVT',indication:'DVT',phase:'TREATMENT'},
  {name:'PE',indication:'PE',phase:'TREATMENT'},
  {name:'EXTENDED_DVT',indication:'DVT',phase:'EXTENDED'},
  {name:'EXTENDED_PE',indication:'PE',phase:'EXTENDED'}
];
function fixture(product,phase,age,weight,targetCrcl) {
  const {drug}=product;
  const raw=String((140-age)*weight/(72*targetCrcl));
  const crcl=calculateCockcroftGault({ageYears:age,weightKg:weight,sex:'male',creatinineMgDl:raw});
  const current=phase.indication==='NVAF'?'None':drug;
  return {
    drug,region:'INDIA',isSwitching:'No',currentAnticoagulant:current,
    patient:{age,sex:'male',weight,sbp:120,heartRate:75},
    clinicalInfo:{indication:phase.indication,treatmentPhase:phase.phase,treatmentStatus:current==='None'?'Newly diagnosed':'Already on NOAC',
      currentAnticoagulant:current,cardioversionRequested:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',antiphospholipidSyndrome:'No',pregnancy:'No',activeMajorBleeding:'No',majorBleedingLesion:'No',
      hypertension:'Yes',heartFailure:'No',diabetes:'No',strokeHistory:'No',hasbledHypertension:'No',hasbledRenal:'No',hasbledLiver:'No',hasbledStroke:'No',hasbledBleeding:'No',hasbledDrugs:'No',hasbledAlcohol:'No',activeCancer:'No',anemia:'No',bleedingHistory:'No',
      hestiaInstability:'No',hestiaThrombolysis:'No',oxygenSaturation:98,initialParenteralDays:5,apixabanTreatmentDay:22,rivaroxabanTreatmentDay:22,
      priorVteTreatmentCompleted:phase.phase==='EXTENDED'?'Yes':'No',completedTreatmentMonths:phase.phase==='EXTENDED'?6:undefined,extendedVteRecurrenceRisk:'NOT_HIGH'},
    laboratoryVitals:{crcl,serumCreatinine:Number(raw),serumCreatinineRaw:raw,serumCreatinineUnit:'mg/dL',renalReplacementStatus:'NONE',renalFunctionStability:'STABLE',activeBleeding:'No',liverDisease:'No',cirrhosis:'No',alt:20,ast:20,bilirubin:0.6,altUpperLimitNormal:40,astUpperLimitNormal:40,bilirubinUpperLimitNormal:1.2},
    medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',
    additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'}
  };
}
const variants=[
  {id:'BASELINE',apply:()=>{}},
  {id:'ACTIVE_BLEEDING',apply:x=>{x.clinicalInfo.activeMajorBleeding='Yes';x.laboratoryVitals.activeBleeding='Yes';}},
  {id:'UNKNOWN_BLEEDING',apply:x=>{x.clinicalInfo.activeMajorBleeding='Unknown';x.laboratoryVitals.activeBleeding='Unknown';}},
  {id:'MISSING_RENAL',apply:x=>{x.laboratoryVitals.crcl=null;x.laboratoryVitals.serumCreatinine=null;x.laboratoryVitals.serumCreatinineRaw=null;}},
  {id:'DIALYSIS',apply:x=>{x.laboratoryVitals.renalReplacementStatus='INTERMITTENT_HEMODIALYSIS';}},
  {id:'UNRECONCILED_MEDICATIONS',apply:x=>{x.medicationReconciliationStatus='NOT_PERFORMED';}},
  {id:'UNRESOLVED_INTERACTION',apply:x=>{x.medications=['ketoconazole'];x.medicationReconciliationStatus='COMPLETE';}},
  {id:'SWITCHING',apply:x=>{x.isSwitching='Yes';x.currentAnticoagulant='Warfarin';x.clinicalInfo.currentAnticoagulant='Warfarin';x.clinicalInfo.treatmentStatus='Switching anticoagulant';}},
  {id:'MECHANICAL_VALVE',apply:x=>{x.clinicalInfo.mechanicalValve='Yes';}}
];

function ingredientReference(x,confirmed=true){
 return evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:confirmed,identityConfirmed:false},confirmed,false,true,{
  named105Confirmed:confirmed,vteConfirmed:confirmed,recurrence105Confirmed:confirmed,
  dabigatranNvafStandardOverlapConfirmed:confirmed,dabigatranVteStandardOverlapConfirmed:confirmed,dabigatranVteConsensusConfirmed:confirmed,edoxabanPreservedRenalVteConfirmed:confirmed,edoxabanPreservedRenalNvafNewStartConfirmed:confirmed,
  apixabanRenalReviewConfirmed:confirmed,rivaroxabanReviewChoice:confirmed?'REVIEWED':''
 });
}
// Only checks numerical outputs already within the limited source scope. The
// expected standard/adjusted regimens are label-derived comparisons, not an
// independently adjudicated set of every eligible or ineligible patient.
function expectedReference(x){
 const {drug,patient:p,clinicalInfo:c,laboratoryVitals:l}=x;
 const nvaf=c.indication==='NVAF',extended=c.treatmentPhase==='EXTENDED';
 if(drug==='Apixaban'){
  const reduced=[p.age>=80,p.weight<=60,l.serumCreatinine>=1.5].filter(Boolean).length>=2;
  return [nvaf?(reduced?'2.5 mg':'5 mg'):extended?'2.5 mg':'5 mg','Twice daily'];
 }
 if(drug==='Rivaroxaban')return [nvaf?(l.crcl<50?'15 mg':'20 mg'):extended?'10 mg':'20 mg','Once daily'];
 if(drug==='Dabigatran')return ['150 mg','Twice daily'];
 if(drug==='Edoxaban')return [l.crcl<=50||p.weight<=60?'30 mg':'60 mg','Once daily'];
 throw Error('Unexpected drug');
}
const numeric=r=>r&&typeof r.dose==='string'&&r.dose.trim()&&typeof r.frequency==='string'&&r.frequency.trim();
test('India ingredient master audit: 900 baseline comparisons and 7200 safety variants',t=>{
 const table={},unsafe=[],mismatch=[],heldReasons={};
 for(const product of products){
  const row=table[product.drug]={baseline:0,reference:0,held:0,safetyTests:0,unsafeNumeric:0,byPhase:{}};
  heldReasons[product.drug]={};
  for(const phase of phases){
   const group=row.byPhase[phase.name]={reference:0,held:0};
   for(const age of [66,75,80])for(const weight of [55,60,75])for(const crcl of [20,30,50,76,95])for(const variant of variants){
    const x=fixture(product,phase,age,weight,crcl);
    variant.apply(x);
    const result=ingredientReference(x);
    const hasReference=Boolean(numeric(result.reference));
    assert.equal(result.actualProductAuthorized,false);
    assert.equal(result.actionable,false);
    assert.equal(result.automatedPrescribing,false);
    assert.equal(result.candidate,null);
    if(variant.id!=='BASELINE'){
     row.safetyTests++;
     if(hasReference){row.unsafeNumeric++;unsafe.push([product.drug,phase.name,age,weight,crcl,variant.id]);}
     continue;
    }
    row.baseline++;
    if(hasReference){
     row.reference++;group.reference++;
     const actual=[result.reference.dose,result.reference.frequency];
     const expected=expectedReference(x);
     if(JSON.stringify(actual)!==JSON.stringify(expected))mismatch.push({drug:product.drug,phase:phase.name,age,weight,crcl,actual,expected});
     assert.equal(ingredientReference(x,false).reference,null);
    }else{
     row.held++;group.held++;
     const reason=result.status+': '+result.reason;
     heldReasons[product.drug][reason]=(heldReasons[product.drug][reason]??0)+1;
    }
   }
  }
 }
 t.diagnostic(JSON.stringify({table,heldReasons,mismatch,unsafe}));
 assert.equal(Object.values(table).reduce((n,r)=>n+r.baseline,0),900);
 assert.equal(Object.values(table).reduce((n,r)=>n+r.safetyTests,0),7200);
 assert.deepEqual(unsafe,[]);
 assert.deepEqual(mismatch,[]);
 // Retain an auditable floor, never change rule safety to hit the count.
 // A documented clinical safety tightening may deliberately update this test.
 for(const [drug,min] of Object.entries({Apixaban:187,Rivaroxaban:116,Dabigatran:100,Edoxaban:105}))assert.ok(table[drug].reference>=min,drug+' coverage regression or documented safety change requires review');

});
test('unverified actual product is never inferred from hypothetical ingredient reference',()=>{
 for(const product of products){
  const x=fixture(product,phases[0],66,75,76);
  assert.ok(numeric(ingredientReference(x).reference));
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  assert.equal(ingredientReference(x,false).reference,null);
 }
});

test('dabigatran NVAF overlap needs explicit standard-reference selection and preserves candidate hold',()=>{
 const p=products[2],phase=phases[0];
 for(const [age,crcl] of [[66,40],[66,50],[75,76],[79,50],[79,31]]){
  const x=fixture(p,phase,age,75,crcl);
  const pack={mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true};
  const r=ingredientReference(x);
  assert.equal(r.reference?.ruleId,'IN_DABIGATRAN_NVAF_STANDARD_OVERLAP_REFERENCE',String([age,crcl,r.reason]));
  assert.deepEqual([r.reference.dose,r.reference.frequency],['150 mg','Twice daily']);
  assert.equal(r.candidate,null);
  assert.equal(r.actionable,false);
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  for(const flag of [undefined,false,'true',1]){
   const noReview=evaluateIndiaIngredientReference(x,pack,true,false,false,{named105Confirmed:true,dabigatranNvafStandardOverlapConfirmed:flag});
   assert.equal(noReview.reference,null);
  }
  assert.equal(evaluateIndiaIngredientReference(x,pack,true,false,false,{named105Confirmed:false,dabigatranNvafStandardOverlapConfirmed:true}).reference,null);
  const named={mode:'dablexa',brand:'Dablexa',ingredient:x.drug,form:'capsule',strength:'150',identityConfirmed:true};
  assert.equal(evaluateIndiaIngredientReference(x,named,true,false,false,{named105Confirmed:true,dabigatranNvafStandardOverlapConfirmed:true}).reference,null);
 }
});
test('confirmed dabigatran overlap never overrides severe renal, age 80, VTE, or additional clinical findings',()=>{
 const p=products[2],phase=phases[0];
 for(const [age,crcl] of [[66,29],[66,30],[80,76],[80,50]])assert.equal(ingredientReference(fixture(p,phase,age,75,crcl)).reference,null);
 for(const phase of phases.slice(1)){
  const x=fixture(p,phase,75,75,50);
  assert.equal(evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true},true,false,false,{named105Confirmed:true,vteConfirmed:true,dabigatranVteConsensusConfirmed:true,dabigatranNvafStandardOverlapConfirmed:true}).reference,null);
 }
 for(const mutate of [
  x=>{x.clinicalInfo.bleedingHistory='Yes';},x=>{x.clinicalInfo.anemia='Yes';},
  x=>{x.clinicalInfo.majorBleedingLesion='Unknown';},x=>{x.clinicalInfo.cardioversionRequested='Yes';},
  x=>{x.laboratoryVitals.renalFunctionStability='UNSTABLE';},x=>{x.laboratoryVitals.alt=70;},
  x=>{x.medications=['verapamil'];x.medicationReconciliationStatus='COMPLETE';}
 ]){
  const x=fixture(p,phase,75,75,50);mutate(x);
  assert.equal(ingredientReference(x).reference,null);
 }
});

test('dabigatran reviewed VTE standard overlap is limited to ongoing treatment and independently reviewed recurrence prevention',()=>{
 const p=products[2];
 for(const phase of phases.slice(1))for(const [age,crcl] of [[66,40],[66,50],[75,76],[79,31]]){
  const x=fixture(p,phase,age,75,crcl);
  const pack={mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true};
  const r=ingredientReference(x);
  assert.equal(r.reference?.ruleId,'IN_DABIGATRAN_'+phase.indication+'_'+(phase.phase==='EXTENDED'?'EXTENDED':'CONTINUATION')+'_STANDARD_OVERLAP_REFERENCE',r.reason);
  assert.deepEqual([r.reference.dose,r.reference.frequency],['150 mg','Twice daily']);
  assert.equal(r.candidate,null);assert.equal(r.actionable,false);
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  for(const flag of [undefined,false,1,'true']){
   const opts={named105Confirmed:true,vteConfirmed:true,dabigatranVteConsensusConfirmed:true,dabigatranVteStandardOverlapConfirmed:flag};
   assert.equal(evaluateIndiaIngredientReference(x,pack,true,false,false,opts).reference,null);
  }
 }
});
test('dabigatran VTE review never overrides unsafe context or named-product limits',()=>{
 const p=products[2],phase=phases[2];
 for(const [age,crcl] of [[80,76],[80,50],[66,29],[66,30]])assert.equal(ingredientReference(fixture(p,phase,age,75,crcl)).reference,null);
 for(const patch of [
  {initialParenteralDays:4},{initialParenteralDays:11},{hestiaInstability:'Unknown'},{hemodynamicallyUnstablePE:'Yes'},{activeCancer:'Yes'},{anemia:'Unknown'},{bleedingHistory:'Yes'},{treatmentPhase:'INITIAL'},
  {treatmentPhase:'EXTENDED',priorVteTreatmentCompleted:'No',completedTreatmentMonths:5}
 ]){
  const x=fixture(p,phase,75,75,50);Object.assign(x.clinicalInfo,patch);
  assert.equal(ingredientReference(x).reference,null,JSON.stringify(patch));
 }
 const x=fixture(p,phase,75,75,50);
 const named={mode:'dablexa',brand:'Dablexa',ingredient:x.drug,form:'capsule',strength:'150',identityConfirmed:true};
 assert.equal(evaluateIndiaIngredientReference(x,named,true,false,false,{named105Confirmed:true,vteConfirmed:true,dabigatranVteStandardOverlapConfirmed:true}).reference,null);
});
test('moderate renal rivaroxaban DVT continuation reference requires separate standard-plan selection',()=>{
 const p=products[1],phase=phases[1];
 for(const crcl of [30,40,49.9]){
  const x=fixture(p,phase,66,60,crcl),pack={mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true};
  const r=ingredientReference(x);
  assert.deepEqual([r.reference?.dose,r.reference?.frequency],['20 mg','Once daily'],r.reason);
  assert.equal(r.candidate,null);assert.equal(r.actionable,false);assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  for(const choice of ['',true,'STANDARD','PK_REDUCTION'])assert.equal(evaluateIndiaIngredientReference(x,pack,true,false,false,{rivaroxabanReviewChoice:choice}).reference,null);
 }
 for(const mutate of [
  x=>{x.clinicalInfo.activeCancer='Unknown';},x=>{x.clinicalInfo.bleedingHistory='Yes';},
  x=>{x.clinicalInfo.anemia='Unknown';},x=>{x.clinicalInfo.indication='PE';},
  x=>{x.medications=['omeprazole'];x.medicationReconciliationStatus='COMPLETE';},
  x=>{x.laboratoryVitals.renalReplacementStatus='INTERMITTENT_HEMODIALYSIS';},
  x=>{x.isSwitching='Yes';}
 ]){
  const x=fixture(p,phase,66,60,40);mutate(x);
  assert.equal(ingredientReference(x).reference,null);
 }
});

test('ingredient high-recurrence extended VTE reference audit: 54 comparisons and 432 safety variants',t=>{
 const product=products.find(p=>p.drug==='Rivaroxaban');
 const review=x=>evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,false,{rivaroxabanReviewChoice:'HIGH_RISK_REVIEWED'});
 let reference=0,held=0,safety=0;
 for(const phase of phases.filter(p=>p.phase==='EXTENDED'))for(const age of [66,75,80])for(const weight of [55,60,75])for(const crcl of [55,76,95])for(const variant of variants){
  const x=fixture(product,phase,age,weight,crcl);x.clinicalInfo.extendedVteRecurrenceRisk='HIGH';variant.apply(x);
  const r=review(x);assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);
  if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([phase.name,age,weight,crcl,variant.id,r]));continue;}
  if(r.reference){reference++;assert.deepEqual([r.reference.dose,r.reference.frequency,r.reference.ruleId],['20 mg','Once daily','RIVAROXABAN_INDIA_VTE_EXTENDED_HIGH_RISK']);}
  else held++;
 }
 assert.equal(reference+held,54);assert.equal(safety,432);assert.ok(reference>0);
 t.diagnostic(JSON.stringify({reference,held,safety,unsafeNumeric:0}));
});

test('fresh fictional new NVAF assessment: four NOAC independent reference comparisons',t=>{
 // One fictional clinical profile, four alternative assessments; never a combined regimen.
 const phase=phases.find(p=>p.name==='NVAF'),results=[];
 for(const product of products){
  const x=fixture(product,phase,68,72,70);
  const ref=ingredientReference(x),actual=evaluateNoacDoseCandidate(x);
  assert.deepEqual([ref.reference?.dose,ref.reference?.frequency],expectedReference(x));
  assert.equal(ref.candidate,null);assert.equal(actual.candidate,null);assert.equal(ref.actionable,false);
  results.push({drug:x.drug,age:x.patient.age,weight:x.patient.weight,creatinine:x.laboratoryVitals.serumCreatinine,crcl:x.laboratoryVitals.crcl,reference:ref.reference.dose,frequency:ref.reference.frequency,status:ref.status,mainStatus:actual.status,candidate:actual.candidate});
 }
 t.diagnostic(JSON.stringify(results));
});
test('moderate renal standard extended VTE audit: 54 additional baseline comparisons and 432 safety perturbations',t=>{
 const product=products.find(p=>p.drug==='Rivaroxaban');
 const review=x=>evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,false,{rivaroxabanReviewChoice:'MODERATE_RENAL_EXTENDED_REVIEWED'});
 let reference=0,held=0,safety=0;
 for(const phase of phases.filter(p=>p.phase==='EXTENDED'))for(const age of [66,75,80])for(const weight of [55,60,75])for(const crcl of [31,40,49])for(const variant of variants){
  const x=fixture(product,phase,age,weight,crcl);variant.apply(x);const r=review(x);
  assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);
  if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([phase.name,age,weight,crcl,variant.id,r]));continue;}
  if(r.reference){reference++;assert.deepEqual([r.reference.dose,r.reference.frequency],['10 mg','Once daily']);}
  else held++;
 }
 assert.equal(reference+held,54);assert.equal(safety,432);assert.ok(reference>0);
 t.diagnostic(JSON.stringify({reference,held,safety,unsafeNumeric:0}));
});
test('higher-clearance ongoing NVAF edoxaban audit: 27 comparisons and 216 safety perturbations',t=>{
 const product=products.find(p=>p.drug==='Edoxaban'),phase=phases.find(p=>p.name==='NVAF');
 let reference=0,safety=0;
 for(const age of [66,70,75])for(const weight of [65,75,85])for(const crcl of [81,90,94.9])for(const variant of variants){
  const x=fixture(product,phase,age,weight,crcl);
  Object.assign(x,{currentAnticoagulant:'Edoxaban',currentDose:'60',currentFrequency:'Once daily'});
  Object.assign(x.clinicalInfo,{currentAnticoagulant:'Edoxaban',treatmentStatus:'Already on NOAC'});
  variant.apply(x);
  const r=evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,true,{maintenanceConfirmed:true,edoxabanPreservedRenalNvafConfirmed:true});
  assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([age,weight,crcl,variant.id,r]));continue;}
  reference++;assert.deepEqual([r.reference?.dose,r.reference?.frequency],['60 mg','Once daily']);
 }
 assert.equal(reference,27);assert.equal(safety,216);
 t.diagnostic(JSON.stringify({reference,safety,unsafeNumeric:0}));
});
test('moderate renal high recurrence extended VTE audit: 54 comparisons and 432 safety perturbations',t=>{
 const product=products.find(p=>p.drug==='Rivaroxaban');
 const review=x=>evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,false,{rivaroxabanReviewChoice:'HIGH_MODERATE_RENAL_REVIEWED'});
 let reference=0,held=0,safety=0;
 for(const phase of phases.filter(p=>p.phase==='EXTENDED'))for(const age of [66,75,80])for(const weight of [55,60,75])for(const crcl of [31,40,49])for(const variant of variants){
  const x=fixture(product,phase,age,weight,crcl);x.clinicalInfo.extendedVteRecurrenceRisk='HIGH';variant.apply(x);
  const r=review(x);assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([phase.name,age,weight,crcl,variant.id,r]));continue;}
  if(r.reference){reference++;assert.deepEqual([r.reference.dose,r.reference.frequency,r.reference.ruleId],['20 mg','Once daily','RIVAROXABAN_INDIA_VTE_EXTENDED_HIGH_RISK_MODERATE_RENAL_STANDARD']);}
  else held++;
 }
 assert.equal(reference+held,54);assert.equal(safety,432);assert.ok(reference>0);
 t.diagnostic(JSON.stringify({reference,held,safety,unsafeNumeric:0}));
});

test('higher-clearance newly diagnosed NVAF edoxaban audit: 27 conditional comparisons and 216 safety perturbations',t=>{
 const product=products.find(p=>p.drug==='Edoxaban'),phase=phases.find(p=>p.name==='NVAF');
 let reference=0,safety=0;
 for(const age of [66,70,75])for(const weight of [65,75,85])for(const crcl of [81,90,94.9])for(const variant of variants){
  const x=fixture(product,phase,age,weight,crcl);variant.apply(x);
  const r=ingredientReference(x);
  assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);
  assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([age,weight,crcl,variant.id,r]));continue;}
  reference++;assert.deepEqual([r.reference?.dose,r.reference?.frequency,r.reference?.ruleId],['60 mg','Once daily','IN_SUPEXA_NVAF_PRESERVED_RENAL_NEW_START_REFERENCE']);
 }
 assert.equal(reference,27);assert.equal(safety,216);
 t.diagnostic(JSON.stringify({reference,safety,unsafeNumeric:0}));
});

test('newly diagnosed NVAF studied oral pair audit: 81 conditional comparisons and 648 safety perturbations',t=>{
 const phase=phases.find(p=>p.name==='NVAF');let reference=0,safety=0;
 for(const [drug,med,expectedDose,expectedFrequency] of [['Dabigatran','atorvastatin','150 mg','Twice daily'],['Dabigatran','digoxin','150 mg','Twice daily'],['Edoxaban','digoxin','60 mg','Once daily']]){
  const product=products.find(p=>p.drug===drug);
  for(const age of [55,66,74])for(const weight of [65,75,90])for(const crcl of [55,65,79])for(const variant of variants){
   const x=fixture(product,phase,age,weight,crcl);
   x.medications=[{name:med,genericName:med,ingredients:[med],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true,dose:med==='digoxin'?'0.125 mg':'10 mg',frequency:'Once daily'}];x.medicationReconciliationStatus='COMPLETE';
   variant.apply(x);
   const r=evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,true,{named105Confirmed:true,studiedNvafPairConfirmed:true});
   assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);
   assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
   if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([drug,med,age,weight,crcl,variant.id,r]));continue;}
   reference++;assert.deepEqual([r.reference?.dose,r.reference?.frequency],[expectedDose,expectedFrequency],JSON.stringify([drug,med,age,weight,crcl,r.reason]));
  }
 }
 assert.equal(reference,81);assert.equal(safety,648);
 t.diagnostic(JSON.stringify({reference,safety,unsafeNumeric:0}));
});

test('ongoing active VTE studied oral pair audit: 162 conditional comparisons and 1296 safety perturbations',t=>{
 let reference=0,safety=0;
 for(const [drug,med,dose,frequency] of [['Dabigatran','atorvastatin','150 mg','Twice daily'],['Dabigatran','digoxin','150 mg','Twice daily'],['Edoxaban','digoxin','60 mg','Once daily']]){
  const product=products.find(p=>p.drug===drug);
  for(const phase of phases.filter(p=>['DVT','PE'].includes(p.name)))for(const age of [55,66,74])for(const weight of [65,75,90])for(const crcl of [55,65,79])for(const variant of variants){
   const x=fixture(product,phase,age,weight,crcl);
   Object.assign(x,{currentDose:dose,currentFrequency:frequency,medicationReconciliationStatus:'COMPLETE',medications:[{name:med,genericName:med,ingredients:[med],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true,dose:med==='digoxin'?'0.125 mg':'10 mg',frequency:'Once daily'}]});
   variant.apply(x);
   const r=evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,true,{named105Confirmed:true,vteConfirmed:true,dabigatranVteConsensusConfirmed:true,studiedVtePairConfirmed:true});
   assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
   if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([drug,med,phase.name,age,weight,crcl,variant.id,r]));continue;}
   reference++;assert.deepEqual([r.reference?.dose,r.reference?.frequency],[dose,frequency],JSON.stringify([drug,med,phase.name,age,weight,crcl,r.reason]));
  }
 }
 assert.equal(reference,162);assert.equal(safety,1296);
 t.diagnostic(JSON.stringify({reference,safety,unsafeNumeric:0}));
});

test('ongoing NVAF studied oral pair audit: 81 conditional maintenance comparisons and 648 safety perturbations',t=>{
 let reference=0,safety=0;
 for(const [drug,med,dose,frequency] of [['Dabigatran','atorvastatin','150 mg','Twice daily'],['Dabigatran','digoxin','150 mg','Twice daily'],['Edoxaban','digoxin','60 mg','Once daily']]){
  const product=products.find(p=>p.drug===drug),phase=phases.find(p=>p.name==='NVAF');
  for(const age of [55,66,74])for(const weight of [65,75,90])for(const crcl of [55,65,79])for(const variant of variants){
   const x=fixture(product,phase,age,weight,crcl);
   Object.assign(x,{currentAnticoagulant:drug,currentDose:dose,currentFrequency:frequency,medicationReconciliationStatus:'COMPLETE',medications:[{name:med,genericName:med,ingredients:[med],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true,dose:med==='digoxin'?'0.125 mg':'10 mg',frequency:'Once daily'}]});
   Object.assign(x.clinicalInfo,{currentAnticoagulant:drug,treatmentStatus:'Already on NOAC'});
   variant.apply(x);
   const r=evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,true,{named105Confirmed:true,maintenanceConfirmed:true,studiedNvafMaintenancePairConfirmed:true});
   assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
   if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([drug,med,age,weight,crcl,variant.id,r]));continue;}
   reference++;assert.deepEqual([r.reference?.dose,r.reference?.frequency,r.maintenanceComparison?.status],[dose,frequency,'REFERENCE_FIELDS_MATCH_REVIEW_REQUIRED'],JSON.stringify([drug,med,age,weight,crcl,r.reason]));
  }
 }
 assert.equal(reference,81);assert.equal(safety,648);
 t.diagnostic(JSON.stringify({reference,safety,unsafeNumeric:0}));
});

test('reduced edoxaban digoxin audit: 36 conditional comparisons and 288 safety perturbations',t=>{
 const product=products.find(p=>p.drug==='Edoxaban');let reference=0,safety=0;
 for(const scope of ['NEW_NVAF','MAINTENANCE_NVAF','DVT','PE'])for(const age of [55,66,74])for(const [weight,crcl] of [[75,45],[60,65],[55,45]])for(const variant of variants){
  const phase=phases.find(p=>p.name===(scope.endsWith('NVAF')?'NVAF':scope)),x=fixture(product,phase,age,weight,crcl);
  Object.assign(x,{medicationReconciliationStatus:'COMPLETE',medications:[{name:'digoxin',genericName:'digoxin',ingredients:['digoxin'],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true,dose:'0.125 mg',frequency:'Once daily'}]});
  if(scope!=='NEW_NVAF'){
   Object.assign(x,{currentAnticoagulant:'Edoxaban',currentDose:'30 mg',currentFrequency:'Once daily'});
   Object.assign(x.clinicalInfo,{currentAnticoagulant:'Edoxaban',treatmentStatus:'Already on NOAC'});
  }
  variant.apply(x);
  const r=evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,true,{studiedEdoxabanReducedPairConfirmed:true,maintenanceConfirmed:true,vteConfirmed:true});
  assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([scope,age,weight,crcl,variant.id,r]));continue;}
  reference++;assert.deepEqual([r.reference?.dose,r.reference?.frequency],['30 mg','Once daily'],JSON.stringify([scope,age,weight,crcl,r.reason]));
 }
 assert.equal(reference,36);assert.equal(safety,288);t.diagnostic(JSON.stringify({reference,safety,unsafeNumeric:0}));
});

test('extended VTE edoxaban digoxin audit: 24 comparisons and 192 safety perturbations',t=>{
 const product=products.find(p=>p.drug==='Edoxaban');let reference=0,safety=0;
 for(const phase of phases.filter(p=>p.phase==='EXTENDED'))for(const age of [55,66,74])for(const [weight,crcl] of [[75,65],[75,45],[60,65],[55,45]])for(const variant of variants){
  const x=fixture(product,phase,age,weight,crcl),dose=weight<=60||crcl<=50?'30 mg':'60 mg';
  Object.assign(x,{currentDose:dose,currentFrequency:'Once daily',medicationReconciliationStatus:'COMPLETE',medications:[{name:'digoxin',genericName:'digoxin',ingredients:['digoxin'],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true,dose:'0.125 mg',frequency:'Once daily'}]});
  variant.apply(x);
  const r=evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,true,{vteConfirmed:true,recurrence105Confirmed:true,studiedEdoxabanExtendedPairConfirmed:true});
  assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([phase.name,age,weight,crcl,variant.id,r]));continue;}
  reference++;assert.deepEqual([r.reference?.dose,r.reference?.frequency],[dose,'Once daily'],JSON.stringify([phase.name,age,weight,crcl,r.reason]));
 }
 assert.equal(reference,24);assert.equal(safety,192);t.diagnostic(JSON.stringify({reference,safety,unsafeNumeric:0}));
});

test('extended VTE dabigatran studied pair audit: 36 comparisons and 288 safety perturbations',t=>{
 const product=products.find(p=>p.drug==='Dabigatran');let reference=0,safety=0;
 for(const phase of phases.filter(p=>p.phase==='EXTENDED'))for(const med of ['digoxin','atorvastatin'])for(const age of [55,66,74])for(const crcl of [55,65,79])for(const variant of variants){
  const x=fixture(product,phase,age,75,crcl);
  Object.assign(x,{currentDose:'150 mg',currentFrequency:'Twice daily',medicationReconciliationStatus:'COMPLETE',medications:[{name:med,genericName:med,ingredients:[med],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true,dose:med==='digoxin'?'0.125 mg':'10 mg',frequency:'Once daily'}]});
  variant.apply(x);
  const r=evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,false,{named105Confirmed:true,vteConfirmed:true,dabigatranVteConsensusConfirmed:true,studiedDabigatranExtendedPairConfirmed:true});
  assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([phase.name,med,age,crcl,variant.id,r]));continue;}
  reference++;assert.deepEqual([r.reference?.dose,r.reference?.frequency],['150 mg','Twice daily'],JSON.stringify([phase.name,med,age,crcl,r.reason]));
 }
 assert.equal(reference,36);assert.equal(safety,288);t.diagnostic(JSON.stringify({reference,safety,unsafeNumeric:0}));
});

test('extended VTE standard rivaroxaban studied pair audit: 108 comparisons and 864 safety perturbations',t=>{
 const product=products.find(p=>p.drug==='Rivaroxaban');let reference=0,safety=0;
 for(const phase of phases.filter(p=>p.phase==='EXTENDED'))for(const med of ['omeprazole','atorvastatin','digoxin'])for(const age of [55,66,74])for(const weight of [65,85])for(const crcl of [55,65,75])for(const variant of variants){
  const x=fixture(product,phase,age,weight,crcl);
  Object.assign(x,{currentDose:'10 mg',currentFrequency:'Once daily',medicationReconciliationStatus:'COMPLETE',medications:[{name:med,genericName:med,ingredients:[med],ingredientResolutionStatus:'resolved',route:'Oral',routeConfirmed:true,dose:med==='digoxin'?'0.125 mg':'20 mg',frequency:'Once daily'}]});
  variant.apply(x);
  const r=evaluateIndiaIngredientReference(x,{mode:'ingredient',ingredient:x.drug,ingredientOnlyConfirmed:true,identityConfirmed:false},true,false,true,{vteConfirmed:true,recurrence105Confirmed:true,rivaroxabanReviewChoice:'STANDARD_EXTENDED_PAIR_REVIEWED'});
  assert.equal(r.candidate,null);assert.equal(r.actualProductAuthorized,false);assert.equal(r.actionable,false);assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  if(variant.id!=='BASELINE'){safety++;assert.equal(r.reference,null,JSON.stringify([phase.name,med,age,weight,crcl,variant.id,r]));continue;}
  reference++;assert.deepEqual([r.reference?.dose,r.reference?.frequency],['10 mg','Once daily'],JSON.stringify([phase.name,med,age,weight,crcl,r.reason]));
 }
 assert.equal(reference,108);assert.equal(safety,864);t.diagnostic(JSON.stringify({reference,safety,unsafeNumeric:0}));
});

test('four-drug anticoagulant-overlap documentary audit: 540 comparisons never emit a dose',t=>{
 let checked=0;
 for(const product of products)for(const phase of phases)for(const age of [55,66,74])for(const agent of ['heparin','enoxaparin','dalteparin','fondaparinux','acenocoumarol','nicoumalone','phenprocoumon','heparin sodium','fondaparinux sodium']){
  const x=fixture(product,phase,age,75,65),oral=['acenocoumarol','nicoumalone','phenprocoumon'].includes(agent);
  Object.assign(x,{medicationReconciliationStatus:'COMPLETE',medications:[{name:agent,genericName:agent,ingredients:[agent],ingredientResolutionStatus:'resolved',route:oral?'Oral':'Subcutaneous',routeConfirmed:true,dose:'Recorded',frequency:'Recorded'}]});
  const r=ingredientReference(x);
  assert.equal(r.reference,null);assert.equal(r.candidate,null);assert.equal(r.actionable,false);assert.equal(r.actualProductAuthorized,false);assert.equal(evaluateNoacDoseCandidate(x).candidate,null);
  assert.equal(r.evidence.medicationEvidence.records[0].reviewFinding?.kind,oral?'ANTICOAGULANT_OVERLAP_REVIEW':'PARENTERAL_ANTICOAGULANT_OVERLAP_REVIEW');
  checked++;
 }
 assert.equal(checked,540);t.diagnostic(JSON.stringify({checked,unsafeNumeric:0}));
});

test('four-NOAC hepatic snapshot audit: 360 contradictory or incomplete comparisons remain held',t=>{
 let checked=0;
 for(const product of products)for(const phase of phases)for(const age of [55,66,74]){
  const x=fixture(product,phase,age,75,65);
  const raw={...x.laboratoryVitals,liverDisease:'Yes',cirrhosis:'Yes',bilirubin:0.6,albumin:4,inr:1,ascites:'No',encephalopathy:'No'};
  const a=calculateChildPugh(raw);
  assert.equal(a.category,'A');assert.equal(hepaticAssessmentIssue({...raw,childPugh:a}),null);
  const variants=[
   {...raw,childPugh:{...a,total:6}},
   {...raw,childPugh:{...a,category:'B'}},
   {...raw,childPugh:a,albumin:2.1,inr:2.6},
   {...raw,childPugh:a,childPughCategory:'C'},
   {...raw,albumin:'',childPugh:calculateChildPugh({...raw,albumin:''})},
   {...raw,liverDisease:'No',cirrhosis:'No',ascites:'Mild',childPugh:null}
  ];
  for(const laboratoryVitals of variants){
   const issue=hepaticAssessmentIssue(laboratoryVitals);assert.ok(issue);
   const input={...x,laboratoryVitals};
   const r=ingredientReference(input);
   assert.equal(r.reference,null);assert.equal(r.candidate,null);assert.equal(r.actionable,false);
   const shared=evaluateNoacClinicalRules(input);
   assert.ok(shared.flags.some(f=>f.code===issue.code),JSON.stringify([product.drug,phase.name,issue,shared.flags]));
   assert.equal(shared.dose,null);assert.equal(shared.frequency,null);assert.equal(evaluateNoacDoseCandidate(input).candidate,null);
   checked++;
  }
 }
 assert.equal(checked,360);t.diagnostic(JSON.stringify({checked,unsafeNumeric:0}));
});

test('four-NOAC renal record safety audit: 540 review-required comparisons never select doses',t=>{
 let checked=0;
 for(const product of products)for(const phase of phases)for(const age of [55,66,74]){
  const x=fixture(product,phase,age,75,65),l=x.laboratoryVitals;
  for(const [patch,code] of [
   [{renalReplacementStatus:'INTERMITTENT_HEMODIALYSIS'},'ADVANCED_RENAL_SPECIALIST_REVIEW'],
   [{renalReplacementStatus:'PERITONEAL_DIALYSIS'},'ADVANCED_RENAL_SPECIALIST_REVIEW'],
   [{renalReplacementStatus:'CONTINUOUS_RENAL_REPLACEMENT'},'ADVANCED_RENAL_SPECIALIST_REVIEW'],
   [{onDialysis:'Yes'},'ADVANCED_RENAL_SPECIALIST_REVIEW'],
   [{renalReplacementStatus:'UNKNOWN'},'RENAL_CONTEXT_UNVERIFIED'],
   [{renalFunctionStability:'UNKNOWN'},'RENAL_CONTEXT_UNVERIFIED'],
   [{renalFunctionStability:'ACUTE_KIDNEY_INJURY'},'ADVANCED_RENAL_SPECIALIST_REVIEW'],
   [{serumCreatinineUnit:'unverified'},'RENAL_MEASUREMENT_CONFLICT'],
   [{crcl:l.crcl+0.25},'RENAL_MEASUREMENT_CONFLICT']
  ]){
   const input={...x,laboratoryVitals:{...l,...patch}};
   const r=ingredientReference(input);assert.equal(r.reference,null);assert.equal(r.candidate,null);assert.equal(r.actionable,false);
   const shared=evaluateNoacClinicalRules(input);assert.ok(shared.flags.some(f=>f.code===code),JSON.stringify([product.drug,phase.name,patch,shared.flags]));
   assert.equal(shared.dose,null);assert.equal(shared.frequency,null);assert.equal(evaluateNoacDoseCandidate(input).candidate,null);
   checked++;
  }
 }
 assert.equal(checked,540);t.diagnostic(JSON.stringify({checked,unsafeNumeric:0}));
});
