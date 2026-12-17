import assert from 'node:assert/strict';
import {
  evaluateNoacClinicalRules,
  applyUniversalReviewGates,
  resolveActiveBleeding,
} from './noacClinicalRuleAdapter.js';

const DRUGS = ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'];
const base = () => ({
  patient: { age: 65, weight: 75, sex: 'Male' },
  clinicalInfo: {
    indication: 'NVAF',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No',
  },
  laboratoryVitals: {
    activeBleeding: 'No',
    crcl: 80,
    serumCreatinine: 1.0,
    childPughCategory: 'A',
    liverDisease: 'No',
    cirrhosis: 'No',
  },
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  region: 'India',
  apixabanProfile: 'DR_REDDY_PI',
  additionalSafety: {
    severeHypersensitivity: 'No',
    hepaticCoagulopathy: 'No',
    triplePositiveAPS: 'No',
    breastfeeding: 'No',
    liverDiseaseExpectedImpactOnSurvival: 'No',
  },
});

function evaluate(drug, overrides = {}) {
  const input = base();
  for (const [key, value] of Object.entries(overrides)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      input[key] = { ...input[key], ...value };
    } else input[key] = value;
  }
  return evaluateNoacClinicalRules({ drug, ...input });
}

function hasCode(result, code) {
  return result?.flags?.some((flag) => flag?.code === code) === true;
}
function assertSuppressed(result, label) {
  assert.equal(result.dose ?? null, null, `${label}: dose must be null`);
  assert.equal(result.frequency ?? null, null, `${label}: frequency must be null`);
  assert.notEqual(result.doseGenerated, true, `${label}: doseGenerated must not be true`);
}

let checks = 0;
function check(name, fn) {
  fn();
  checks += 1;
  console.log(`PASS: ${name}`);
}

check('bleeding resolver requires both independent No answers', () => {
  assert.deepEqual(resolveActiveBleeding(['No', 'No']), { active: false, known: true });
  assert.deepEqual(resolveActiveBleeding(['No']), { active: false, known: false });
  assert.deepEqual(resolveActiveBleeding(['No', 'Unknown']), { active: false, known: false });
  assert.deepEqual(resolveActiveBleeding([undefined, undefined]), { active: false, known: false });
  assert.deepEqual(resolveActiveBleeding(['Yes', 'No']), { active: true, known: true });
});

for (const drug of DRUGS) {
  check(`${drug}: unknown bleeding status forces review and suppresses dose`, () => {
    const result = evaluate(drug, {
      clinicalInfo: { activeMajorBleeding: 'No' },
      laboratoryVitals: { activeBleeding: 'Unknown' },
    });
    assert.ok(
      result.flags.some((flag) =>
        /active bleeding status is not confirmed negative/i.test(String(flag.message || '')) &&
        ['REVIEW', 'BLOCK'].includes(String(flag.severity || '').toUpperCase())
      ),
      `${drug}: unknown active bleeding must produce a review/block flag`
    );
    assertSuppressed(result, `${drug} unknown bleeding`);
  });

  check(`${drug}: positive bleeding in either source blocks routine assessment`, () => {
    const result = evaluate(drug, {
      clinicalInfo: { activeMajorBleeding: 'Yes' },
      laboratoryVitals: { activeBleeding: 'No' },
    });
    assert.ok(hasCode(result, 'ACTIVE_BLEEDING_SHARED_GATE'));
    assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
    assertSuppressed(result, `${drug} active bleeding`);
  });

  check(`${drug}: paediatric age is blocked`, () => {
    const result = evaluate(drug, { patient: { age: 17 } });
    assert.ok(hasCode(result, 'PAEDIATRIC_PATIENT_NOT_SUPPORTED'));
    assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
    assertSuppressed(result, `${drug} paediatric`);
  });

  check(`${drug}: incomplete medication reconciliation suppresses dose`, () => {
    const result = evaluate(drug, { medicationReconciliationStatus: 'NOT_PERFORMED' });
    assert.ok(hasCode(result, 'MEDICATION_RECONCILIATION_INCOMPLETE'));
    assertSuppressed(result, `${drug} medication reconciliation`);
  });

  check(`${drug}: unsupported region suppresses dose`, () => {
    const result = evaluate(drug, { region: 'UNKNOWN_REGION' });
    assert.ok(hasCode(result, 'REGION_NOT_CONFIGURED'));
    assertSuppressed(result, `${drug} unsupported region`);
  });

  const blockingCases = [
    ['mechanical valve', { clinicalInfo: { mechanicalValve: 'Yes' } }, 'MECHANICAL_VALVE_SHARED_GATE'],
    ['mitral stenosis', { clinicalInfo: { rheumaticMitralStenosis: 'Yes' } }, 'MITRAL_STENOSIS_SHARED_GATE'],
    ['triple-positive APS', { additionalSafety: { triplePositiveAPS: 'Yes' } }, 'TRIPLE_POSITIVE_APS_SHARED_GATE'],
    ['hepatic coagulopathy', { additionalSafety: { hepaticCoagulopathy: 'Yes' } }, 'HEPATIC_COAGULOPATHY_SHARED_GATE'],
    ['severe hypersensitivity', { additionalSafety: { severeHypersensitivity: 'Yes' } }, 'SEVERE_HYPERSENSITIVITY_SHARED_GATE'],
  ];
  for (const [label, overrides, code] of blockingCases) {
    check(`${drug}: ${label} blocks routine assessment`, () => {
      const result = evaluate(drug, overrides);
      assert.ok(hasCode(result, code));
      assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
      assertSuppressed(result, `${drug} ${label}`);
    });
  }
}

check('engine CONTRAINDICATED status suppresses dose even without a BLOCK flag', () => {
  const result = applyUniversalReviewGates({
    status: 'CONTRAINDICATED',
    dose: '5 mg',
    frequency: 'Twice daily',
    doseGenerated: true,
    flags: [],
  }, {
    ...base(),
    activeBleedingKnown: true,
    activeBleeding: false,
    unresolvedMedicationCount: 0,
    crcl: 80,
  });
  assert.ok(result.flags.some((flag) => flag.code === 'DRUG_ENGINE_BLOCKING_STATUS' && flag.severity === 'BLOCK'));
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
  assertSuppressed(result, 'CONTRAINDICATED engine status');
});

check('engine BLOCK status suppresses dose even without a BLOCK flag', () => {
  const result = applyUniversalReviewGates({
    status: 'BLOCK_AND_CLINICIAN_REVIEW',
    dose: '10 mg',
    frequency: 'Once daily',
    doseGenerated: true,
    flags: [],
  }, {
    ...base(),
    activeBleedingKnown: true,
    activeBleeding: false,
    unresolvedMedicationCount: 0,
    crcl: 80,
  });
  assert.ok(result.flags.some((flag) => flag.code === 'DRUG_ENGINE_BLOCKING_STATUS' && flag.severity === 'BLOCK'));
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
  assertSuppressed(result, 'BLOCK engine status');
});

console.log(`\nPASS: ${checks} integration assertions across all four drug modules and shared adapter.`);
