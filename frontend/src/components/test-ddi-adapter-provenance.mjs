import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluateNoacClinicalRules } from './noacClinicalRuleAdapter.js';

const base = {
  drug: 'rivaroxaban',

  patient: {
    age: 65,
    sex: 'male',
    weight: 70,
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
    crcl: 75,
    serumCreatinine: 1.0,
    activeBleeding: 'No',
    liverDisease: 'No',
    cirrhosis: 'No',
    childPugh: { category: 'A' }
  },

  additionalSafety: {
    severeHypersensitivity: 'No',
    hepaticCoagulopathy: 'No',
    triplePositiveAPS: 'No',
    breastfeeding: 'No'
  },

  region: 'USA',
  medicationReconciliationStatus: 'COMPLETE'
};

test('combination product preserves both antiplatelet medicine identities and evidence', () => {
  const result = evaluateNoacClinicalRules({
    ...base,

    medications: [{
      name: 'Verified combination',
      source: 'RxNorm',
      rxnormId: '67890',
      ingredientResolutionStatus: 'resolved',
      ingredients: [
        { name: 'aspirin' },
        { name: 'clopidogrel' }
      ]
    }]
  });

  const alerts = result.flags.filter(
    flag => flag.code === 'DDI_ANTIPLATELET_BLEEDING_RISK'
  );

  assert.equal(alerts.length, 2);

  assert.deepEqual(
    alerts.map(flag => flag.medicine).sort(),
    ['aspirin', 'clopidogrel']
  );

  for (const flag of alerts) {
    assert.equal(flag.severity, 'REVIEW');
    assert.equal(flag.sourceAttribution, 'shared_ddi_checker');
    assert.ok(Array.isArray(flag.evidenceRefs));
    assert.ok(flag.evidenceRefs.length > 0);
    assert.ok(flag.evidence);
    assert.match(flag.message, new RegExp(flag.medicine, 'i'));
  }

  assert.equal(result.doseGenerated, false);
  assert.equal(result.dose, null);
  assert.equal(result.frequency, null);
});

test('strong rivaroxaban inhibitor still retains BLOCK and suppresses dose', () => {
  const result = evaluateNoacClinicalRules({
    ...base,
    medications: [
      { genericName: 'ketoconazole', source: 'Manual' }
    ]
  });

  const block = result.flags.find(
    flag => flag.code === 'STRONG_PGP_CYP3A_INHIBITOR'
  );

  assert.ok(block, 'Expected strong inhibitor blocking flag');
  assert.equal(block.severity, 'BLOCK');

  assert.equal(result.doseGenerated, false);
  assert.equal(result.dose, null);
  assert.equal(result.frequency, null);
});