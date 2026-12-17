import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

function assess({ region = 'EU', age = 74, crcl = 51, procedure = 'HIP', capsule = '110 mg',
  stage = 'SURGERY_DAY_START', hours = 2, first = 'Yes', confirmed = true, haemostasis = 'Yes',
  neuraxial = 'Yes', meds = [], hepatic = 'No' } = {}) {
  return evaluateNoacDoseCandidate({
    region, drug: 'Dabigatran', patient: { age, sex: 'male', weight: 78 },
    clinicalInfo: {
      indication: 'ORTHO_VTEP', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No',
      orthopaedicProcedure: procedure, orthopaedicHours: hours, orthopaedicPradaxaStage: stage,
      orthopaedicFirstDose: first, orthopaedicHaemostasis: haemostasis, orthopaedicNeuraxialSafety: neuraxial
    },
    laboratoryVitals: { crcl, serumCreatinine: 1.2, activeBleeding: 'No', liverDisease: hepatic, cirrhosis: 'No' },
    medications: meds, medicationReconciliationStatus: meds.length ? 'COMPLETE' : 'EMPTY_CONFIRMED',
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
      orthopaedicPradaxaCapsuleStrength: capsule, orthopaedicPradaxaPlanConfirmed: confirmed }
  });
}

// FDA Pradaxa section 2.2 and EU Pradaxa section 4.2 Table 1.
test('FDA hip and EMA hip and knee surgery-day candidates match the label window', () => {
  for (const [region, procedure, duration] of [['USA','HIP',/28–35/], ['EU','HIP',/28–35/], ['EU','KNEE',/10 days/]]) {
    for (const hours of [1, 4]) {
      const result = assess({ region, procedure, hours });
      assert.equal(result.candidate?.dose, '110 mg', JSON.stringify(result.flags));
      assert.equal(result.candidate.frequency, 'Single initial dose');
      assert.match(result.candidate.instructions.join(' '), duration);
      assert.equal(result.actionable, false);
    }
    for (const hours of [0.99, 4.01, '', null]) assert.equal(assess({ region, procedure, hours }).candidate, null);
  }
  assert.equal(assess({ region: 'USA', procedure: 'KNEE' }).candidate, null);
  assert.equal(assess({ region: 'INDIA' }).candidate, null);
});

test('EU age and renal reductions apply once; U.S. hip has a separate renal boundary', () => {
  for (const cfg of [{ age: 75 }, { crcl: 30 }, { crcl: 50 }, { age: 80, crcl: 30 }]) {
    const candidate = assess({ ...cfg, capsule: '75 mg' }).candidate;
    assert.equal(candidate?.dose, '75 mg');
    assert.equal(assess(cfg).candidate, null);
  }
  assert.equal(assess({ crcl: 29.99, capsule: '75 mg' }).candidate, null);
  assert.equal(assess({ region: 'USA', crcl: 30 }).candidate, null);
  assert.equal(assess({ region: 'USA', crcl: 30.01, age: 75 }).candidate?.dose, '110 mg');
});

test('later-day initiation and maintenance use full once-daily label doses after phase verification', () => {
  for (const [region, age, capsule, dose] of [['USA', 75, '110 mg', '220 mg'], ['EU', 74, '110 mg', '220 mg'], ['EU', 75, '75 mg', '150 mg']]) {
    for (const [stage, first] of [['LATER_DAY_START','Yes'], ['MAINTENANCE','No']]) {
      const result = assess({ region, age, capsule, stage, first, hours: '' });
      assert.equal(result.candidate?.dose, dose);
      assert.equal(result.candidate.frequency, 'Once daily');
      assert.equal(assess({ region, age, capsule, stage, first: 'Unknown' }).candidate, null);
    }
  }
  for (const cfg of [{ haemostasis: 'No' }, { neuraxial:'Unknown' }, { confirmed:false }, { hepatic:'Unknown' },
    { stage:'MAINTENANCE',first:'Yes' }, { meds:['verapamil'] }, { meds:['unknown medicine'] }]) {
    assert.equal(assess(cfg).candidate, null, JSON.stringify(cfg));
  }
});

const labelCohorts = [
  ['USA', 'HIP', 74, '110 mg', '110 mg', '220 mg'],
  ['EU', 'HIP', 74, '110 mg', '110 mg', '220 mg'],
  ['EU', 'HIP', 75, '75 mg', '75 mg', '150 mg'],
  ['EU', 'KNEE', 74, '110 mg', '110 mg', '220 mg'],
  ['EU', 'KNEE', 75, '75 mg', '75 mg', '150 mg']
];
for (const [region, procedure, age, capsule, firstDose, dailyDose] of labelCohorts) {
  test(`${region} ${procedure} ${capsule}: all three documented phases`, () => {
    for (const [stage, first, expected] of [
      ['SURGERY_DAY_START', 'Yes', firstDose],
      ['LATER_DAY_START', 'Yes', dailyDose],
      ['MAINTENANCE', 'No', dailyDose]
    ]) {
      const result = assess({ region, procedure, age, capsule, stage, first });
      assert.equal(result.candidate?.dose, expected);
      assert.equal(result.candidate.frequency, stage === 'SURGERY_DAY_START' ? 'Single initial dose' : 'Once daily');
      assert.equal(result.candidate.ruleId, `DABIGATRAN_${region}_ORTHO_${procedure}_${parseInt(capsule, 10)}_${stage}`);
      assert.equal(result.candidate.requiresClinicianApproval, true);
      assert.equal(result.actionable, false);
    }
  });
}
