import test from 'node:test';
import assert from 'node:assert/strict';

import {
  APP_INPUT_BOUNDS,
  CLINICAL_VALIDATION_VERSION,
  validateClinicalInputSnapshot,
  calculateHasBledValidated,
  calculateVteBleedValidated,
  calculateCha2ds2vascValidated,
  calculateCha2ds2vaValidated,
  buildConditionalQuestionVisibility,
  buildActionableCorrectionQueue,
} from './clinicalInputValidation108.mjs';

const validHasBledForm = {
  currentAnticoagulant: 'Apixaban',
  hasbledRenal: 'No',
  hasbledLiver: 'No',
  hasbledStroke: 'No',
  hasbledBleeding: 'No',
  hasbledDrugs: 'No',
  hasbledAlcohol: 'No',
  hasbledHypertension: 'No',
};

const validVteBleedForm = {
  activeCancer: 'No',
  anemia: 'No',
  bleedingHistory: 'No',
  renalDysfunction: 'No',
  uncontrolledHypertension: 'No',
};

const validAfForm = {
  heartFailure: 'No',
  hypertension: 'Yes',
  diabetes: 'No',
  strokeHistory: 'No',
  vascularDisease: 'No',
};

test('HAS-BLED and VTE-BLEED enforce identical [50, 300] mmHg SBP validation bounds', () => {
  for (const badSbp of [0, 15, 49, 301, 999, NaN, Infinity, -100, 'abc', true]) {
    const hb = calculateHasBledValidated(validHasBledForm, 65, badSbp);
    const vb = calculateVteBleedValidated(validVteBleedForm, 65, 'male', badSbp);
    assert.equal(hb.complete, false, `HAS-BLED must reject SBP=${String(badSbp)}`);
    assert.equal(hb.score, null);
    assert.equal(vb.complete, false, `VTE-BLEED must reject SBP=${String(badSbp)}`);
    assert.equal(vb.score, null);
  }
  const okHb = calculateHasBledValidated(validHasBledForm, 65, 165);
  const okVb = calculateVteBleedValidated(validVteBleedForm, 65, 'male', 145);
  assert.equal(okHb.complete, true);
  assert.equal(okHb.score, 1);
  assert.equal(okVb.complete, true);
  assert.equal(okVb.score, 2.5); // age>=60 (1.5) + male SBP>=140 (1.0)
});

test('CHA2DS2-VASc and CHA2DS2-VA reject incomplete responses and keep stroke/bleeding separate', () => {
  const incomplete = calculateCha2ds2vascValidated({ ...validAfForm, diabetes: '' }, 70, 'male');
  assert.equal(incomplete.complete, false);
  assert.equal(incomplete.score, null);

  const vasc = calculateCha2ds2vascValidated(validAfForm, 70, 'female');
  const va = calculateCha2ds2vaValidated(validAfForm, 70);
  assert.equal(vasc.score, 3); // HTN(1) + age65-74(1) + female(1)
  assert.equal(va.score, 2); // HTN(1) + age65-74(1), sex excluded
  assert.equal(vasc.method, 'CHA2DS2-VASc');
  assert.equal(va.method, 'CHA2DS2-VA');
});

test('validateClinicalInputSnapshot rejects contradictory BP, malformed numbers, and out-of-range labs', () => {
  const res = validateClinicalInputSnapshot({
    patient: { age: 64.5, weight: 700, height: 40, sbp: 110, dbp: 120 },
    laboratoryVitals: { serumCreatinine: 40, crcl: 400, hemoglobin: 0.2, platelets: -5, heartRate: 400 },
    inr: '25',
    isSwitching: 'Yes',
    currentAnticoagulant: 'Warfarin',
    clinicalInfo: { currentAnticoagulant: 'Enoxaparin', treatmentStatus: 'Switching anticoagulant' },
  });
  assert.equal(res.version, CLINICAL_VALIDATION_VERSION);
  assert.equal(res.valid, false);
  const codes = new Set(res.issues.map((i) => i.code));
  assert.ok(codes.has('INTEGER_REQUIRED'));
  assert.ok(codes.has('OUT_OF_APP_BOUNDS'));
  assert.ok(codes.has('CONTRADICTORY_BP'));
  assert.ok(codes.has('CONTRADICTORY_SWITCH_SOURCE'));
});

