import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateBmi, calculateCha2ds2va, calculateCha2ds2vasc, calculateHasBled } from './clinicalRiskScores.js';

test('BMI uses kilograms and metres, with missing and non-finite input held', () => {
  assert.equal(calculateBmi(180, 81), 25);
  for (const height of [0, Infinity, null, -1, NaN]) assert.equal(calculateBmi(height, 80), null);
  assert.equal(calculateBmi(180, Infinity), null);
});
test('CHA2DS2-VASc uses mutually exclusive age strata and a separately available non-sex score', () => {
  const absent = { heartFailure: 'No', hypertension: 'No', diabetes: 'No', strokeHistory: 'No', vascularDisease: 'No' };
  assert.equal(calculateCha2ds2vasc(absent, 64, 'female').score, 1);
  assert.equal(calculateCha2ds2vasc(absent, 65, 'male').score, 1);
  assert.equal(calculateCha2ds2vasc(absent, 74, 'male').score, 1);
  assert.equal(calculateCha2ds2vasc(absent, 75, 'male').score, 2);
  assert.equal(calculateCha2ds2vasc({ ...absent, strokeHistory: 'Yes' }, 75, 'female').nonSexScore, 4);
  assert.equal(calculateCha2ds2vasc(absent, 74.5, 'male').complete, false);
  assert.equal(calculateCha2ds2vasc({ ...absent, diabetes: 'Unknown' }, 75, 'female').score, null);
});
test('HAS-BLED covers exact blood pressure and age boundaries and missing warfarin INR history', () => {
  const absent = { currentAnticoagulant: 'Apixaban', hasbledRenal: 'No', hasbledLiver: 'No', hasbledStroke: 'No',
    hasbledBleeding: 'No', hasbledDrugs: 'No', hasbledAlcohol: 'No', hasbledLabileINR: 'Yes' };
  assert.equal(calculateHasBled(absent, 65, 160).score, 0);
  assert.equal(calculateHasBled(absent, 66, 160.01).score, 2);
  assert.equal(calculateHasBled({ ...absent, currentAnticoagulant: 'Warfarin' }, 66, 160.01).score, 3);
  assert.equal(calculateHasBled({ ...absent, currentAnticoagulant: 'Warfarin', hasbledLabileINR: 'Unknown' }, 66, 160).complete, false);
  assert.equal(calculateHasBled({ ...absent, currentAnticoagulant: 'Unknown' }, 66, 160).complete, false);
  assert.equal(calculateHasBled({ ...absent, hasbledRenal: 'Yes', hasbledLiver: 'Yes' }, 65, 160).score, 2);
});

test('ESC CHA2DS2-VA excludes sex and preserves missing clinical input handling', () => {
  const base = { heartFailure: 'No', hypertension: 'No', diabetes: 'No', strokeHistory: 'No', vascularDisease: 'No' };
  for (const [age, score, status] of [[64, 0, 'Low'], [65, 1, 'Consider'], [74, 1, 'Consider'], [75, 2, 'Recommended']]) {
    const result = calculateCha2ds2va(base, age);
    assert.equal(result.score, score);
    assert.equal(result.method, 'CHA2DS2-VA');
    assert.equal(result.status, status);
    assert.equal(Object.hasOwn(result.components, 'femaleSex'), false);
    assert.equal(calculateCha2ds2vasc(base, age, '').score, null);
  }
  assert.equal(calculateCha2ds2va({ ...base, strokeHistory: 'Unknown' }, 75).complete, false);
  assert.equal(calculateCha2ds2va(null, 75).score, null);
});

test('HAS-BLED rejects malformed forms and unknown anticoagulant identities', () => {
  const base = { currentAnticoagulant: 'None', hasbledRenal: 'No', hasbledLiver: 'No', hasbledStroke: 'No', hasbledBleeding: 'No', hasbledDrugs: 'No', hasbledAlcohol: 'No' };
  for (const form of [null, undefined, [], true, ...['warfarin', 'Other', ' ', ['Warfarin'], true].map(currentAnticoagulant => ({ ...base, currentAnticoagulant }))]) {
    assert.equal(calculateHasBled(form, 65, 120).score, null);
  }
  for (const sbp of [0, -1, 49, 301]) assert.equal(calculateHasBled(base, 65, sbp).score, null);
  for (const sbp of [50, 300]) assert.equal(calculateHasBled(base, 65, sbp).complete, true);
  assert.equal(calculateHasBled({ ...base, hasbledHypertension: 'No' }, 65, NaN).score, 0);
});
