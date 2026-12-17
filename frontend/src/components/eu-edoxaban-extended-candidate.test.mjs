import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

const base = {
  drug: 'edoxaban',
  region: 'EU',
  currentAnticoagulant: 'Edoxaban',
  patient: { age: 65, sex: 'male', weight: 60.01 },
  clinicalInfo: {
    indication: 'DVT', treatmentPhase: 'EXTENDED', priorVteTreatmentCompleted: 'Yes',
    currentAnticoagulant: 'Edoxaban', initialParenteralDays: 5, activeMajorBleeding: 'No',
    mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No'
  },
  laboratoryVitals: { crcl: 50.01, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: {
    severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No'
  }
};

function evaluate({ patient, clinicalInfo, laboratoryVitals, ...rest } = {}) {
  return evaluateNoacDoseCandidate({
    ...base, ...rest,
    patient: { ...base.patient, ...patient },
    clinicalInfo: { ...base.clinicalInfo, ...clinicalInfo },
    laboratoryVitals: { ...base.laboratoryVitals, ...laboratoryVitals }
  });
}

test('EMA Lixiana continued recurrence prevention uses the label regimen and reduction boundaries', () => {
  const standard = evaluate();
  assert.equal(standard.candidate?.dose, '60 mg', JSON.stringify(standard.flags));
  assert.equal(standard.candidate.frequency, 'Once daily');
  assert.equal(standard.candidate.indication, 'EXTENDED_VTE');
  assert.equal(standard.candidate.ruleId, 'EDOXABAN_EU_EXTENDED_VTE_STANDARD');
  assert.match(standard.candidate.sourceReference, /lixiana-epar-product-information/);
  assert.equal(standard.candidate.requiresClinicianApproval, true);
  assert.equal(standard.actionable, false);
  for (const fields of [
    { patient: { weight: 60 } },
    { laboratoryVitals: { crcl: 50 } },
    { laboratoryVitals: { crcl: 15 } }
  ]) assert.equal(evaluate(fields).candidate?.dose, '30 mg');
});

test('EMA Lixiana continuation suppresses missing or conflicting phase, DDI, and safety data', () => {
  for (const fields of [
    { currentAnticoagulant: 'Warfarin' },
    { clinicalInfo: { currentAnticoagulant: '' } },
    { clinicalInfo: { priorVteTreatmentCompleted: 'Unknown' } },
    { clinicalInfo: { initialParenteralDays: 4 } },
    { clinicalInfo: { initialParenteralDays: 5.5 } },
    { laboratoryVitals: { crcl: 14.99 } },
    { laboratoryVitals: { activeBleeding: 'Yes' } },
    { medications: ['rifampicin'], medicationReconciliationStatus: 'COMPLETE' },
    { medicationReconciliationStatus: 'NOT_PERFORMED' },
    { region: 'USA' },
    { region: 'India' }
  ]) assert.equal(evaluate(fields).candidate, null, JSON.stringify(fields));
});

test('FDA Savaysa standalone extended recurrence prevention stays outside the supported indication scope', () => {
  for (const indication of ['DVT', 'PE', 'EXTENDED VTE']) {
    const result = evaluate({ region: 'USA', clinicalInfo: { indication } });
    assert.equal(result.candidate, null, JSON.stringify({ indication, result }));
    assert.equal(result.actionable, false);
  }
});

test('EMA Lixiana continuation carries the periodic hepatic monitoring criterion', () => {
  const result = evaluate();
  assert.match(result.candidate.instructions.join(' '), /liver function testing before initiation/);
  assert.match(result.candidate.instructions.join(' '), /periodic hepatic monitoring for treatment beyond one year/);
});

test('EMA Lixiana hepatic evidence holds above twice transaminase ULN and at or above 1.5 times bilirubin ULN', () => {
  const laboratoryVitals = {
    alt: 80, altUpperLimitNormal: 40,
    ast: 60, astUpperLimitNormal: 30,
    bilirubin: 1.49, bilirubinUpperLimitNormal: 1
  };
  assert.equal(evaluate({ laboratoryVitals }).candidate?.dose, '60 mg');
  for (const change of [{ alt: 80.01 }, { ast: 60.01 }, { bilirubin: 1.5 }, { bilirubinUpperLimitNormal: '' }]) {
    assert.equal(evaluate({ laboratoryVitals: { ...laboratoryVitals, ...change } }).candidate, null);
  }
});
