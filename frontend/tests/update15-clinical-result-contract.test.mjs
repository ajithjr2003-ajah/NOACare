import test from 'node:test';
import assert from 'node:assert/strict';
import { createDoseCandidateFromRuleResult } from '../src/components/noacDoseCandidateEngine.js';
import { getDisplayableDoseCandidate } from '../src/components/doseCandidateDisplayGuard.js';

const clean = () => ({
  drug: 'Apixaban', status: 'DOSE_SUGGESTION_AVAILABLE', clinicalStatus: 'INFO',
  dose: '5 mg', frequency: 'Twice daily', doseGenerated: true,
  ddiScreeningStatus: 'COMPLETED', flags: [],
  raw: { sourceProfile: 'SYNTHETIC_TEST_ONLY', indication: 'NVAF', route: 'Oral' }
});
const review = changes => createDoseCandidateFromRuleResult({ ...clean(), ...changes }, { region: 'USA' });
const hold = changes => {
  const result = review(changes);
  assert.equal(result.candidate, null, 'provisional candidate must not be emitted, even internally');
  assert.equal(getDisplayableDoseCandidate(result), null);
  assert.equal(result.requiresClinicianApproval, true);
  assert.equal(result.actionable, false);
};

test('Update15: valid provisional engine result remains a non-order clinician review', () => {
  const result = review({});
  assert.equal(result.candidate.dose, '5 mg');
  assert.equal(getDisplayableDoseCandidate(result).frequency, 'Twice daily');
  assert.equal(result.actionable, false);
  assert.equal(result.automatedPrescribing, false);
});
test('Update15: missing clinical alert array cannot imply a clean clinical review', () => {
  for (const flags of [undefined, null, false, 'INFO', {}]) hold({ flags });
});
test('Update15: an INFO array cannot be used as a flag severity', () => hold({ flags: [{ severity: ['INFO'] }] }));
test('Update15: a custom object cannot be used as an INFO flag severity', () =>
  hold({ flags: [{ severity: { toString: () => 'INFO' } }] }));
test('Update15: blocking clinical severity overrides informational display severity', () =>
  hold({ flags: [{ severity: 'INFO', clinicalSeverity: 'BLOCK' }] }));
test('Update15: unrecognized clinical severity with INFO display must hold', () =>
  hold({ flags: [{ severity: 'INFO', clinicalSeverity: 'UNKNOWN' }] }));
test('Update15: malformed clinical severity array with INFO display must hold', () =>
  hold({ flags: [{ severity: 'INFO', clinicalSeverity: ['INFO'] }] }));
test('Update15: malformed flag record cannot be treated as informational', () => {
  for (const flags of [[null], [[]], [false], ['INFO']]) hold({ flags });
});
test('Update15: structured dose cannot be coerced into a patient-specific candidate', () =>
  hold({ dose: ['5 mg'] }));
test('Update15: custom-stringified dose cannot be coerced into a candidate', () =>
  hold({ dose: { toString: () => '5 mg' } }));
test('Update15: frequency arrays and objects cannot produce a candidate', () => {
  for (const frequency of [['Twice daily'], { toString: () => 'Twice daily' }]) hold({ frequency });
});
test('Update15: malformed engine status cannot be interpreted as a clean status', () => {
  for (const status of [['DOSE_SUGGESTION_AVAILABLE'], {}, null, '']) hold({ status });
});
