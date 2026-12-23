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

const integrated = (input) => {
  const before = structuredClone(input);
  const result = evaluateAllIndiaHybridNoacs(input);
  assert.deepEqual(input,before);
  const card = result.cards.find((c)=>c.drug==='Dabigatran');
  const review = card.abbottDocumentaryReview;
  assert.equal(review.source.selectedPrimaryForEvidenceReview,true);
  assert.equal(review.status,'REVIEW_REQUIRED'); // no runtime pack approval
  assert.ok(review.reasons.includes('PRODUCT_APPLICABILITY_UNVERIFIED'));
  assert.equal(review.runtimeApproved,false);
  assert.equal(review.dose,null);
  assert.equal(review.frequency,null);
  assert.equal(review.baselineStatus,card.status);
  assert.equal(review.baselineInputDigest,result.inputDigest);
  assert.equal(review.automatedPrescribing,false);
  for(const other of result.cards.filter((c)=>c.drug!=='Dabigatran')){
    assert.equal(Object.hasOwn(other,'abbottDocumentaryReview'),false);
  }
  return {card,review};
};
test('main engine has a documentary reference without replacing existing source or dose',()=>{
  const {card,review}=integrated(base());
  assert.equal(card.status,'EVIDENCE_SUPPORTED');
  assert.equal(card.dose,'150 mg');
  assert.equal(card.evidenceTraceability.ruleId,'IN_HYB_DAB_NVAF_STD_12');
  assert.equal(review.regimenConcordance,'DOCUMENTARY_MATCH');
});
for(const indication of ['DVT','PE']){
  for(const days of [4,5,7,10,11]){
    test('actual '+indication+' lead-in '+days,()=>{
      const i=base();i.clinicalInfo.indication=indication;i.clinicalInfo.initialParenteralDays=days;
      const {review}=integrated(i);
      assert.equal(review.regimenConcordance,days>=5&&days<=10?'DOCUMENTARY_MATCH':'REVIEW_REQUIRED');
    });
  }
}
test('extended VTE is not validated by an acute-phase combined rule',()=>{
  const i=base();i.clinicalInfo.indication='EXTENDED_VTE';i.clinicalInfo.priorVteTreatmentCompleted='Yes';
  const {review}=integrated(i);
  assert.equal(review.regimenConcordance,'REVIEW_REQUIRED');
});
test('a conflicting second medication list is not treated as empty',()=>{
  const i=base();i.medicationDetails={medications:[{name:'dronedarone'}]};
  assert.equal(integrated(i).review.regimenConcordance,'REVIEW_REQUIRED');
});
test('unknown renal stability cannot establish concordance',()=>{
  const i=base();delete i.laboratoryVitals.renalFunctionStability;
  assert.equal(integrated(i).review.regimenConcordance,'REVIEW_REQUIRED');
});
test('input product approval claims cannot bypass product evidence gates',()=>{
  const i=base();i.productApplicabilityVerified=true;
  i.productSelections={dabigatran:{selectionMode:'primary',productProfile:'DABLEXA',productApplicabilityVerified:true}};
  const {card,review}=integrated(i);
  assert.equal(card.dose,null);assert.equal(review.regimenConcordance,'REVIEW_REQUIRED');
});
for(const profile of ['DABLEXA','AFOGATRAN']){
  test(profile+' holds preserved in main engine with Abbott review',()=>{
    const i=base();i.productSelections={dabigatran:{selectionMode:'primary',productProfile:profile}};
    const {card,review}=integrated(i);
    assert.notEqual(card.status,'EVIDENCE_SUPPORTED');assert.equal(card.dose,null);
    assert.equal(review.regimenConcordance,'REVIEW_REQUIRED');
  });
}
