import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

function assess({ region = 'USA', crcl = 25, clinical = {}, safety = {}, medications = [], reconciliation,
  labs = {} } = {}) {
  return evaluateNoacDoseCandidate({
    region, drug: 'Rivaroxaban', patient: { age: 67, sex: 'male', weight: 75 },
    clinicalInfo: { indication: 'DVT', treatmentPhase: 'TREATMENT', rivaroxabanTreatmentDay: 21,
      activeMajorBleeding: 'No', mechanicalValve: 'No', pregnancy: 'No', rheumaticMitralStenosis: 'No', ...clinical },
    laboratoryVitals: { crcl, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No', ...labs },
    medications, medicationReconciliationStatus: reconciliation ?? (medications.length ? 'COMPLETE' : 'EMPTY_CONFIRMED'),
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
      indiaProduct: { profile: 'RIVAXA', currentLabelAndAuthorizationConfirmed: true }, ...safety }
  });
}

const verifiedUS = { usRivaroxabanVteSevereRenalConfirmed: true };
// FDA Xarelto sections 2.1, 5.4 and 8.6.
for (const [phase, input, dose, frequency, food] of [
  ['INITIAL', { rivaroxabanTreatmentDay: 21 }, '15 mg', 'Twice daily for 21 days', /Take with food/],
  ['CONTINUATION', { rivaroxabanTreatmentDay: 22 }, '20 mg', 'Once daily', /Take with food/],
  ['EXTENDED', { treatmentPhase: 'EXTENDED', completedTreatmentMonths: 6 }, '10 mg', 'Once daily', /with or without food/]
]) {
  test(`FDA renal surveillance: ${phase} dose and unrounded CrCl boundaries`, () => {
    for (const crcl of [15, 29.99]) {
      const review = assess({ crcl, clinical: input, safety: verifiedUS });
      assert.equal(review.candidate?.dose, dose, JSON.stringify(review.flags));
      assert.equal(review.candidate.frequency, frequency);
      assert.equal(review.candidate.ruleId, `RIVAROXABAN_USA_VTE_${phase}_SEVERE_RENAL`);
      assert.match(review.candidate.instructions.join(' '), food);
      assert.match(review.candidate.instructions.join(' '), /blood loss/);
      assert.equal(review.actionable, false);
      assert.equal(assess({ crcl, clinical: input }).candidate, null);
    }
    assert.equal(assess({ crcl: 14.99, clinical: input, safety: verifiedUS }).candidate, null);
    assert.equal(assess({ crcl: 30, clinical: input }).candidate?.dose, dose);
  });
}

for (const region of ['EU', 'INDIA']) {
  test(`${region} moderate renal standard continuation requires a single verified selection`, () => {
    const clinical = { rivaroxabanTreatmentDay: 22 };
    const selectStandard = { rivaroxabanRenalStandardConfirmed: true };
    const selectReduced = { rivaroxabanRenalContinuationConfirmed: true };
    for (const crcl of [30, 49.99]) {
      const result = assess({ region, clinical, crcl, safety: selectStandard });
      assert.equal(result.candidate?.dose, '20 mg', JSON.stringify(result.flags));
      assert.equal(result.candidate.frequency, 'Once daily');
      assert.equal(result.candidate.ruleId, `RIVAROXABAN_${region}_VTE_CONTINUATION_MODERATE_RENAL_STANDARD`);
      assert.match(result.candidate.instructions.join(' '), /Take with food/);
      assert.equal(assess({ region, clinical, crcl, safety: selectReduced }).candidate?.dose, '15 mg');
      assert.equal(assess({ region, clinical, crcl, safety: { ...selectReduced, ...selectStandard } }).candidate, null);
      assert.equal(assess({ region, clinical, crcl }).candidate, null);
    }
    assert.equal(assess({ region, clinical, crcl: 29.99, safety: selectStandard }).candidate, null);
    assert.equal(assess({ region, clinical, crcl: 50 }).candidate?.dose, '20 mg');
    if (region === 'INDIA') {
      assert.equal(assess({ region, clinical, crcl: 40, safety: { ...selectStandard, indiaProduct: null } }).candidate, null);
    }
  });
}

test('renal attestation does not bypass bleeding, DDI, incomplete data or treatment phase', () => {
  for (const cfg of [
    { labs: { activeBleeding: 'Yes' } }, { labs: { liverDisease: 'Unknown' } },
    { medications: ['ketoconazole', 'aspirin'] }, { reconciliation: 'NOT_PERFORMED' },
    { clinical: { treatmentPhase: 'CONTINUATION', rivaroxabanTreatmentDay: 21 } },
    { clinical: { indication: 'PE', hemodynamicallyUnstablePE: 'Yes' } },
    { clinical: { treatmentPhase: 'EXTENDED', completedTreatmentMonths: 5.99 } },
    { clinical: { indication: 'NVAF' } }, { crcl: null }
  ]) assert.equal(assess({ safety: verifiedUS, ...cfg }).candidate, null, JSON.stringify(cfg));
});
