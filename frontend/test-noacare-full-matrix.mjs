import assert from 'node:assert/strict';
import { evaluateNoacClinicalRules } from './src/components/noacClinicalRuleAdapter.js';

const drugs = ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'];
const regions = ['INDIA', 'USA', 'EU'];
let passed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    failures.push({ name, message: error?.message || String(error) });
    console.error(`FAIL ${name}: ${error?.message || error}`);
  }
}

function base(overrides = {}) {
  return {
    patient: { age: 68, weight: 78, sex: 'Male' },
    clinicalInfo: {
      indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No', pregnancy: 'No'
    },
    laboratoryVitals: {
      crcl: 78, serumCreatinine: 1, childPugh: { category: 'A' },
      liverDisease: 'No', cirrhosis: 'No', activeBleeding: 'No',
      alt: 24, ast: 22, bilirubin: 0.8
    },
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    additionalSafety: {
      severeHypersensitivity: 'No', hepaticCoagulopathy: 'No',
      triplePositiveAPS: 'No', breastfeeding: 'No'
    },
    ...overrides
  };
}

function run(drug, region, overrides = {}) {
  return evaluateNoacClinicalRules({
    ...base(overrides), drug, region,
    apixabanProfile: 'DR_REDDY_PI'
  });
}

// 12 core integration checks: each drug through each regional adapter path.
for (const drug of drugs) {
  for (const region of regions) {
    check(`${drug} / ${region}: adapter returns structured result`, () => {
      const result = run(drug, region);
      assert.ok(result && typeof result === 'object', 'No result object returned');
      assert.ok(Array.isArray(result.flags), 'Result flags must be an array');
      assert.ok(typeof result.status === 'string' && result.status.length > 0, 'Missing status');
      assert.ok(result.drug, 'Missing drug identity');
      assert.doesNotThrow(() => JSON.stringify(result), 'Result must be serializable');
    });
  }
}

// Universal active-bleeding gate must be present for every drug.
for (const drug of drugs) {
  check(`${drug}: active bleeding triggers shared BLOCK gate`, () => {
    const result = run(drug, 'USA', {
      clinicalInfo: { ...base().clinicalInfo, activeMajorBleeding: 'Yes' },
      laboratoryVitals: { ...base().laboratoryVitals, activeBleeding: 'Yes' }
    });
    assert.ok(result.flags.some((f) => f.code === 'ACTIVE_BLEEDING_SHARED_GATE' && f.severity === 'BLOCK'));
  });
}

// Medication reconciliation must be explicit for every drug.
for (const drug of drugs) {
  check(`${drug}: incomplete reconciliation triggers review gate`, () => {
    const result = run(drug, 'USA', { medicationReconciliationStatus: 'INCOMPLETE' });
    assert.ok(result.flags.some((f) => f.code === 'MEDICATION_RECONCILIATION_INCOMPLETE'));
    if (drug === 'apixaban') assert.equal(result.raw?.doseGenerated, false);
  });
}

// Unresolved RxNorm product must never be silently treated as a known ingredient.
for (const drug of drugs) {
  check(`${drug}: unresolved RxNorm product triggers review gate`, () => {
    const result = run(drug, 'USA', {
      medications: [{ source: 'RxNorm', rxnormId: 'TEST-UNRESOLVED', name: 'Unresolved product', ingredientResolutionStatus: 'unresolved' }],
      medicationReconciliationStatus: 'COMPLETE'
    });
    assert.ok(result.flags.some((f) => f.code === 'UNRESOLVED_MEDICATIONS'));
    assert.equal(result.dose, null, 'Unresolved ingredient data must suppress any dose candidate');
  });
}

// Unknown bleeding status must not be converted into a confirmed negative.
for (const drug of drugs) {
  check(`${drug}: unknown active-bleeding status triggers review`, () => {
    const result = run(drug, 'USA', {
      clinicalInfo: { ...base().clinicalInfo, activeMajorBleeding: 'Unknown' },
      laboratoryVitals: { ...base().laboratoryVitals, activeBleeding: 'Unknown' }
    });
    assert.ok(result.flags.some((f) => f.code === 'SAFETY_STATUS_UNKNOWN_ACTIVE_BLEEDING'));
  });
}

console.log(`\n${passed}/${passed + failures.length} full-matrix checks passed.`);
console.log('These checks verify software behaviour only; they do not establish clinical validity.');
if (failures.length) process.exitCode = 1;
