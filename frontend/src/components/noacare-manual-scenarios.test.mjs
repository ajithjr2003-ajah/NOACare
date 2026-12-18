
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateNoacClinicalRules } from './noacClinicalRuleAdapter.js';
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';

const DRUGS = [
  'apixaban',
  'rivaroxaban',
  'dabigatran',
  'edoxaban'
];

function baseInput(drug, region = 'USA') {
  return {
    drug,
    region,

    patient: {
      age: 65,
      sex: 'Male',
      weight: 75,
      creatinine: 1.0
    },

    clinicalInfo: {
      indication: 'NVAF',
      activeMajorBleeding: 'No',
      mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No',
      pregnancy: 'No'
    },

    laboratoryVitals: {
      activeBleeding: 'No',
      crcl: 80,
      serumCreatinine: 1.0,
      childPughCategory: 'A',
      liverDisease: 'No',
      cirrhosis: 'No'
    },

    medications: [],

    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    unresolvedMedicationCount: 0,

    additionalSafety: {
      severeHypersensitivity: 'No',
      hepaticCoagulopathy: 'No',
      triplePositiveAPS: 'No',
      breastfeeding: 'No',
      liverDiseaseExpectedImpactOnSurvival: 'No'
    }
  };
}

function assertDoseSuppressed(result, scenario) {
  assert.ok(result, `${scenario}: result must exist`);

  assert.equal(
    result.dose ?? null,
    null,
    `${scenario}: dose must be suppressed`
  );

  assert.equal(
    result.frequency ?? null,
    null,
    `${scenario}: frequency must be suppressed`
  );

  assert.notEqual(
    result.doseGenerated,
    true,
    `${scenario}: doseGenerated must not be true`
  );
}

// 1. USA adult NVAF assessment
test('SCENARIO 1: USA NVAF assessment for all four NOACs', () => {
  for (const drug of DRUGS) {
    const result = evaluateNoacClinicalRules(
      baseInput(drug, 'USA')
    );

    assert.ok(result, `${drug}: result exists`);
    assert.equal(typeof result.status, 'string');
    assert.ok(Array.isArray(result.flags));

    console.log(`USA ${drug}: ${result.status}`);
  }
});

// 2. EU adult NVAF assessment
test('SCENARIO 2: EU NVAF assessment for all four NOACs', () => {
  for (const drug of DRUGS) {
    const result = evaluateNoacClinicalRules(
      baseInput(drug, 'EU')
    );

    assert.ok(result, `${drug}: result exists`);
    assert.equal(typeof result.status, 'string');
    assert.ok(Array.isArray(result.flags));

    console.log(`EU ${drug}: ${result.status}`);
  }
});

// 3. India must require an explicit Apixaban product profile
test('SCENARIO 3: India Apixaban requires explicit product profile', () => {
  const missingProfile = evaluateNoacClinicalRules({
    ...baseInput('apixaban', 'India')
  });

  assertDoseSuppressed(
    missingProfile,
    'India Apixaban without product profile'
  );

  const selectedProfile = evaluateNoacClinicalRules({
    ...baseInput('apixaban', 'India'),
    apixabanProfile: 'PFIZER_INDIA_PI'
  });

  assert.ok(selectedProfile, 'Selected India profile returns a result');

  assert.equal(
    selectedProfile.sourceProfile,
    'PFIZER_INDIA_PI',
    'Selected India product profile must be retained in provenance'
  );

  console.log('India Apixaban explicit profile requirement passed.');
});

// 4. Unknown safety information must require review and suppress dose
test('SCENARIO 4: Unknown safety information suppresses dose', () => {
  for (const drug of DRUGS) {
    const input = baseInput(drug, 'USA');

    input.clinicalInfo.activeMajorBleeding = 'Unknown';
    input.laboratoryVitals.activeBleeding = 'Unknown';
    input.additionalSafety.severeHypersensitivity = 'Unknown';

    const result = evaluateNoacClinicalRules(input);

    assertDoseSuppressed(result, `${drug} unknown safety`);

    assert.ok(
      result.flags.length > 0,
      `${drug}: unknown safety must produce review flags`
    );

    console.log(`${drug}: unknown safety correctly suppressed dose.`);
  }
});

// 5. Incomplete medication reconciliation must suppress dose
test('SCENARIO 5: Incomplete medication reconciliation suppresses dose', () => {
  for (const drug of DRUGS) {
    const input = baseInput(drug, 'USA');

    input.medicationReconciliationStatus = 'INCOMPLETE';
    input.unresolvedMedicationCount = 1;

    const result = evaluateNoacClinicalRules(input);

    assertDoseSuppressed(result, `${drug} incomplete reconciliation`);

    console.log(`${drug}: incomplete reconciliation gate passed.`);
  }
});

// 6. LVT must remain specialist-review-only
test('SCENARIO 6: LVT does not generate an actionable NOAC dose', () => {
  for (const drug of DRUGS) {
    const input = baseInput(drug, 'USA');
    input.clinicalInfo.indication = 'LVT';

    const result = evaluateNoacClinicalRules(input);

    assertDoseSuppressed(result, `${drug} LVT`);

    console.log(`${drug}: LVT dose suppressed.`);
  }
});

// 7. Unsupported anticoagulant switch must require manual review
test('SCENARIO 7: Unsupported NOAC-to-NOAC switch requires review', () => {
  const result = evaluateAnticoagulantSwitch({
    currentAnticoagulant: 'Apixaban',
    newAnticoagulant: 'Dabigatran',
    region: 'USA',
    age: 65,
    switchDate: '2026-12-10',
    switchTime: '09:00',
    today: '2026-12-03'
  });

  assert.ok(result, 'Switch evaluator must return a result');

  const reviewText = [
    result.title,
    result.message,
    result.status,
    result.ruleCode
  ].filter(Boolean).join(' ');

  assert.match(
    reviewText,
    /manual|review|unsupported|protocol/i,
    'Unsupported switch must clearly require manual review'
  );

  console.log('Unsupported NOAC-to-NOAC switch review check passed.');
});

console.log('\nNOACare seven-scenario safety test suite loaded.');

