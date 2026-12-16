import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

const ortho = { indication: 'ORTHO_VTEP', orthopaedicHours: 12, orthopaedicHaemostasis: 'Yes',
  orthopaedicNeuraxialSafety: 'Yes', orthopaedicFirstDose: 'Yes' };
const indiaProduct = { profile: 'PFIZER_INDIA_PI', currentLabelAndAuthorizationConfirmed: true };
function check(region, clinical, { crcl = 15, confirmed = true, patient = {}, labs = {}, meds = [], product = indiaProduct } = {}) {
  return evaluateNoacDoseCandidate({
    drug: 'Apixaban', region, apixabanProfile: 'PFIZER_INDIA_PI', patient: { age: 65, sex: 'male', weight: 75, ...patient },
    clinicalInfo: { indication: 'DVT', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No', ...clinical },
    laboratoryVitals: { crcl, serumCreatinine: 2, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No', ...labs },
    medications: meds, medicationReconciliationStatus: meds.length ? 'COMPLETE' : 'EMPTY_CONFIRMED',
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No',
      breastfeeding: 'No', indiaProduct: product, apixabanSevereRenalConfirmed: confirmed }
  });
}
function expectCandidate(region, clinical, rule, dose, detail, options = {}) {
  for (const crcl of [15, 29.99]) {
    const result = check(region, clinical, { ...options, crcl });
    const candidate = result.candidate;
    assert.equal(candidate?.ruleId, `APIXABAN_${region}_${rule}_SEVERE_RENAL`, JSON.stringify(result.flags));
    assert.equal(candidate.dose, dose);
    assert.equal(candidate.frequency, 'Twice daily');
    if (detail) assert.match(candidate.instructions.join(' '), detail);
    assert.equal(result.actionable, false);
    assert.equal(check(region, clinical, { ...options, crcl, confirmed: false }).candidate, null);
  }
  assert.equal(check(region, clinical, { ...options, crcl: 14.99 }).candidate, null);
}
for (const [region, hip, knee] of [['USA', /35 days/, /12 days/], ['EU', /32–38 days/, /10–14 days/], ['INDIA', /32–38 days/, /10–14 days/]]) {
  test(`${region} verified orthopedic initiation in the severe renal band`, () => {
    for (const [procedure, duration] of [['HIP', hip], ['KNEE', knee]]) {
      expectCandidate(region, { ...ortho, orthopaedicProcedure: procedure }, `ORTHO_${procedure}`, '2.5 mg', duration);
      assert.equal(check(region, { ...ortho, orthopaedicProcedure: procedure, orthopaedicHours: 24 }).candidate?.dose, '2.5 mg');
      assert.equal(check(region, { ...ortho, orthopaedicProcedure: procedure, orthopaedicHours: 24.01 }).candidate, null);
    }
  });
}
for (const region of ['EU', 'INDIA']) {
  test(`${region} verified VTE phases in the severe renal band`, () => {
    for (const indication of ['DVT', 'PE']) {
      const stable = { indication, hemodynamicallyUnstablePE: 'No' };
      expectCandidate(region, { ...stable, apixabanTreatmentDay: 7 }, 'VTE_INITIAL', '10 mg', /first 7 days/);
      expectCandidate(region, { ...stable, apixabanTreatmentDay: 8 }, 'VTE_CONTINUATION', '5 mg', /after the first 7 days/);
      expectCandidate(region, { ...stable, treatmentPhase: 'EXTENDED', completedTreatmentMonths: 6 }, 'VTE_EXTENDED', '2.5 mg', /6 months/);
    }
    assert.equal(check(region, { indication: 'PE', hemodynamicallyUnstablePE: 'Yes', apixabanTreatmentDay: 2 }).candidate, null);
    assert.equal(check(region, { indication: 'DVT', apixabanTreatmentDay: 8, treatmentPhase: 'INITIAL' }).candidate, null);
    assert.equal(check(region, { indication: 'DVT', treatmentPhase: 'EXTENDED', completedTreatmentMonths: 5.99 }).candidate, null);
  });
}
test('Pfizer India NVAF severe renal assessment uses the local two-of-three rule', () => {
  expectCandidate('INDIA', { indication: 'NVAF' }, 'NVAF_STANDARD', '5 mg');
  expectCandidate('INDIA', { indication: 'NVAF' }, 'NVAF_REDUCED', '2.5 mg',
    /TWO of the THREE/, { patient: { age: 80, weight: 60 }, labs: { serumCreatinine: 1.5 } });
  assert.equal(check('INDIA', { indication: 'NVAF' }, { product: null }).candidate, null);
});
test('new attestations do not clear remaining clinical and interaction findings', () => {
  for (const overrides of [{ labs: { activeBleeding: 'Yes' } }, { meds: ['ketoconazole'] },
    { labs: { liverDisease: 'Unknown' } }, { meds: ['unknown medicine'] }]) {
    assert.equal(check('INDIA', { indication: 'DVT', apixabanTreatmentDay: 4 }, overrides).candidate, null);
  }
});
