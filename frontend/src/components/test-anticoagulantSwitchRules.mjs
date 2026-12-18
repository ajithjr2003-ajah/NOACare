
import assert from 'node:assert/strict';

import {
  evaluateAnticoagulantSwitch
} from './anticoagulantSwitchRules.js';

const fixedNow = new Date('2026-12-01T12:00:00');

const base = {
  currentAnticoagulant: 'Warfarin',
  newAnticoagulant: 'Apixaban',
  region: 'USA',
  indication: 'NVAF',
  age: 65,
  inr: '1.8',
  inrDate: '2026-12-01',
  lastDoseDate: '2026-11-30',
  lastDoseTime: '20:00',
  switchDate: '2026-12-02',
  switchTime: '09:00',
  today: '2026-12-01',
  now: fixedNow
};

let passed = 0;

function test(description, callback) {
  callback();
  passed++;
  console.log(`TEST ${passed} PASSED: ${description}`);
}

// 1. Apixaban INR criterion met
test('Apixaban INR criterion met', () => {
  const result = evaluateAnticoagulantSwitch(base);

  assert.equal(result.status, 'REVIEW_REQUIRED');
  assert.equal(
    result.ruleCode,
    'US_WARFARIN_TO_APIXABAN_INR_MET'
  );
});

// 2. INR threshold not met
test('Apixaban INR threshold not met', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    inr: '2.0'
  });

  assert.equal(
    result.ruleCode,
    'US_WARFARIN_TO_APIXABAN_INR_NOT_MET'
  );
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
});

// 3. Missing last-dose details
test('Missing last-dose details require review', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    lastDoseDate: '',
    lastDoseTime: ''
  });

  assert.equal(
    result.title,
    'Last warfarin dose details required'
  );
});

// 4. Missing planned transition details
test('Missing transition date/time requires review', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    switchDate: '',
    switchTime: ''
  });

  assert.equal(
    result.title,
    'Planned transition date and time required'
  );
});

// 5. Future INR measurement date
test('Future INR date rejected', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    inrDate: '2026-12-02'
  });

  assert.equal(
    result.title,
    'INR measurement date is in the future'
  );
});

// 6. Future last warfarin dose
test('Future last-dose date rejected', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    lastDoseDate: '2026-12-02',
    lastDoseTime: '10:00'
  });

  assert.equal(
    result.title,
    'Last-dose date/time is in the future'
  );
});

// 7. India requires manual review
test('India switching requires manual review', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    region: 'India',
    newAnticoagulant: 'Rivaroxaban'
  });

  assert.equal(
    result.title,
    'Region-specific switching protocol required'
  );
  assert.equal(
    result.status,
    'MANUAL_REVIEW_REQUIRED'
  );
});

// 8. EU requires manual review
test('EU switching requires manual review', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    region: 'EU'
  });

  assert.equal(
    result.status,
    'MANUAL_REVIEW_REQUIRED'
  );
});

// 9. Unsupported drug pair
test('Unsupported drug pair requires manual review', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    currentAnticoagulant: 'Apixaban',
    newAnticoagulant: 'Warfarin'
  });

  assert.equal(
    result.status,
    'MANUAL_REVIEW_REQUIRED'
  );
});

// 10. Patient below 18
test('Paediatric patient requires specialist review', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    age: 17
  });

  assert.equal(
    result.title,
    'Adult switching assessment unavailable'
  );
});

// 11. Same drug selected
test('Same drug selection blocked', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    newAnticoagulant: 'Warfarin'
  });

  assert.equal(
    result.ruleCode,
    'SWITCHING_SAME_DRUG'
  );
});

// 12. Planned transition in the past
test('Past transition date rejected', () => {
  const result = evaluateAnticoagulantSwitch({
    ...base,
    switchDate: '2026-12-01',
    switchTime: '10:00'
  });

  assert.equal(
    result.title,
    'Planned transition date/time is in the past'
  );
});

console.log('\n======================================');
console.log(`SWITCHING TEST RESULTS: ${passed}/12 PASSED`);
console.log('======================================');

console.log(
  'Software regression tests only. Not clinical validation.'
);

test('Reject an explicit INR timestamp that cannot verify the transition chronology', () => {
  for (const override of [
    { inrTime: '12:01' }, // Later on the same reference day.
    { inrTime: '24:00' },
    { inrDate: base.lastDoseDate, inrTime: base.lastDoseTime },
    { inrDate: '2026-11-29', inrTime: '22:00' },
    { inrDate: '2026-11-29' }
  ]) {
    const result = evaluateAnticoagulantSwitch({ ...base, ...override });
    assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
    assert.equal(result.title, 'INR measurement chronology requires verification');
    assert.notEqual(result.ruleCode, 'US_WARFARIN_TO_APIXABAN_INR_MET');
  }
  const verified = evaluateAnticoagulantSwitch({ ...base, inrTime: '12:00' });
  assert.equal(verified.ruleCode, 'US_WARFARIN_TO_APIXABAN_INR_MET');
  assert.equal(verified.inrChronologyVerified, true);
});
