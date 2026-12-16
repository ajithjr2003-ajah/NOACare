import assert from 'node:assert/strict';
import { applyUniversalReviewGates } from './noacClinicalRuleAdapter.js';

const context = {
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  unresolvedMedicationCount: 0,
  activeBleedingKnown: true,
  activeBleeding: false,
  clinicalInfo: {
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No'
  },
  additionalSafety: {
    triplePositiveAPS: 'No',
    hepaticCoagulopathy: 'No',
    severeHypersensitivity: 'No',
    breastfeeding: 'No'
  },
  patient: { age: 65, sex: 'male' },
  region: 'USA',
  crcl: 80
};

const reviewResult = {
  drug: 'Apixaban',
  status: 'ASSESSMENT_ALLOWED',
  dose: '5 mg',
  frequency: 'Twice daily',
  doseGenerated: true,
  flags: [{ severity: 'REVIEW', code: 'TEST_WARNING', message: 'A review warning exists.' }],
  raw: {
    status: 'ASSESSMENT_ALLOWED',
    dose: '5 mg',
    frequency: 'Twice daily',
    doseGenerated: true,
    instructions: ['Candidate instruction']
  }
};

const reviewed = applyUniversalReviewGates(reviewResult, context);
assert.equal(reviewed.dose, null);
assert.equal(reviewed.frequency, null);
assert.equal(reviewed.doseGenerated, false);
assert.equal(reviewed.raw.dose, null);
assert.equal(reviewed.raw.frequency, null);
assert.equal(reviewed.raw.doseGenerated, false);
assert.deepEqual(reviewed.raw.instructions, []);
assert.equal(reviewed.status, 'MANUAL_REVIEW_REQUIRED');

console.log('PASS: any non-informational review flag suppresses dose, frequency and instructions.');
