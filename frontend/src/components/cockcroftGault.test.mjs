import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateCockcroftGault } from './cockcroftGault.mjs';

const patient = { ageYears: 68, weightKg: 70, sex: 'male', creatinineMgDl: 1 };

test('calculates adult Cockcroft–Gault using the recorded sex and kg/mg/dL inputs', () => {
  assert.equal(calculateCockcroftGault(patient), 70);
  assert.equal(calculateCockcroftGault({ ...patient, sex: ' F ' }), 59.5);
});

test('preserves both sides of renal thresholds that share a rounded display value', () => {
  for (const limit of [15, 30, 50, 95]) {
    const below = calculateCockcroftGault({ ...patient, weightKg: limit - 0.01 });
    const above = calculateCockcroftGault({ ...patient, weightKg: limit + 0.01 });
    assert.ok(below < limit && above > limit);
    assert.equal(below.toFixed(1), above.toFixed(1));
  }
});

test('rejects missing or invalid patient inputs without a normal default', () => {
  for (const input of [
    { sex: 'unknown' }, { sex: '' }, { sex: null }, { weightKg: true },
    { weightKg: 0 }, { weightKg: ' ' }, { ageYears: 17 }, { ageYears: 121 },
    { ageYears: 68.5 }, { creatinineMgDl: '' }, { creatinineMgDl: 0 },
    { creatinineMgDl: undefined }, { creatinineMgDl: Infinity }
  ]) {
    assert.equal(calculateCockcroftGault({ ...patient, ...input }), null);
  }
});

test('rejects non-decimal clinical numeric strings', () => {
  for (const key of ['ageYears','weightKg','creatinineMgDl']) {
    for (const value of ['0x44','0b1000100','0o104','6.8e1','+68'])
      assert.equal(calculateCockcroftGault({...patient,[key]:value}),null);
  }
});
