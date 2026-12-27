'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  CLINICAL_VALIDATION_VERSION,
  APP_INPUT_BOUNDS,
  validateClinicalInputSnapshot,
} = require('../validation/clinicalInputValidation108.cjs');

test('1.08 backend input validation matches frontend bounds and rejects contradictory BP', () => {
  assert.equal(CLINICAL_VALIDATION_VERSION, '1.08.0');
  assert.equal(APP_INPUT_BOUNDS.sbp.min, 50);
  assert.equal(APP_INPUT_BOUNDS.sbp.max, 300);

  const bad = validateClinicalInputSnapshot({
    patient: { age: 65, sbp: 110, dbp: 120 },
    laboratoryVitals: { serumCreatinine: 40, hemoglobin: 0.1 },
  });
  assert.equal(bad.valid, false);
  const codes = new Set(bad.issues.map((i) => i.code));
  assert.ok(codes.has('CONTRADICTORY_BP'));
  assert.ok(codes.has('OUT_OF_APP_BOUNDS'));

  const ok = validateClinicalInputSnapshot({
    patient: { age: 65, weight: 70, height: 170, sbp: 132, dbp: 80 },
    laboratoryVitals: { serumCreatinine: 0.9, crcl: 78, hemoglobin: 14, platelets: 250000, heartRate: 70 },
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.errorCount, 0);
});

test('1.08 backend validation rejects implausible SBP values outside [50, 300]', () => {
  for (const sbp of [10, 49, 301, 999, NaN, Infinity, 'bad']) {
    const res = validateClinicalInputSnapshot({ patient: { sbp } });
    assert.equal(res.valid, false, `Expected SBP=${String(sbp)} to fail`);
  }
});

test('1.08 frontend and backend APP_INPUT_BOUNDS stay synchronized', async () => {
  const fe = await import('../../frontend/src/components/clinicalInputValidation108.mjs');
  for (const [key, spec] of Object.entries(APP_INPUT_BOUNDS)) {
    assert.equal(fe.APP_INPUT_BOUNDS[key].min, spec.min, `${key}.min mismatch`);
    assert.equal(fe.APP_INPUT_BOUNDS[key].max, spec.max, `${key}.max mismatch`);
  }
});
