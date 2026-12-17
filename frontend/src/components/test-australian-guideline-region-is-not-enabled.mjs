import assert from 'node:assert/strict';
import { applyUniversalReviewGates } from './noacClinicalRuleAdapter.js';

const result = {
  drug: 'Apixaban',
  status: 'ASSESSMENT_ALLOWED',
  dose: '5 mg',
  frequency: 'Twice daily',
  doseGenerated: true,
  flags: []
};

const gated = applyUniversalReviewGates(result, {
  region: 'Australia',
  patient: { age: 65, sex: 'male' },
  crcl: 75,
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  activeBleedingKnown: true,
  activeBleeding: false,
  clinicalInfo: { mechanicalValve: 'No', rheumaticMitralStenosis: 'No' },
  additionalSafety: {
    triplePositiveAPS: 'No',
    hepaticCoagulopathy: 'No',
    severeHypersensitivity: 'No'
  }
});

assert.ok(gated.flags.some((flag) => flag.code === 'REGION_NOT_CONFIGURED'));
assert.equal(gated.dose, null);
assert.equal(gated.frequency, null);
assert.equal(gated.doseGenerated, false);
assert.equal(gated.automatedPrescribing, false);
console.log('PASS: Australia is not an enabled NOACare prescribing region; any pre-existing dose is suppressed.');
