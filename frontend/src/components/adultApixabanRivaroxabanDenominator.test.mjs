import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
import { acsEligibility } from '../clinicalRules/xareltoVascularPlan.js';

function assess(drug, region, clinical, extra = {}) {
  const medications = extra.medications || [];
  return evaluateNoacDoseCandidate({
    drug, region, apixabanProfile: 'PFIZER_INDIA_PI',
    patient: { age: 76, sex: 'male', weight: 78 },
    clinicalInfo: {
      activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No',
      ...clinical
    },
    laboratoryVitals: { crcl: extra.crcl ?? 70, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
    medications, medicationReconciliationStatus: medications.length ? 'COMPLETE' : 'EMPTY_CONFIRMED',
    additionalSafety: {
      severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
      indiaProduct: { profile: drug === 'Apixaban' ? 'PFIZER_INDIA_PI' : 'RIVAXA', currentLabelAndAuthorizationConfirmed: true }
    }
  });
}

for (const region of ['USA', 'EU', 'INDIA']) {
  const courses = region === 'USA' ? [['HIP', '35 days'], ['KNEE', '12 days']]
    : [['HIP', '5 weeks'], ['KNEE', '2 weeks']];
  for (const [procedure, duration] of courses) {
    test(`${region} Xarelto/Rivaxa ${procedure} adult named-label first-dose scope`, () => {
      const plan = {
        indication: 'ORTHO_VTEP', orthopaedicProcedure: procedure, orthopaedicHours: 6,
        orthopaedicHaemostasis: 'Yes', orthopaedicNeuraxialSafety: 'Yes', orthopaedicFirstDose: 'Yes'
      };
      for (const hours of [6, 10]) {
        const result = assess('Rivaroxaban', region, { ...plan, orthopaedicHours: hours });
        assert.equal(result.candidate?.dose, '10 mg', JSON.stringify(result.flags));
        assert.equal(result.candidate?.frequency, 'Once daily');
        assert.match(result.candidate.instructions.join(' '), new RegExp(duration));
        assert.equal(result.candidate.requiresClinicianApproval, true);
      }
      for (const hours of [5.99, 10.01, [6], [10], true]) {
        assert.equal(assess('Rivaroxaban', region, { ...plan, orthopaedicHours: hours }).candidate, null);
      }
      assert.equal(assess('Rivaroxaban', region, { ...plan, orthopaedicFirstDose: 'No' }).candidate, null);
      assert.equal(assess('Rivaroxaban', region, plan, { crcl: 29.99 }).candidate, null);
    });
  }
}

test('EMA labels ticlopidine with aspirin in ACS, and the executable candidate remains held', () => {
  const clinical = {
    indication: 'ACS',
    ...Object.fromEntries(acsEligibility.map(([key]) => [key, 'Yes'])),
    vascularBenefitConfirmed: 'Yes', acsHoursSinceAdmission: 24, acsDualAntiplateletVerified: 'Yes'
  };
  const oral = (name, dose, frequency = 'Once daily') => ({ name, dose, frequency, route: 'Oral', routeConfirmed: true });
  const aspirin = oral('aspirin', '81 mg');
  assert.ok(assess('Rivaroxaban', 'EU', clinical, { medications: [aspirin, oral('clopidogrel', '75 mg')] }).candidate);
  assert.equal(assess('Rivaroxaban', 'EU', { ...clinical, acsHoursSinceAdmission: [24] },
    { medications: [aspirin] }).candidate, null);
  assert.equal(assess('Rivaroxaban', 'EU', clinical, { medications: [aspirin, oral('ticlopidine', '250 mg', 'Twice daily')] }).candidate, null);
});

test('apixaban postoperative timing requires a scalar numeric interval', () => {
  const plan = {
    indication: 'ORTHO_VTEP', orthopaedicProcedure: 'HIP', orthopaedicHours: '12',
    orthopaedicHaemostasis: 'Yes', orthopaedicNeuraxialSafety: 'Yes', orthopaedicFirstDose: 'Yes'
  };
  assert.ok(assess('Apixaban', 'USA', plan).candidate);
  assert.equal(assess('Apixaban', 'USA', { ...plan, orthopaedicHours: [12] }).candidate, null);
});
