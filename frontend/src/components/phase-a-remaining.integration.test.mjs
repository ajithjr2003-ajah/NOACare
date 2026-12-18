import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
import { medicalEligibility, medicalBleedingExclusions, MEDICAL_PROPHYLAXIS } from '../clinicalRules/xareltoMedicalProphylaxis.js';

const medical = { indication: MEDICAL_PROPHYLAXIS, medicalPlannedDuration: 31, medicalCourseDay: 1,
  ...Object.fromEntries(medicalEligibility.map(([key]) => [key,'Yes'])),
  ...Object.fromEntries(medicalBleedingExclusions.map(([key]) => [key,'No'])) };
const vascular = { vascularDiagnosisVerified: 'Yes', vascularBenefitConfirmed: 'Yes', vascularNeurologicExclusions: 'Yes' };
const asa = { name: 'aspirin', route: 'Oral', routeConfirmed: true, frequency: 'Once daily', dose: '81 mg' };
function assess(region, clinicalInfo, { crcl = 65, labs = {}, meds = [], safety = {} } = {}) {
  return evaluateNoacDoseCandidate({
    region, drug: 'Rivaroxaban', patient: { age: 65, sex: 'male', weight: 78 },
    clinicalInfo: { activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No', ...clinicalInfo },
    laboratoryVitals: { crcl, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No', ...labs },
    medications: meds, medicationReconciliationStatus: meds.length ? 'COMPLETE' : 'EMPTY_CONFIRMED',
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
      indiaProduct: { profile: 'RIVAXA', currentLabelAndAuthorizationConfirmed: true }, ...safety }
  });
}

test('FDA acute medical prophylaxis respects unrounded renal and total-course boundaries', () => {
  for (const crcl of [15, 29.99, 30]) for (const duration of [31, 39]) {
    const result = assess('USA', { ...medical, medicalPlannedDuration: duration, medicalCourseDay: duration }, { crcl });
    assert.equal(result.candidate?.dose, '10 mg', JSON.stringify(result.flags));
    assert.equal(result.candidate.frequency, 'Once daily');
    assert.match(result.candidate.instructions.join(' '), new RegExp(`${duration} total days`));
    assert.equal(result.actionable, false);
  }
  for (const change of [{ medicalCourseDay: 0 }, { medicalCourseDay: 32 }, { medicalPlannedDuration: 30 },
    { medicalPlannedDuration: 40 }, { medicalInpatientStart: 'No' }, { medicalRecentBleeding: 'Unknown' }]) {
    assert.equal(assess('USA', { ...medical, ...change }).candidate, null);
  }
  for (const [key] of medicalBleedingExclusions) assert.equal(assess('USA', { ...medical, [key]: 'Yes' }).candidate, null);
  assert.equal(assess('USA', medical, { crcl: 14.99 }).candidate, null);
  assert.equal(assess('USA', medical, { meds: [asa] }).candidate, null);
  assert.equal(assess('INDIA', medical).candidate, null);
  assert.equal(assess('EU', medical).candidate, null);
});

for (const region of ['USA','EU']) {
  test(`${region} CAD and PAD candidates require the exact aspirin schedule and complete safety inputs`, () => {
    for (const indication of ['CAD','PAD']) {
      const context = { ...vascular, indication, vascularRecentRevascularization: 'No' };
      for (const dose of ['75 mg','100 mg']) {
        const result = assess(region, context, { meds: [{ ...asa, dose }], crcl: 30 });
        assert.equal(result.candidate?.ruleId, `RIVAROXABAN_${region}_${indication}_ASA`, JSON.stringify(result.flags));
        assert.equal(result.candidate.dose, '2.5 mg');
        assert.equal(result.candidate.frequency, 'Twice daily');
        assert.match(result.candidate.instructions.join(' '), new RegExp(dose));
        assert.equal(result.actionable, false);
      }
      for (const meds of [[], [{ ...asa, dose: '101 mg' }], [{ ...asa, dose: '74 mg' }], [{ ...asa, routeConfirmed: false }],
        [{ ...asa, frequency: 'Twice daily' }], [asa, { name: 'clopidogrel' }], [asa, { name: 'unknown' }]]) {
        assert.equal(assess(region, context, { meds }).candidate, null);
      }
      assert.equal(assess(region, context, { meds: [asa], crcl: 29.99 }).candidate, null);
      assert.equal(assess(region, context, { meds: [asa], labs: { activeBleeding: 'Yes' } }).candidate, null);
      assert.equal(assess(region, { ...context, vascularNeurologicExclusions: 'Unknown' }, { meds: [asa] }).candidate, null);
    }
    const after = { ...vascular, indication: 'PAD', vascularRecentRevascularization: 'Yes' };
    assert.equal(assess(region, after, { meds: [asa] }).candidate, null);
    assert.equal(assess(region, { ...after, vascularHaemostasis: 'Yes' }, { meds: [asa] }).candidate?.dose, '2.5 mg');
  });
}
test('India does not inherit FDA or EU vascular indications', () => {
  assert.equal(assess('INDIA', { ...vascular, indication: 'CAD' }, { meds: [asa] }).candidate, null);
});

for (const region of ['EU','INDIA']) {
  test(`${region} verified severe renal continuation requires a single prescriber-selected regimen`, () => {
    const input = { indication: 'DVT', treatmentPhase: 'TREATMENT', rivaroxabanTreatmentDay: 22 };
    const confirmed = { rivaroxabanRegionalSevereContinuationConfirmed: true };
    for (const crcl of [15, 29.99]) {
      for (const [flag, dose] of [['rivaroxabanRenalStandardConfirmed','20 mg'],['rivaroxabanRenalContinuationConfirmed','15 mg']]) {
        assert.equal(assess(region, input, { crcl, safety: { [flag]: true } }).candidate, null);
        const result = assess(region, input, { crcl, safety: { ...confirmed, [flag]: true } });
        assert.equal(result.candidate?.dose, dose, JSON.stringify(result.flags));
        if (dose === '15 mg') assert.match(result.candidate.instructions.join(' '), /PK modelling/);
      }
      assert.equal(assess(region, input, { crcl, safety: { ...confirmed, rivaroxabanRenalStandardConfirmed: true,
        rivaroxabanRenalContinuationConfirmed: true } }).candidate, null);
    }
    assert.equal(assess(region, input, { crcl: 14.99, safety: { ...confirmed, rivaroxabanRenalStandardConfirmed: true } }).candidate, null);
  });
}
