import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacClinicalRules } from '../src/components/noacClinicalRuleAdapter.js';

const patient = { age: 68, weight: 78, sex: 'Male' };

const clinicalInfo = {
  indication: 'NVAF',
  activeMajorBleeding: 'No',
  mechanicalValve: 'No',
  rheumaticMitralStenosis: 'No',
  pregnancy: 'No',
  heartFailure: 'No',
  hypertension: 'No',
  diabetes: 'No',
  strokeHistory: 'No',
  vascularDisease: 'No'
};

const laboratoryVitals = {
  crcl: 78,
  serumCreatinine: 1,
  childPugh: { category: 'A' },
  liverDisease: 'No',
  cirrhosis: 'No',
  activeBleeding: 'No'
};

const additionalSafety = {
  severeHypersensitivity: 'No',
  hepaticCoagulopathy: 'No',
  triplePositiveAPS: 'No',
  breastfeeding: 'No'
};

const medications = [{ genericName: 'amlodipine' }];

const drugs = ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'];

function evaluateIndia(drug) {
  return evaluateNoacClinicalRules({
    patient,
    clinicalInfo,
    laboratoryVitals,
    medications,
    additionalSafety,
    medicationReconciliationStatus: 'COMPLETE',
    region: 'INDIA',
    drug,
    apixabanProfile: 'PFIZER_INDIA_PI'
  });
}

for (const drug of drugs) {
  test(`India ${drug}: label confirmation reaches final adapter result and suppresses dose`, () => {
    const result = evaluateIndia(drug);

    assert.ok(result && typeof result === 'object', 'Expected structured assessment result');
    assert.ok(Array.isArray(result.flags), 'Expected structured result flags');

    const labelFlag = result.flags.find(
      (flag) => flag.code === 'DDI_INDIA_LABEL_CONFIRMATION_REQUIRED'
    );

    assert.ok(
      labelFlag,
      `India label-confirmation flag did not reach final ${drug} result`
    );

    const severity = String(
      labelFlag.severity ?? labelFlag.level ?? ''
    ).toUpperCase();

    assert.equal(
      severity,
      'REVIEW',
      `Expected REVIEW severity for ${drug}; received "${severity || 'missing'}"`
    );

    assert.equal(
      result.doseGenerated,
      false,
      `Dose generation must be suppressed for ${drug}`
    );

    assert.equal(
      result.raw?.dose ?? null,
      null,
      `Raw dose must be null for ${drug}`
    );

    assert.equal(
      result.raw?.frequency ?? null,
      null,
      `Raw frequency must be null for ${drug}`
    );

    assert.equal(
      result.automatedPrescribing,
      false,
      `Automated prescribing must remain disabled for ${drug}`
    );
  });
}
