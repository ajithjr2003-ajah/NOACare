import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

const checked = 'XARELTO_LABEL_STUDIED_CO_MEDICINE';
const oral = name => ({ name, route: 'oral', routeConfirmed: true });
const scan = (region, medications, anticoagulant = 'Rivaroxaban') => analyzeNoacInteractions({
  anticoagulant, regulatoryRegion: region, crcl: 65, medications,
  medicationReconciliationStatus: 'COMPLETE'
});
const assessment = (region, medications) => ({
  drug: 'rivaroxaban', region,
  patient: { age: 65, sex: 'male', weight: 75 },
  clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No' },
  laboratoryVitals: { crcl: 65, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
  additionalSafety: { severeHypersensitivity: 'No', triplePositiveAPS: 'No', hepaticCoagulopathy: 'No' },
  medications, medicationReconciliationStatus: 'COMPLETE'
});

for (const [region, medicines] of [['EU', ['digoxin', 'atorvastatin', 'omeprazole']], ['USA', ['omeprazole']]]) {
  for (const medicine of medicines) {
    test(`${region} Xarelto confirms the studied exact oral ${medicine} pair`, () => {
      const meds = [oral(medicine)];
      const ddi = scan(region, meds);
      const alert = ddi.alerts.find(item => item.code === checked);
      assert.ok(alert);
      assert.equal(alert.severity, 'info');
      assert.equal(alert.evidence.region, region);
      assert.equal(ddi.screeningStatus, 'COMPLETED');
      const candidate = evaluateNoacDoseCandidate(assessment(region, meds)).candidate;
      assert.ok(candidate);
      assert.equal(candidate.requiresClinicianApproval, true);
      assert.equal(candidate.dose, '20 mg');
    });
  }
}

test('studied Xarelto oral pair disposition does not transfer across product, route or label', () => {
  const cases = [
    scan('USA', [oral('atorvastatin')]),
    scan('USA', [oral('digoxin')]),
    scan('EU', [oral('esomeprazole')]),
    scan('EU', [{ ...oral('omeprazole'), routeConfirmed: false }]),
    scan('EU', [{ ...oral('omeprazole'), route: 'intravenous' }]),
    scan('EU', [oral('omeprazole')], 'Edoxaban'),
    scan('INDIA', [oral('omeprazole')])
  ];
  for (const result of cases) {
    assert.equal(result.alerts.some(alert => alert.code === checked), false);
  }
});

test('other bleeding and coverage findings continue to suppress Xarelto candidates', () => {
  for (const other of ['aspirin', 'Unknown active ingredient', 'omeprazole']) {
    const result = evaluateNoacDoseCandidate(assessment('EU', [oral('omeprazole'), oral(other)]));
    assert.equal(result.candidate, null);
  }
});

test('FDA Xarelto screens the studied oral ranitidine pair without changing ordinary renal selection', () => {
  const ranitidine = oral('ranitidine');
  const input = assessment('USA', [ranitidine]);
  const evidence = scan('USA', [ranitidine]).alerts.find(alert => alert.code === checked);
  assert.match(JSON.stringify(evidence), /12\.3/);
  assert.match(JSON.stringify(evidence), /oral ranitidine pair/);
  assert.equal(evaluateNoacDoseCandidate(input).candidate?.dose, '20 mg');
  assert.equal(evaluateNoacDoseCandidate({
    ...input, laboratoryVitals: { ...input.laboratoryVitals, crcl: 50 }
  }).candidate?.dose, '15 mg');
  for (const medications of [[{ ...ranitidine, routeConfirmed: false }],
    [ranitidine, oral('aspirin')], [ranitidine, ranitidine]]) {
    assert.equal(evaluateNoacDoseCandidate({ ...input, medications }).candidate, null);
  }
  for (const region of ['EU', 'INDIA']) {
    assert.ok(!scan(region, [ranitidine]).alerts.some(alert => alert.code === checked));
  }
});
