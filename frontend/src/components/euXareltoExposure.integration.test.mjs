import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

const input = {
  drug: 'rivaroxaban', region: 'EU',
  patient: { age: 61, sex: 'male', weight: 79 },
  clinicalInfo: {
    indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No'
  },
  laboratoryVitals: { crcl: 60, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
  additionalSafety: { severeHypersensitivity: 'No', triplePositiveAPS: 'No', hepaticCoagulopathy: 'No' },
  medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED'
};

for (const medicine of ['erythromycin', 'fluconazole']) {
  const code = `EU_XARELTO_${medicine.toUpperCase()}_EXPOSURE_REVIEW`;
  test(`EU Xarelto screens ${medicine} without importing a US renal threshold`, () => {
    for (const crcl of [null, 49.99, 50, 79.99, 80, 100]) {
      for (const region of ['EU', 'USA', 'INDIA']) {
        const result = analyzeNoacInteractions({
          anticoagulant: 'Rivaroxaban', regulatoryRegion: region, crcl,
          medications: [{ name: medicine, route: 'oral', routeConfirmed: true }],
          medicationReconciliationStatus: 'COMPLETE'
        });
        const alert = result.alerts.find(alert => alert.code === code);
        assert.equal(Boolean(alert), region === 'EU');
        if (alert) assert.match(alert.evidence.url, /ema\.europa\.eu/);
      }
    }
  });

  test(`EU Xarelto ${medicine} alert suppresses an otherwise supported candidate`, () => {
    assert.ok(evaluateNoacDoseCandidate(input).candidate);
    const result = evaluateNoacDoseCandidate({
      ...input, medications: [medicine], medicationReconciliationStatus: 'COMPLETE'
    });
    assert.equal(result.candidate, null);
    assert.ok(result.flags.some(flag => flag.code === `DDI_${code}`));
  });
}

test('rivaroxaban hepatic inputs cannot bypass Class B/C or incomplete Child-Pugh review', () => {
  for (const region of ['USA', 'EU']) {
    const assess = clinical => evaluateNoacDoseCandidate({
      ...input, region, laboratoryVitals: { ...input.laboratoryVitals, ...clinical }
    });
    for (const category of ['Incomplete', 'unknown', 'D', {}, true]) {
      const result = assess({ liverDisease: 'Yes', childPughCategory: category });
      assert.equal(result.candidate, null);
      assert.ok(result.flags.some(flag => flag.code === 'CHILD_PUGH_REQUIRED'));
    }
    for (const category of [' b ', 'C']) {
      const result = assess({ childPughCategory: category });
      assert.equal(result.candidate, null);
      assert.ok(result.flags.some(flag => flag.code === 'CHILD_PUGH_B_OR_C' && flag.severity === 'BLOCK'));
    }
    assert.ok(assess({ liverDisease: 'Yes', childPughCategory: 'A' }).candidate);
  }
});
