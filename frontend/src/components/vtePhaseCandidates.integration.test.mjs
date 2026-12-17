import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

const makeAssessment = (drug, region = 'USA', clinical = {}, other = {}) => ({
  drug,
  region,
  apixabanProfile: region === 'INDIA' ? 'PFIZER_INDIA_PI' : '',
  patient: { age: 65, sex: 'male', weight: 75, liverStatus: 'No known liver disease' },
  clinicalInfo: {
    indication: 'DVT',
    treatmentPhase: 'TREATMENT',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No',
    ...clinical
  },
  laboratoryVitals: {
    crcl: 65, serumCreatinine: 1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No'
  },
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: {
    triplePositiveAPS: 'No', hepaticCoagulopathy: 'No', severeHypersensitivity: 'No', breastfeeding: 'No'
  },
  ...other
});

const checkCandidate = (assessment, dose, phase, labelSection) => {
  const output = evaluateNoacDoseCandidate(assessment);
  assert.equal(output.candidate?.dose, dose);
  assert.equal(output.candidate?.treatmentPhase, phase);
  assert.equal(output.candidate?.sourceReference.section, labelSection);
  assert.equal(output.candidate?.ruleId, `${assessment.drug.toUpperCase()}_${assessment.region}_VTE_${phase}`);
  assert.equal(output.ddiScreeningStatus, 'COMPLETED');
  assert.equal(output.candidate?.requiresClinicianApproval, true);
  assert.equal(output.candidate?.notAnOrder, true);
  assert.equal(output.actionable, false);
  return output;
};

for (const [region, section] of [['USA', '2.1'], ['EU', '4.2']]) {
  test(`${region} apixaban implements treatment day 7/8 and six-month extension boundaries`, () => {
    checkCandidate(makeAssessment('apixaban', region, { apixabanTreatmentDay: '7' }), '10 mg', 'INITIAL', section);
    checkCandidate(makeAssessment('apixaban', region, { apixabanTreatmentDay: '8' }), '5 mg', 'CONTINUATION', section);
    for (const months of ['', 5.99]) {
      assert.equal(evaluateNoacDoseCandidate(makeAssessment('apixaban', region, {
        treatmentPhase: 'EXTENDED', completedTreatmentMonths: months
      })).candidate, null);
    }
    checkCandidate(makeAssessment('apixaban', region, {
      treatmentPhase: 'EXTENDED', completedTreatmentMonths: '6'
    }), '2.5 mg', 'EXTENDED', section);
  });

  test(`${region} rivaroxaban implements treatment day 21/22 and six-month extension boundaries`, () => {
    checkCandidate(makeAssessment('rivaroxaban', region, { rivaroxabanTreatmentDay: '21' }), '15 mg', 'INITIAL', section);
    checkCandidate(makeAssessment('rivaroxaban', region, { rivaroxabanTreatmentDay: '22' }), '20 mg', 'CONTINUATION', section);
    for (const months of ['', 5.99]) {
      assert.equal(evaluateNoacDoseCandidate(makeAssessment('rivaroxaban', region, {
        treatmentPhase: 'EXTENDED', completedTreatmentMonths: months, extendedVteRecurrenceRisk: 'NOT_HIGH'
      })).candidate, null);
    }
    const extended = checkCandidate(makeAssessment('rivaroxaban', region, {
      treatmentPhase: 'EXTENDED', completedTreatmentMonths: '6', extendedVteRecurrenceRisk: 'NOT_HIGH'
    }), '10 mg', 'EXTENDED', section);
    assert.match(extended.candidate.instructions[0], /with or without food/);
  });
}

test('EU extended rivaroxaban defers high or undocumented recurrence risk', () => {
  for (const risk of ['', 'HIGH']) {
    const output = evaluateNoacDoseCandidate(makeAssessment('rivaroxaban', 'EU', {
      treatmentPhase: 'EXTENDED', completedTreatmentMonths: 6, extendedVteRecurrenceRisk: risk
    }));
    assert.equal(output.candidate, null);
    assert.ok(output.flags.some(flag => flag.code === 'EU_EXTENDED_VTE_RECURRENCE_RISK_REVIEW'));
  }
});

for (const drug of ['apixaban', 'rivaroxaban']) {
  const dayKey = `${drug}TreatmentDay`;
  test(`${drug} rejects missing, contradictory, or malformed treatment-day criteria`, () => {
    for (const phaseFields of [
      { treatmentPhase: 'INITIAL', [dayKey]: 22 },
      { [dayKey]: '' },
      { [dayKey]: true },
      { [dayKey]: 1.5 }
    ]) {
      assert.equal(evaluateNoacDoseCandidate(makeAssessment(drug, 'USA', phaseFields)).candidate, null);
    }
  });

  test(`${drug} PE confirms both Hestia findings and retains shared bleeding, DDI and regional gates`, () => {
    const stable = { indication: 'PE', [dayKey]: 3, hestiaInstability: 'No', hestiaThrombolysis: 'No' };
    assert.ok(evaluateNoacDoseCandidate(makeAssessment(drug, 'USA', stable)).candidate);
    for (const override of [
      { hestiaThrombolysis: 'Yes' },
      { hestiaThrombolysis: 'Unknown', hemodynamicallyUnstablePE: 'No' },
      { hestiaInstability: 'Yes', hemodynamicallyUnstablePE: 'No' },
      { activeMajorBleeding: 'Yes' }
    ]) {
      assert.equal(evaluateNoacDoseCandidate(makeAssessment(drug, 'USA', { ...stable, ...override })).candidate, null);
    }

    assert.equal(evaluateNoacDoseCandidate(makeAssessment(drug, 'USA', stable, {
      medications: ['ketoconazole'], medicationReconciliationStatus: 'COMPLETE'
    })).candidate, null);
    assert.equal(evaluateNoacDoseCandidate(makeAssessment(drug, 'INDIA', stable)).candidate, null);
  });
}

test('US rivaroxaban NVAF uses 15 mg from CrCl 30 through 50 and retains the severe renal review', () => {
  for (const [crcl, expected] of [[29.99, null], [30, '15 mg'], [50, '15 mg'], [50.01, '20 mg']]) {
    const input = makeAssessment('rivaroxaban', 'USA', { indication: 'NVAF' });
    input.laboratoryVitals.crcl = crcl;
    const result = evaluateNoacDoseCandidate(input);
    assert.equal(result.candidate?.dose || null, expected);
    if (expected === '15 mg') assert.equal(result.candidate?.ruleId, 'RIVAROXABAN_USA_NVAF_MODERATE_RENAL');
  }
});
