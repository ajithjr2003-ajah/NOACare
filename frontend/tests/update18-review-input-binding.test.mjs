import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeReviewInputBinding, reviewInputBindingIssue } from '../src/components/reviewInputBinding.mjs';

const fixture = () => ({
  patient: { age: 68, sex: 'female', height: 161, weight: 63, patientId: 'DO-NOT-DUPLICATE' },
  clinicalInfo: { indication: 'DVT', treatmentStatus: 'Newly diagnosed', treatmentPhase: 'TREATMENT',
    apixabanTreatmentDay: 7, activeMajorBleeding: 'No' },
  laboratoryVitals: { serumCreatinine: '1.02', crcl: 52.5001, activeBleeding: 'No', renalFunctionStability: 'STABLE' },
  medicationDetails: { noacUnderAssessment: 'Apixaban', isSwitching: 'No', currentAnticoagulant: 'None',
    currentDose: '', currentFrequency: '', medications: [{ name: 'atorvastatin', genericName: 'atorvastatin' }],
    medicationReconciliationStatus: 'COMPLETE' }
});

test('Update18: identical clinical evidence is a stable review binding', () => {
  const data = fixture();
  const binding = makeReviewInputBinding(data);
  assert.ok(binding?.length > 10);
  assert.equal(reviewInputBindingIssue(binding, structuredClone(data)), null);
});
test('Update18: clinical history key order cannot invalidate identical review inputs', () => {
  const f = fixture();
  const b = makeReviewInputBinding(f);
  f.clinicalInfo = Object.fromEntries(Object.entries(f.clinicalInfo).reverse());
  f.laboratoryVitals = Object.fromEntries(Object.entries(f.laboratoryVitals).reverse());
  assert.equal(reviewInputBindingIssue(b, f), null);
});
test('Update18: patient identifiers are never duplicated in the review binding', () => {
  const b = makeReviewInputBinding(fixture());
  assert.doesNotMatch(b, /DO-NOT-DUPLICATE/);
});
test('Update18: day-7 to day-8 clinical phase transition invalidates old candidate', () => {
  const f = fixture();const b = makeReviewInputBinding(f);
  f.clinicalInfo.apixabanTreatmentDay = 8;
  assert.match(reviewInputBindingIssue(b, f), /changed/);
});
test('Update18: switching from treatment to extended phase invalidates old candidate', () => {
  const f = fixture();const b = makeReviewInputBinding(f);
  f.clinicalInfo.treatmentPhase = 'EXTENDED';
  assert.match(reviewInputBindingIssue(b, f), /changed/);
});
test('Update18: change in measured serum creatinine invalidates prior result', () => {
  const f = fixture();const b = makeReviewInputBinding(f);
  f.laboratoryVitals.serumCreatinine = '1.03';
  assert.match(reviewInputBindingIssue(b, f), /changed/);
});
test('Update18: unrounded renal estimate is significant even when display rounds the same', () => {
  const f = fixture();const b = makeReviewInputBinding(f);
  f.laboratoryVitals.crcl = 52.5002;
  assert.match(reviewInputBindingIssue(b, f), /changed/);
});
test('Update18: changes to age and bodyweight invalidate dose review', () => {
  for (const key of ['age', 'weight', 'sex', 'height']) {
    const f = fixture();const b = makeReviewInputBinding(f);
    f.patient[key] = key === 'sex' ? 'male' : 20;
    assert.ok(reviewInputBindingIssue(b, f), key);
  }
});
test('Update18: adding or changing concomitant medicines invalidates DDI review', () => {
  const f = fixture();const b = makeReviewInputBinding(f);
  f.medicationDetails.medications.push({name:'amiodarone'});
  assert.match(reviewInputBindingIssue(b,f), /changed/);
});
test('Update18: changing reconciliation status invalidates DDI and dose reviews', () => {
  const f = fixture();const b = makeReviewInputBinding(f);
  f.medicationDetails.medicationReconciliationStatus = 'INCOMPLETE';
  assert.match(reviewInputBindingIssue(b,f), /changed/);
});
test('Update18: modifying switching and last-dose details invalidates a prior review', () => {
  for (const key of ['isSwitching', 'lastDoseTime', 'currentDose', 'newAnticoagulant']) {
    const f=fixture();const b=makeReviewInputBinding(f);
    f.medicationDetails[key]='Changed';
    assert.match(reviewInputBindingIssue(b,f), /changed/, key);
  }
});
test('Update18: absent, malformed or oversized binding cannot clear a review', () => {
  for(const binding of [null,undefined,[],{},'','{}', 'x'.repeat(65537)])
    assert.ok(reviewInputBindingIssue(binding,fixture()));
});
test('Update18: cyclic input and nonfinite numbers cannot create an apparently valid binding', () => {
  const f=fixture(); f.clinicalInfo.cycle=f.clinicalInfo;
  assert.equal(makeReviewInputBinding(f),null);
  delete f.clinicalInfo.cycle; f.laboratoryVitals.crcl=Infinity;
  assert.equal(makeReviewInputBinding(f),null);
});
test('Update18: Step 4 binds both results; Step 5 checks binding; not just a metadata helper', () => {
  const med=readFileSync(new URL('../src/components/MedicationDetails.jsx',import.meta.url),'utf8');
  const result=readFileSync(new URL('../src/components/AssessmentReviewResult.jsx',import.meta.url),'utf8');
  assert.match(med, /reviewInputBinding = makeReviewInputBinding/);
  assert.match(med, /interactionReviewRef\.current = \{ \.\.\.boundInteractionReview/);
  assert.match(med, /doseCandidateReviewRef\.current = boundDoseCandidateReview/);
  assert.match(result, /reviewInputBindingIssue\(result\.reviewInputBinding/);
  assert.match(result, /reviewInputBindingIssue\(result\?\.reviewInputBinding/);
});
test('Update18: undefined optional fields have the same meaning before and after JSON persistence', () => {
  const f = fixture(); f.clinicalInfo.optional = undefined;
  const b = makeReviewInputBinding(f);
  const stored = JSON.parse(JSON.stringify(f));
  assert.equal(reviewInputBindingIssue(b, stored), null);
});
