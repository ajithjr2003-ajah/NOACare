import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';
import { integrateSwitchingReview } from './integratedSwitchingReview.js';

const input = {
  currentAnticoagulant: 'Warfarin',
  newAnticoagulant: 'Apixaban',
  region: 'India',
  indication: 'NVAF',
  age: 67
};

test('Pfizer India Eliquis citation stays documentary regardless of the entered INR', () => {
  const evaluate = inr => evaluateAnticoagulantSwitch({ ...input, inr });
  const result = evaluate(undefined);
  assert.equal(result.ruleCode, 'INDIA_PFIZER_ELIQUIS_VKA_REFERENCE_ONLY');
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
  assert.match(result.message, /Pfizer India Eliquis.*INR below 2\.0/);
  assert.match(result.sources[0].url, /^https:\/\/labeling\.pfizer\.com\//);
  assert.equal(result.actionable, false);
  assert.equal(result.automatedPrescribing, false);
  assert.equal(result.requiresClinicianApproval, true);
  for (const inr of [1.99, 2, 2.01]) assert.deepEqual(evaluate(inr), result);
  const integrated = integrateSwitchingReview({ switching: result });
  assert.equal(integrated.status, 'MANUAL_REVIEW_REQUIRED');
  assert.deepEqual(integrated.sources, result.sources);
});

test('documentary pathway stays scoped to adult India NVAF or VTE and the named transition', () => {
  for (const overrides of [
    { age: 17 }, { age: null }, { indication: '' }, { indication: 'Unknown' },
    { region: 'EU' }, { region: 'USA' }, { newAnticoagulant: 'Dabigatran' },
    { currentAnticoagulant: 'LMWH' }
  ]) {
    assert.notEqual(evaluateAnticoagulantSwitch({ ...input, ...overrides }).ruleCode,
      'INDIA_PFIZER_ELIQUIS_VKA_REFERENCE_ONLY');
  }
});

test('EU Lixiana VKA reference requires a supported indication and never evaluates the INR', () => {
  const profile = { ...input, region: 'EU', newAnticoagulant: 'Edoxaban' };
  const result = evaluateAnticoagulantSwitch({ ...profile, inr: 2.49 });
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
  assert.match(result.message, /Lixiana.*at or below 2\.5/);
  assert.deepEqual(evaluateAnticoagulantSwitch({ ...profile, inr: 2.51 }), result);
  assert.doesNotMatch(evaluateAnticoagulantSwitch({ ...profile, indication: '' }).message, /2\.5/);
});
