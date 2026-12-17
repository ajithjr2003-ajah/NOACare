import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from '../components/noacDoseCandidateEngine.js';

const base = (overrides = {}) => ({
  drug: 'rivaroxaban',
  region: 'USA',
  patient: { age: 65, sex: 'male', weight: 75 },
  clinicalInfo: {
    indication: 'NVAF',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No',
    treatmentPhase: ''
  },
  laboratoryVitals: {
    crcl: 72,
    activeBleeding: 'No',
    liverDisease: 'No',
    cirrhosis: 'No',
    childPughCategory: ''
  },
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: {
    triplePositiveAPS: 'No',
    hepaticCoagulopathy: 'No',
    severeHypersensitivity: 'No',
    breastfeeding: 'No'
  },
  ...overrides
});

const run = (overrides) => evaluateNoacDoseCandidate(base(overrides));

let result = run({});
assert.equal(result.candidate?.dose, '20 mg');
assert.match(result.candidate?.frequency || '', /Once daily/);
assert.equal(result.candidate?.region, 'USA');

result = run({ laboratoryVitals: { crcl: 50, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' } });
assert.equal(result.candidate?.dose, '15 mg');
assert.equal(result.candidate?.frequency, 'Once daily with the evening meal');
assert.ok(result.flags.some(
  (flag) => flag.code === 'US_NVAF_RENAL_DOSE_CRITERION' && flag.severity === 'INFO'
));

result = run({
  region: 'INDIA',
  laboratoryVitals: { crcl: 20, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' }
});
assert.equal(result.candidate, null);
assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');

result = run({
  region: 'EU',
  laboratoryVitals: { crcl: 45, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' }
});
assert.equal(result.candidate?.dose, '15 mg');
assert.equal(result.candidate?.frequency, 'Once daily');

result = run({
  clinicalInfo: {
    indication: 'DVT',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No',
    treatmentPhase: 'INITIAL',
    rivaroxabanTreatmentDay: 21
  }
});
assert.equal(result.candidate?.dose, '15 mg');
assert.match(result.candidate?.frequency || '', /21 days/);

result = run({
  clinicalInfo: {
    indication: 'PE',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No'
  }
});
assert.equal(result.candidate, null);

result = run({
  region: 'EU',
  clinicalInfo: {
    indication: 'DVT_PE',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No',
    treatmentPhase: 'CONTINUATION',
    rivaroxabanTreatmentDay: 22,
    hestiaInstability: 'No',
    hestiaThrombolysis: 'No'
  }
});
assert.equal(result.candidate?.dose, '20 mg');

result = run({
  region: 'USA',
  clinicalInfo: {
    indication: 'DVT_PE',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No',
    treatmentPhase: 'EXTENDED',
    completedTreatmentMonths: 6,
    hestiaInstability: 'No',
    hestiaThrombolysis: 'No'
  }
});
assert.equal(result.candidate?.dose, '10 mg');

result = run({
  clinicalInfo: {
    indication: 'LVT',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No'
  }
});
assert.equal(result.candidate, null);

result = run({
  additionalSafety: {
    triplePositiveAPS: 'Yes',
    hepaticCoagulopathy: 'No',
    severeHypersensitivity: 'No',
    breastfeeding: 'No'
  }
});
assert.equal(result.candidate, null);

console.log('PASS Phase 9G rivaroxaban candidate tests: 10 scenarios');

for (const region of ['EU', 'INDIA', 'USA']) {
  const clinicalInfo = {
    ...base().clinicalInfo, indication: 'DVT', treatmentPhase: 'EXTENDED',
    completedTreatmentMonths: 6, extendedVteRecurrenceRisk: 'HIGH'
  };
  const additionalSafety = {
    ...base().additionalSafety, rivaroxabanExtendedHighRiskSelected: true,
    indiaProduct: { profile: 'RIVAXA', currentLabelAndAuthorizationConfirmed: true }
  };
  const laboratoryVitals = { ...base().laboratoryVitals, crcl: 50 };
  const common = { region, clinicalInfo, additionalSafety, laboratoryVitals };
  const tested = run(common);
  assert.equal(tested.candidate?.dose, region === 'USA' ? '10 mg' : '20 mg', JSON.stringify(tested));
  if (region === 'USA') continue;
  assert.equal(tested.candidate.frequency, 'Once daily');
  assert.match(tested.candidate.instructions.join(' '), /with food/i);
  assert.equal(tested.candidate.ruleId, `RIVAROXABAN_${region}_VTE_EXTENDED_HIGH_RISK`);
  assert.equal(run({ ...common, laboratoryVitals: { ...laboratoryVitals, crcl: 49.99 } }).candidate, null);
  assert.equal(run({ ...common, clinicalInfo: { ...clinicalInfo, completedTreatmentMonths: 5.99 } }).candidate, null);
  assert.equal(run({ ...common, additionalSafety: { ...additionalSafety, rivaroxabanExtendedHighRiskSelected: false } }).candidate, null);
  assert.equal(run({ ...common, medications: [{ name: 'ketoconazole' }], medicationReconciliationStatus: 'COMPLETE' }).candidate, null);
  assert.equal(run({ ...common, clinicalInfo: { ...clinicalInfo, extendedVteRecurrenceRisk: 'NOT_HIGH' } }).candidate?.dose, '10 mg');
}
console.log('PASS: EU Xarelto and India Rivaxa high-risk extended dosing, documented selection, six-month and CrCl boundaries, DDI hold, and USA isolation.');
