import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

const clinicalInfo = {
  indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No',
  rheumaticMitralStenosis: 'No', pregnancy: 'No'
};
const laboratoryVitals = { crcl: 72, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' };
const baseline = {
  patient: { age: 68, sex: 'male', weight: 78, creatinine: 1.0 },
  clinicalInfo, laboratoryVitals, medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }
};

for (const region of ['USA', 'EU', 'INDIA']) {
  for (const drug of ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban']) {
    test(`${region} ${drug}: shared safety gates suppress a candidate on unsafe or incomplete input`, () => {
      for (const override of [
        { laboratoryVitals: { ...laboratoryVitals, activeBleeding: 'Yes' } },
        { laboratoryVitals: { ...laboratoryVitals, crcl: '' } },
        { clinicalInfo: { ...clinicalInfo, mechanicalValve: 'Yes' } },
        { medicationReconciliationStatus: 'NOT_STARTED' },
        { patient: { ...baseline.patient, age: 17 } }
      ]) {
        const result = evaluateNoacDoseCandidate({ ...baseline, region, drug, ...override });
        assert.equal(result.candidate, null, JSON.stringify(override));
        assert.equal(result.actionable, false);
        assert.equal(result.automatedPrescribing, false);
      }
    });
  }
}
