import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewIndiaAbbottDabigatranEvidence as review, ABBOTT_DABIGATRAN_REVIEW_SOURCE as source } from '../src/clinicalRules/indiaAbbottDabigatranEvidenceReview.mjs';

const baseCard = Object.freeze({ drug: 'Dabigatran', clinicalRegion: 'INDIA', status: 'EVIDENCE_SUPPORTED',
  dose: '150 mg', frequency: 'Twice daily (swallow capsule whole)', requiresClinicianApproval: true, automatedPrescribing: false,
  evidenceTraceability: { indication: 'NVAF' } });
const base = { existingCard: baseCard, indication: 'NVAF', age: 66, crcl: 76.2,
  dialysis: false, activeBleeding: false, medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  medications: [], productApplicabilityVerified: true };
const assertNoDose = (r) => { assert.equal(r.dose, null); assert.equal(r.frequency, null);
  assert.equal(r.runtimeApproved, false); assert.equal(r.automatedPrescribing, false);
  assert.equal(r.requiresClinicianApproval, true); };
test('Abbott is selected as documentary primary only', () => {
  assert.equal(source.selectedPrimaryForEvidenceReview, true); assert.equal(source.runtimeApproved, false);
  const r = review(base); assert.equal(r.status, 'DOCUMENTARY_CONCORDANCE_ONLY'); assertNoDose(r);
});
for (const crcl of [null, NaN, Infinity, -1, 14.9, 15, 29.9, 30, 30.1, 49.9, 50, '75']) {
  test('renal review ' + String(crcl), () => { const r = review({...base, crcl});
    assert.ok(r.reasons.includes('RENAL_RULE_REVIEW_REQUIRED')); assert.equal(r.status,'REVIEW_REQUIRED'); assertNoDose(r); });
}
for (const [field, value] of [['dialysis',true],['dialysis',undefined],['activeBleeding',true],['activeBleeding',undefined],
  ['productApplicabilityVerified',false],['age',17],['age',75],['age',80],['age',null],
  ['medications',['verapamil']],['medications',['dronedarone','ketoconazole']],['medications',null],
  ['medicationReconciliationStatus','UNKNOWN'],['indication','LVT']]) {
  test(field + ' ' + String(value), () => { const r=review({...base,[field]:value});
    assert.equal(r.status,'REVIEW_REQUIRED'); assertNoDose(r); });
}
for (const status of ['REFERENCE_ONLY','CONDITIONAL_DOSING','CONTRAINDICATED_OR_NOT_RECOMMENDED',undefined]) {
  test('existing hold stays held ' + status, () => { const r=review({...base,existingCard:{...baseCard,status}});
    assert.equal(r.status,'REVIEW_REQUIRED'); assertNoDose(r); });
}
for (const indication of ['NVAF','DVT','PE','EXTENDED_VTE']) {
  test(indication + ' comparison is non-prescribing', () => {
    const r=review({...base, indication, existingCard:{...baseCard,evidenceTraceability:{indication}},
      initialParenteralDays:7,priorVteTreatmentCompleted:true});
    assert.equal(r.status,'DOCUMENTARY_CONCORDANCE_ONLY'); assertNoDose(r);
  });
}
test('missing VTE prerequisites stay in review', () => {
  for (const [indication, extra] of [['DVT',{initialParenteralDays:4}],['PE',{initialParenteralDays:11}],['EXTENDED_VTE',{priorVteTreatmentCompleted:false}]]) {
    const r=review({...base,indication,existingCard:{...baseCard,evidenceTraceability:{indication}},...extra});
    assert.equal(r.status,'REVIEW_REQUIRED'); assertNoDose(r);
  }
});
test('reduced and differently attributed existing regimen do not pass', () => {
  for (const existingCard of [{...baseCard,dose:'110 mg'}, {...baseCard,evidenceTraceability:{indication:'DVT'}}, {...baseCard,clinicalRegion:'USA'}]) {
    const r=review({...base,existingCard}); assert.equal(r.status,'REVIEW_REQUIRED'); assertNoDose(r);
  }
});
test('missing entire input fails closed', () => { const r=review(); assert.equal(r.status,'REVIEW_REQUIRED'); assertNoDose(r); });
