import assert from 'node:assert/strict';
import { resolveActiveBleeding, applyUniversalReviewGates } from './noacClinicalRuleAdapter.js';

// Bleeding resolution: both independent sources must explicitly say No.
assert.deepEqual(resolveActiveBleeding(['No', 'No']), { active: false, known: true });
assert.deepEqual(resolveActiveBleeding(['Yes', 'No']), { active: true, known: true });
assert.deepEqual(resolveActiveBleeding(['No', 'Unknown']), { active: false, known: false });
assert.deepEqual(resolveActiveBleeding(['No']), { active: false, known: false });
assert.deepEqual(resolveActiveBleeding([]), { active: false, known: false });
assert.deepEqual(resolveActiveBleeding([false, false]), { active: false, known: true });
assert.deepEqual(resolveActiveBleeding([true, false]), { active: true, known: true });

// Keep every unrelated universal gate satisfied so these tests isolate the
// drug-engine status handling.
const safeContext = {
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
  patient: { age: 50, sex: 'Male' },
  region: 'India',
  crcl: 90
};

for (const blockedResult of [
  {
    status: 'CONTRAINDICATED',
    dose: '5 mg',
    frequency: 'Twice daily',
    doseGenerated: true,
    flags: []
  },
  {
    status: 'MANUAL_REVIEW_REQUIRED',
    dose: '5 mg',
    frequency: 'Twice daily',
    doseGenerated: true,
    flags: [],
    raw: { status: 'BLOCK_AND_CLINICIAN_REVIEW', dose: '5 mg', frequency: 'Twice daily', doseGenerated: true }
  }
]) {
  const reviewed = applyUniversalReviewGates(blockedResult, safeContext);
  assert.equal(reviewed.dose, null);
  assert.equal(reviewed.frequency, null);
  assert.equal(reviewed.doseGenerated, false);
  assert.equal(reviewed.status, 'BLOCK_AND_CLINICIAN_REVIEW');
  assert.ok(reviewed.flags.some((flag) =>
    flag.code === 'DRUG_ENGINE_BLOCKING_STATUS' && flag.severity === 'BLOCK'
  ));
  if (reviewed.raw) {
    assert.equal(reviewed.raw.dose, null);
    assert.equal(reviewed.raw.frequency, null);
    assert.equal(reviewed.raw.doseGenerated, false);
  }
}

console.log('PASS: bleeding confirmation and drug-engine blocking-status regression tests.');
