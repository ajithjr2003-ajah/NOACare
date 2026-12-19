'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateAndNormalizeClinicalInputs } = require('../validation/universalClinicalUnits.cjs');
const { validateAssessmentForCompletion } = require('../validation/assessmentCompletion');

test('backend validateAndNormalizeClinicalInputs normalizes all supported units and rejects unsupported ones', () => {
  const valid = validateAndNormalizeClinicalInputs({
    patient: {
      weightRaw: '154.32358',
      weightUnit: 'lbs',
      heightRaw: '5',
      heightInches: '9',
      heightUnit: 'ft+in',
      creatinineRaw: '15',
      creatinineUnit: 'mg/L',
    },
    laboratoryVitals: {
      serumCreatinineRaw: '0.1326',
      serumCreatinineUnit: 'mmol/L',
    },
  });
  assert.equal(valid.valid, true);
  assert.ok(Math.abs(valid.weightResult.valueKg - 70) < 0.01);
  assert.ok(Math.abs(valid.heightResult.valueCm - 175.26) < 0.01);
  assert.equal(valid.patientCreatinineResult.valueMgDl, 1.5);
  assert.equal(valid.labCreatinineResult.valueMgDl, 1.5);

  const invalid = validateAndNormalizeClinicalInputs({
    patient: { weightRaw: '70', weightUnit: 'oz', heightRaw: '170', heightUnit: 'cm' },
    laboratoryVitals: { serumCreatinineRaw: '1', serumCreatinineUnit: 'mg/mL' },
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.length >= 2);
});

test('validateAssessmentForCompletion accepts consistent unit-bearing payloads and rejects tampered normalized values', () => {
  const makeBase = (overrides = {}) => ({
    patientId: 'SYNTH-UNIT-01',
    age: 68,
    sex: 'male',
    height: 175.26,
    heightRaw: '5',
    heightInches: '9',
    heightUnit: 'ft_in',
    weight: 70,
    weightRaw: '70000',
    weightUnit: 'g',
    creatinine: 1.5,
    creatinineRaw: '15',
    creatinineUnit: 'mg/L',
    regulatoryRegion: 'India',
    clinicalInfo: { indication: 'NVAF', treatmentStatus: 'Newly diagnosed', activeMajorBleeding: 'No' },
    laboratoryVitals: {
      serumCreatinine: 1.5,
      serumCreatinineRaw: '132.6',
      serumCreatinineUnit: 'umol/L',
      activeBleeding: 'No',
    },
    medicationDetails: {
      noacUnderAssessment: 'Apixaban',
      isSwitching: 'No',
      medicationReviewCompleted: true,
      medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      medications: [],
    },
    ...overrides,
  });

  const ok = validateAssessmentForCompletion(makeBase());
  assert.equal(ok.valid, true, JSON.stringify(ok.errors));

  const tampered = validateAssessmentForCompletion(makeBase({ weight: 99 }));
  assert.equal(tampered.valid, false);
  assert.ok(tampered.errors.some((e) => /weight disagrees/i.test(e)));
});