test('validateClinicalInputSnapshot accepts clean adult clinical profile and flags pediatric hold', () => {
  const ok = validateClinicalInputSnapshot({
    patient: { age: 64, weight: 72, height: 170, sbp: 128, dbp: 78 },
    laboratoryVitals: { serumCreatinine: 0.9, crcl: 82, hemoglobin: 13.5, platelets: 240000, heartRate: 72 },
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.errorCount, 0);
  assert.equal(ok.normalized.sbp, 128);
  assert.equal(APP_INPUT_BOUNDS.sbp.min, 50);
  assert.equal(APP_INPUT_BOUNDS.sbp.max, 300);

  const ped = validateClinicalInputSnapshot({ patient: { age: 16 } });
  assert.equal(ped.valid, false);
  assert.ok(ped.issues.some((i) => i.code === 'OUT_OF_APP_BOUNDS' || i.code === 'PEDIATRIC_OUT_OF_ADULT_SCOPE'));
});

test('buildConditionalQuestionVisibility shows only relevant questions and keeps safety checks mandatory', () => {
  const afMale = buildConditionalQuestionVisibility({ indication: 'NVAF', sex: 'male', isSwitching: 'No', crcl: 75 });
  assert.equal(afMale.showAfStrokeRisk, true);
  assert.equal(afMale.showVteBleedRisk, false);
  assert.equal(afMale.showSwitchingSection, false);
  assert.equal(afMale.showPregnancyCheck, false);
  assert.equal(afMale.showActiveBleedingCheck, true);
  assert.equal(afMale.showMedicationReconciliation, true);

  const vteSwitchWarfarin = buildConditionalQuestionVisibility({
    indication: 'EXTENDED_VTE',
    sex: 'female',
    isSwitching: 'Yes',
    currentAnticoagulant: 'Warfarin',
    crcl: 24,
  });
  assert.equal(vteSwitchWarfarin.showAfStrokeRisk, false);
  assert.equal(vteSwitchWarfarin.showVteBleedRisk, true);
  assert.equal(vteSwitchWarfarin.showExtendedVteRecurrenceRisk, true);
  assert.equal(vteSwitchWarfarin.showInrField, true);
  assert.equal(vteSwitchWarfarin.showLastDoseTiming, true);
  assert.equal(vteSwitchWarfarin.showPregnancyCheck, true);
  assert.equal(vteSwitchWarfarin.showRenalCautionReview, true);
});

test('buildActionableCorrectionQueue merges, deduplicates, and prioritizes ERROR > HOLD > REQUIRED', () => {
  const validation = validateClinicalInputSnapshot({ patient: { sbp: 110, dbp: 130 } });
  const evaluation = {
    adaptiveQuestionnaire: {
      questions: [
        { id: 'Q_SERUM_CREATININE', fieldPath: 'laboratoryVitals.serumCreatinine', label: 'Serum creatinine', priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY', clinicalRationale: 'Needed for CrCl', affectsDrugs: ['Apixaban'] },
        { id: 'Q_ACTIVE_BLEEDING', fieldPath: 'laboratoryVitals.activeBleeding', label: 'Active bleeding', priority: 'CRITICAL_SAFETY', clinicalRationale: 'Absolute contraindication', affectsDrugs: ['Apixaban'] },
      ],
    },
  };
  const queue = buildActionableCorrectionQueue(validation, evaluation);
  assert.equal(queue.length, 3);
  assert.equal(queue[0].severity, 'ERROR');
  assert.equal(queue[1].severity, 'HOLD');
  assert.equal(queue[2].severity, 'REQUIRED');
  assert.equal(queue[0].stepNumber, 1);
  assert.equal(queue[1].stepNumber, 3);
});
