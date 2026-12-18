import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';
import { resolveSwitchingSourceProfile } from './switchingSourceProfileGate.js';
import { integrateSwitchingReview } from './integratedSwitchingReview.js';

const fixture = {
  region: 'INDIA', apixabanProfile: 'PFIZER_INDIA_PI',
  patient: { age: 70, sex: 'male', weight: 75 },
  clinicalInfo: {
    indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No', pregnancy: 'No'
  },
  laboratoryVitals: { crcl: 75, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
  medicationReconciliationStatus: 'EMPTY_CONFIRMED', medications: [],
  additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }
};
function evaluate(drug, { patient, clinicalInfo, laboratoryVitals, verification, ...rest } = {}) {
  const profile = drug === 'apixaban' ? 'PFIZER_INDIA_PI' : 'RIVAXA';
  return evaluateNoacDoseCandidate({
    ...fixture, ...rest, drug,
    patient: { ...fixture.patient, ...patient },
    clinicalInfo: { ...fixture.clinicalInfo, ...clinicalInfo },
    laboratoryVitals: { ...fixture.laboratoryVitals, ...laboratoryVitals },
    additionalSafety: { ...fixture.additionalSafety, indiaProduct: verification === undefined
      ? { profile, currentLabelAndAuthorizationConfirmed: true } : verification }
  });
}

test('India Eliquis NVAF requires two documented criteria for dose reduction', () => {
  for (const [age, weight, expected] of [[79, 61, '5 mg'], [80, 61, '5 mg'], [80, 60, '2.5 mg']]) {
    const result = evaluate('apixaban', { patient: { age, weight } });
    assert.equal(result.candidate?.dose, expected, JSON.stringify(result.flags));
    assert.equal(result.candidate.frequency, 'Twice daily');
    assert.equal(result.actionable, false);
  }
  assert.equal(evaluate('apixaban', { laboratoryVitals: { crcl: 29.99 } }).candidate, null);
});

test('India Eliquis treatment phases and prior therapy stay distinct', () => {
  for (const [day, dose] of [[7, '10 mg'], [8, '5 mg']]) {
    assert.equal(evaluate('apixaban', { clinicalInfo: {
      indication: 'DVT', treatmentPhase: 'TREATMENT', apixabanTreatmentDay: day
    } }).candidate?.dose, dose);
  }
  for (const [months, dose] of [[5.99, null], [6, '2.5 mg']]) {
    assert.equal(evaluate('apixaban', { clinicalInfo: {
      indication: 'DVT', treatmentPhase: 'EXTENDED', completedTreatmentMonths: months
    } }).candidate?.dose ?? null, dose);
  }
});

test('Abbott Rivaxa NVAF and VTE boundaries retain phase and food requirements', () => {
  for (const [crcl, expected] of [[29.99, null], [30, '15 mg'], [49.99, '15 mg'], [50, '20 mg']]) {
    const result = evaluate('rivaroxaban', { laboratoryVitals: { crcl } });
    assert.equal(result.candidate?.dose ?? null, expected, JSON.stringify(result.flags));
    if (expected) assert.match(result.candidate.instructions.join(' '), /with food/i);
  }
  for (const [day, dose] of [[21, '15 mg'], [22, '20 mg']]) {
    const result = evaluate('rivaroxaban', { clinicalInfo: {
      indication: 'DVT', treatmentPhase: 'TREATMENT', rivaroxabanTreatmentDay: day
    } });
    assert.equal(result.candidate?.dose, dose, JSON.stringify(result.flags));
  }
  const extended = { indication: 'DVT', treatmentPhase: 'EXTENDED', completedTreatmentMonths: 6 };
  assert.equal(evaluate('rivaroxaban', { clinicalInfo: extended }).candidate, null);
  assert.equal(evaluate('rivaroxaban', { clinicalInfo: { ...extended, extendedVteRecurrenceRisk: 'NOT_HIGH' } }).candidate?.dose, '10 mg');
});

test('India candidates are suppressed by missing approval, mismatched product and multiple interactions', () => {
  for (const drug of ['apixaban', 'rivaroxaban']) {
    for (const verification of [null, { profile: 'XARELTO', currentLabelAndAuthorizationConfirmed: true }]) {
      assert.equal(evaluate(drug, { verification }).candidate, null);
    }
    assert.equal(evaluate(drug, { laboratoryVitals: { activeBleeding: 'Yes' } }).candidate, null);
    const interaction = evaluate(drug, { medications: ['ketoconazole', 'aspirin'], medicationReconciliationStatus: 'COMPLETE' });
    assert.equal(interaction.candidate, null);
    assert.ok(interaction.flags.filter(x => x.code?.startsWith('DDI_')).length >= 2);
  }
});

test('verified Pfizer India Eliquis compares INR strictly below 2.0 and rejects cross-product confirmation', () => {
  const matrix = JSON.parse(readFileSync(new URL('../clinicalRules/switching-label-evidence-matrix.json', import.meta.url)));
  const inputs = {
    region: 'INDIA', currentAnticoagulant: 'Warfarin', newAnticoagulant: 'Apixaban',
    productName: 'Pfizer India Eliquis', productPresentation: '5 mg film-coated tablets',
    indication: 'NVAF', productIdentityVerified: true, sourceRevisionVerified: true, indicationMappingVerified: true
  };
  const sourceProfile = resolveSwitchingSourceProfile(inputs, matrix);
  assert.equal(sourceProfile.profileId, 'INDIA_ELIQUIS_VKA_INR');
  for (const [inr, suffix] of [[1.99, 'MET'], [2, 'NOT_MET'], [2.01, 'NOT_MET']]) {
    const result = evaluateAnticoagulantSwitch({
      ...inputs, sourceProfile, inr, age: 70, now: new Date(2026, 10, 10, 12),
      inrDate: '2026-11-10', lastDoseDate: '2026-11-09', lastDoseTime: '18:00',
      switchDate: '2026-11-10', switchTime: '18:00'
    });
    assert.equal(result.ruleCode, `INDIA_ELIQUIS_VKA_INR_${suffix}`);
    assert.equal(result.startTime, undefined);
    const integrated = {
      switching: result, sourceProfile, region: 'INDIA', currentAnticoagulant: 'Warfarin',
      indication: 'NVAF', target: 'Apixaban', assessedDrug: 'Apixaban',
      dose: evaluate('apixaban'),
      ddi: { screeningCompleted: true, screeningStatus: 'COMPLETED', alerts: [] }
    };
    const checked = integrateSwitchingReview(integrated);
    assert.equal(checked.status, suffix === 'MET' ? 'MANUAL_REVIEW_REQUIRED' : 'BLOCK_AND_CLINICIAN_REVIEW');
    assert.equal(checked.actionable, false);
    if (suffix === 'MET') {
      for (const override of [{ dose: null }, { ddi: null }]) {
        assert.equal(integrateSwitchingReview({ ...integrated, ...override }).status, 'MANUAL_REVIEW_REQUIRED');
      }
    }
  }
  assert.equal(resolveSwitchingSourceProfile({ ...inputs, productName: 'Apigy' }, matrix).evidenceReady, false);
});
