import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateApixaban } from './apixabanRules.js';
import { assessEliquisCardioversion, cardioversionConfirmations } from './eliquisCardioversion.js';
import { evaluateRivaroxabanRules } from './rivaroxabanRules.js';

const verifiedCardioversion = Object.fromEntries(cardioversionConfirmations.map(([field]) => [field, 'Yes']));
test('Eliquis loading review requires explicit scalar zero prior doses and at least two hours', () => {
  const plan = { ...verifiedCardioversion, cardioversionStrategy: 'FIRST_LOADING_DOSE',
    cardioversionLeadHours: '2', cardioversionDoseCount: '0' };
  assert.match(assessEliquisCardioversion(plan, '5 mg'), /single 10 mg/);
  assert.match(assessEliquisCardioversion(plan, '2.5 mg'), /single 5 mg/);
  for (const count of [' ', '0x0', [], [0], null, false, 1]) {
    assert.equal(assessEliquisCardioversion({ ...plan, cardioversionDoseCount: count }, '5 mg'), null);
  }
  for (const hours of [1.99, [2], Infinity, '0x2', 60]) {
    assert.equal(assessEliquisCardioversion({ ...plan, cardioversionLeadHours: hours }, '5 mg'), null);
  }
});

test('Eliquis five-dose review rejects malformed schedules and keeps exact time boundaries', () => {
  const plan = { ...verifiedCardioversion, cardioversionStrategy: 'FIVE_DOSES',
    cardioversionLeadHours: 60, cardioversionDoseCount: 5 };
  assert.match(assessEliquisCardioversion(plan, '5 mg'), /five single doses/);
  for (const change of [{ cardioversionLeadHours: 59.99 }, { cardioversionLeadHours: [60] },
    { cardioversionDoseCount: [5] }, { cardioversionDoseCount: 4 }, { cardioversionDoseCount: 5.5 }]) {
    assert.equal(assessEliquisCardioversion({ ...plan, ...change }, '5 mg'), null);
  }
});

const apixaban = {
  indication: 'NVAF', age: 76, weightKg: 78, serumCreatinineMgDl: 1, crcl: 60,
  liverDisease: true, cirrhosis: false, childPughClass: 'A',
  activePathologicalBleeding: false, severeHypersensitivity: false,
  hepaticCoagulopathyWithBleedingRisk: false, mechanicalHeartValve: false, triplePositiveAPS: false,
  pregnancy: false, breastfeeding: false, medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED'
};
for (const [region, labelProfile] of [['USA', 'FDA_US_PI'], ['EU', 'EMA_EU_PI'], ['INDIA', 'PFIZER_INDIA_PI']]) {
  test(`${region} Eliquis holds contradictory or malformed hepatic findings`, () => {
    const assess = change => evaluateApixaban({ ...apixaban, ...change }, { region, labelProfile });
    assert.equal(assess({ liverStatus: 'mild impairment' }).dose, '5 mg');
    const conflicting = assess({ liverStatus: 'moderate impairment' });
    assert.equal(conflicting.dose, null);
    assert.match(conflicting.warnings.join(' '), /conflicts/);
    assert.equal(assess({ childPughClass: ['A'] }).dose, null);
    assert.equal(assess({ activePathologicalBleeding: ['No'] }).dose, null);
  });
}

const rivaroxaban = { indication: 'NVAF', region: 'USA', age: 76, crcl: 60,
  liverDisease: 'No', cirrhosis: 'No', activeBleeding: false, concomitantMedications: [] };
test('Xarelto rejects malformed CrCl, age and bleeding data, and honors positive coagulopathy', () => {
  const assess = change => evaluateRivaroxabanRules({ ...rivaroxaban, ...change });
  assert.equal(assess({ crcl: '60', age: '76' }).dose, '20 mg');
  for (const crcl of [[60], {}, true, ' ', Infinity]) assert.equal(assess({ crcl }).dose, null);
  assert.equal(assess({ age: [76] }).dose, undefined);
  assert.equal(assess({ activeBleeding: [false] }).dose, null);
  const coagulopathy = assess({ hepaticCoagulopathy: 'Yes' });
  assert.equal(coagulopathy.dose, null);
  assert.ok(coagulopathy.flags.some(flag => flag.code === 'HEPATIC_COAGULOPATHY' && flag.severity === 'BLOCK'));
  assert.equal(assess({ hepaticCoagulopathy: ['No'] }).dose, null);
});
