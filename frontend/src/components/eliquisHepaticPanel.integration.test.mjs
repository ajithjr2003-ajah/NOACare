import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

const names = ['EMA Eliquis SmPC', 'Pfizer India Eliquis PI'];
const panel = {
  alt: 80, altUpperLimitNormal: 40, ast: 70, astUpperLimitNormal: 35,
  bilirubin: 1.19, bilirubinUpperLimitNormal: 0.8
};
const assess = (region, labs = {}, clinical = {}, safety = {}) => evaluateNoacDoseCandidate({
  drug: 'Apixaban', region, apixabanProfile: 'PFIZER_INDIA_PI',
  patient: { age: 76, sex: 'male', weight: 78, liverStatus: 'Normal' },
  clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No', treatmentStatus: 'Newly diagnosed', ...clinical },
  laboratoryVitals: { crcl: 65, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No', ...labs },
  medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No',
    indiaProduct: { profile: 'PFIZER_INDIA_PI', currentLabelAndAuthorizationConfirmed: true }, ...safety }
});
for (const [index, region] of ['EU', 'INDIA'].entries()) {
  test(`${region} Eliquis applies distinct AST/ALT and bilirubin warning boundaries`, () => {
    assert.equal(assess(region, panel).candidate?.dose, '5 mg');
    for (const change of [{ alt: 80.01 }, { ast: 70.01 }, { bilirubin: 1.2 }]) {
      const held = assess(region, { ...panel, ...change });
      assert.equal(held.candidate, null);
      assert.ok(held.flags.some(flag => flag.severity === 'REVIEW' && flag.message.includes(names[index]) &&
        flag.message.includes('clinical trial exclusion')));
    }
    assert.equal(assess(region, { ...panel, alt: [80] }).candidate, null);
    assert.equal(assess(region, panel, {}, { hepaticCoagulopathy: 'Yes' }).candidate, null);
  });
  test(`${region} Eliquis initiation and switching require a complete hepatic lab panel with matching ULNs`, () => {
    assert.equal(assess(region).candidate, null);
    assert.equal(assess(region, panel, { treatmentStatus: 'Switching anticoagulant' }).candidate?.dose, '5 mg');
    assert.equal(assess(region, { ...panel, astUpperLimitNormal: '' }, { treatmentStatus: 'Switching anticoagulant' }).candidate, null);
    assert.equal(assess(region, {}, { treatmentStatus: 'Already on NOAC' }).candidate?.dose, '5 mg');
    assert.equal(assess(region, { bilirubin: 0.4 }, { treatmentStatus: 'Already on NOAC' }).candidate, null);
    assert.equal(assess(region, { bilirubin: 1.2, bilirubinUpperLimitNormal: 0.8 }, {
      treatmentStatus: 'Already on NOAC'
    }).candidate, null);
  });
}
test('FDA Eliquis does not inherit the EMA/Pfizer hepatic lab exclusion rule', () => {
  const result = assess('USA', { ...panel, alt: 80.01, bilirubin: 1.2 });
  assert.equal(result.candidate?.dose, '5 mg');
  assert.ok(!result.flags.some(flag => flag.message.includes('clinical trial exclusion')));
});

test('India clinical form lesion is propagated; conflicting auxiliary input cannot clear it', () => {
  for (const finding of ['Yes','Unknown',null,[],['No'],{}]) {
    const held=assess('INDIA',panel,{majorBleedingLesion:finding},{majorBleedingLesion:'No'});
    assert.equal(held.candidate,null);
  }
  assert.equal(assess('INDIA',panel,{majorBleedingLesion:'No'}).candidate?.dose,'5 mg');
  assert.equal(assess('INDIA',panel,{majorBleedingLesion:'No'},{majorBleedingLesion:'Yes'}).candidate,null);
  assert.equal(assess('EU',panel,{majorBleedingLesion:'Unknown'}).candidate?.dose,'5 mg');
});

test('India adapter propagates reported major-bleeding lesion into candidate hold', () => {
  for (const finding of ['Yes','Unknown',null]) assert.equal(assess('INDIA',panel,{}, {majorBleedingLesion:finding}).candidate,null);
  assert.equal(assess('INDIA',panel,{}, {majorBleedingLesion:'No'}).candidate?.dose,'5 mg');
});
