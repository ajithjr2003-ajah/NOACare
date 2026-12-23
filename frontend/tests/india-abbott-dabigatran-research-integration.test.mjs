import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAllIndiaHybridNoacs } from '../src/components/indiaHybridAdaptiveEngine.mjs';
import { evaluateIndiaAbbottDabigatranResearch } from '../src/components/indiaAbbottDabigatranResearchEngine.mjs';
const base = () => ({
  regulatoryRegion:'India',
  patient:{age:66,sex:'male',height:170,weight:74,creatinine:'1.0',liverStatus:'Normal'},
  clinicalInfo:{indication:'NVAF',treatmentStatus:'Newly diagnosed',currentAnticoagulant:'None',activeMajorBleeding:'No',majorBleedingLesion:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',antiphospholipidSyndrome:'No',pregnancy:'No'},
  laboratoryVitals:{serumCreatinine:'1.0',crcl:76.2,activeBleeding:'No',onDialysis:'No',renalFunctionStability:'Stable'},
  medications:[],medicationReconciliationStatus:'EMPTY_CONFIRMED',
  additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No'}
});
const check = (input, expected, options={productApplicabilityVerified:true}) => {
  const original = structuredClone(input);
  const before = evaluateAllIndiaHybridNoacs(input);
  const r = evaluateIndiaAbbottDabigatranResearch(input,options);
  assert.equal(r.status, expected);
  assert.equal(r.dose,null); assert.equal(r.frequency,null);
  assert.equal(r.referenceUseOnly,true); assert.equal(r.runtimeApproved,false);
  assert.equal(r.automatedPrescribing,false);
  assert.equal(r.baselineInputDigest,before.inputDigest);
  assert.deepEqual(input,original);
  assert.deepEqual(evaluateAllIndiaHybridNoacs(input),before);
  return r;
};
test('real main engine, standard concordant result stays research-only',()=>check(base(),'DOCUMENTARY_CONCORDANCE_ONLY'));
test('product applicability is not inferred',()=>check(base(),'REVIEW_REQUIRED',{}));
test('explicit active bleeding preserves hold',()=>{const i=base();i.clinicalInfo.activeMajorBleeding='Yes';check(i,'REVIEW_REQUIRED')});
test('missing bleeding cannot become negative',()=>{const i=base();delete i.clinicalInfo.activeMajorBleeding;delete i.laboratoryVitals.activeBleeding;check(i,'REVIEW_REQUIRED')});
test('severe renal impairment remains held',()=>{const i=base();i.patient.creatinine='4';i.laboratoryVitals.serumCreatinine='4';i.laboratoryVitals.crcl=19;check(i,'REVIEW_REQUIRED')});
test('missing dialysis status is not false',()=>{const i=base();delete i.laboratoryVitals.onDialysis;check(i,'REVIEW_REQUIRED')});
test('dialysis remains held',()=>{const i=base();i.laboratoryVitals.onDialysis='Yes';check(i,'REVIEW_REQUIRED')});
test('elderly rule differences receive review',()=>{const i=base();i.patient.age=82;check(i,'REVIEW_REQUIRED')});
test('Dablexa existing evidence hold is never upgraded',()=>{const i=base();i.productSelections={dabigatran:{selectionMode:'primary',productProfile:'DABLEXA'}};check(i,'REVIEW_REQUIRED')});
test('Afogatran hold is never upgraded',()=>{const i=base();i.productSelections={dabigatran:{selectionMode:'primary',productProfile:'AFOGATRAN'}};check(i,'REVIEW_REQUIRED')});
test('LVT remains specialist-review only',()=>{const i=base();i.clinicalInfo.indication='LVT';check(i,'REVIEW_REQUIRED')});
test('interaction list cannot pass as empty',()=>{const i=base();i.medications=[{name:'dronedarone'}];i.medicationReconciliationStatus='COMPLETE';check(i,'REVIEW_REQUIRED')});
