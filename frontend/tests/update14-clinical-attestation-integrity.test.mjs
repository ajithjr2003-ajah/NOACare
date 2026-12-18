import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacClinicalRules } from '../src/components/noacClinicalRuleAdapter.js';
import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';
import { analyzeNoacInteractions } from '../src/components/medicationInteractionChecker.js';
import { getDisplayableDoseCandidate } from '../src/components/doseCandidateDisplayGuard.js';

// All cases are synthetic software contracts, not clinical treatment advice.
const initial = () => ({
  region: 'USA', drug: 'Dabigatran',
  patient: { age: 68, sex: 'male', weight: 78 },
  clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No' },
  laboratoryVitals: { crcl: 72, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No', childPughCategory: '' },
  medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No' }
});
const run = overrides => evaluateNoacDoseCandidate({ ...initial(), ...overrides });
const ddi = (overrides = {}) => analyzeNoacInteractions({
  anticoagulant: 'Dabigatran', regulatoryRegion: 'USA', indication: 'NVAF', crcl: 72,
  medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED', ...overrides
});
const unsafe = result => { assert.equal(result.candidate, null, JSON.stringify(result.candidate)); assert.equal(result.actionable, false); };

test('Update14: unchanged valid US Pradaxa candidate remains visible only for clinician review', () => {
  const result = run({});
  assert.equal(result.candidate?.dose, '150 mg');
  assert.equal(result.candidate?.frequency, 'Twice daily');
  assert.equal(result.requiresClinicianApproval, true);
  assert.equal(result.actionable, false);
});
test('Update14: array male sex cannot bypass reproductive applicability', () => {
  const result = run({ patient: { ...initial().patient, sex: ['male'] } });
  unsafe(result);
  assert.ok(result.ruleReview.flags.some(f => f.code === 'SAFETY_STATUS_UNKNOWN_REPRODUCTIVE_APPLICABILITY'));
});
test('Update14: custom-stringified male object cannot bypass reproductive applicability', () => {
  const result = run({ patient: { ...initial().patient, sex: { toString: () => 'male' } } });
  unsafe(result);
  assert.ok(result.ruleReview.flags.some(f => f.code === 'SAFETY_STATUS_UNKNOWN_REPRODUCTIVE_APPLICABILITY'));
});
test('Update14: malformed sex held independently for 12 drug–region combinations', () => {
  for (const region of ['USA', 'EU', 'INDIA']) {
    for (const drug of ['Apixaban', 'Rivaroxaban', 'Dabigatran', 'Edoxaban']) {
      const result = run({ region, drug, patient: { ...initial().patient, sex: ['male'] } });
      unsafe(result);
      assert.ok(result.ruleReview.flags.some(f => f.code === 'SAFETY_STATUS_UNKNOWN_REPRODUCTIVE_APPLICABILITY'), `${region} ${drug}`);
    }
  }
});
test('Update14: real string gender fallback is retained for missing/empty sex', () => {
  for (const sex of ['', undefined]) {
    const result = run({ patient: { ...initial().patient, sex, gender: 'male' } });
    assert.equal(result.candidate?.dose, '150 mg');
  }
});
test('Update14: female with missing pregnancy or breastfeeding data remains held', () => {
  const result = run({ patient: { ...initial().patient, sex: 'female' } });
  unsafe(result);
  assert.ok(result.ruleReview.flags.some(f => f.code === 'SAFETY_STATUS_UNKNOWN_PREGNANCY'));
  assert.ok(result.ruleReview.flags.some(f => f.code === 'SAFETY_STATUS_UNKNOWN_BREASTFEEDING'));
});
test('Update14: malformed sex remains held even if pregnancy and breastfeeding are explicitly No', () => {
  const result = run({ patient: { ...initial().patient, sex: ['male'] },
    clinicalInfo: { ...initial().clinicalInfo, pregnancy: 'No' },
    additionalSafety: { ...initial().additionalSafety, breastfeeding: 'No' } });
  unsafe(result);
  assert.ok(result.ruleReview.flags.some(f => f.code === 'SAFETY_STATUS_UNKNOWN_REPRODUCTIVE_APPLICABILITY'));
});
test('Update14: independent DDI screen cannot coerce array EMPTY_CONFIRMED to completion', () => {
  const result = ddi({ medicationReconciliationStatus: ['EMPTY_CONFIRMED'] });
  assert.equal(result.screeningStatus, 'INCOMPLETE');
  assert.ok(result.coverageIssues.includes('MEDICATION_RECONCILIATION_NOT_CONFIRMED'));
});
test('Update14: independent DDI screen rejects object coercing to EMPTY_CONFIRMED', () => {
  const result = ddi({ medicationReconciliationStatus: { toString: () => 'EMPTY_CONFIRMED' } });
  assert.equal(result.screeningCompleted, false);
});
test('Update14: independent DDI screen rejects array COMPLETE on recorded medicines', () => {
  const result = ddi({ medications: [{ name: 'digoxin', route: 'Oral', routeConfirmed: true }],
    medicationReconciliationStatus: ['COMPLETE'] });
  assert.equal(result.screeningCompleted, false);
  assert.ok(result.coverageIssues.includes('MEDICATION_RECONCILIATION_NOT_CONFIRMED'));
});
test('Update14: actual text reconciliation values still complete the scoped DDI screen', () => {
  assert.equal(ddi().screeningStatus, 'COMPLETED');
  assert.equal(ddi({ medications: [{ name: 'digoxin', route: 'Oral', routeConfirmed: true }],
    medicationReconciliationStatus: 'COMPLETE' }).screeningStatus, 'COMPLETED');
});
test('Update14: malformed EMPTY_CONFIRMED cannot release a patient-specific dose', () => {
  for (const malformed of [['EMPTY_CONFIRMED'], { toString: () => 'EMPTY_CONFIRMED' }, true]) {
    const result = run({ medicationReconciliationStatus: malformed });
    unsafe(result);
    assert.equal(result.ruleReview.ddiScreeningStatus, 'INCOMPLETE');
  }
});
test('Update14: malformed no-medicines confirmation is never treated as verified in the shared adapter', () => {
  const result = evaluateNoacClinicalRules({ ...initial(), medicationReconciliationStatus: ['EMPTY_CONFIRMED'] });
  assert.ok(result.flags.some(f => f.code === 'MEDICATION_RECONCILIATION_INCOMPLETE'));
});
test('Update14: clinical status cannot be selected by array drug identity', () => {
  unsafe(run({ drug: ['Dabigatran'] }));
});
test('Update14: arrays and custom objects cannot select prescribing region or indication', () => {
  for (const region of [['USA'], { toString: () => 'USA' }]) unsafe(run({ region }));
  for (const indication of [['NVAF'], { toString: () => 'NVAF' }]) {
    unsafe(run({ clinicalInfo: { ...initial().clinicalInfo, indication } }));
  }
});
test('Update14: malformed bleeding answers cannot satisfy negative confirmation', () => {
  for (const invalid of [['No'], { toString: () => 'No' }]) {
    unsafe(run({ clinicalInfo: { ...initial().clinicalInfo, activeMajorBleeding: invalid } }));
    unsafe(run({ laboratoryVitals: { ...initial().laboratoryVitals, activeBleeding: invalid } }));
  }
});
test('Update14: malformed Boolean safety state cannot satisfy explicit No', () => {
  for (const invalid of [['No'], { toString: () => 'No' }]) {
    unsafe(run({ clinicalInfo: { ...initial().clinicalInfo, mechanicalValve: invalid } }));
  }
});
test('Update14: non-scalar VTE parenteral lead-in cannot become six complete days', () => {
  const clinicalInfo = { ...initial().clinicalInfo, indication: 'DVT', initialParenteralDays: [6] };
  unsafe(run({ drug: 'Edoxaban', clinicalInfo }));
});
test('Update14: non-string INFO severity cannot unlock the presentation dose panel', () => {
  const valid = { status: 'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',
    ddiScreeningStatus: 'COMPLETED', requiresClinicianApproval: true,
    automatedPrescribing: false, actionable: false, flags: [],
    candidate: { dose: 'synthetic dose', frequency: 'synthetic frequency', notAnOrder: true, requiresClinicianApproval: true } };
  assert.ok(getDisplayableDoseCandidate(valid));
  assert.ok(getDisplayableDoseCandidate({ ...valid, flags: [{ severity: 'info', clinicalSeverity: 'INFORMATIONAL' }] }));
  for (const severity of [['INFO'], { toString: () => 'INFO' }, true, 1]) {
    assert.equal(getDisplayableDoseCandidate({ ...valid, flags: [{ severity }] }), null);
    assert.equal(getDisplayableDoseCandidate({ ...valid, flags: [{ severity: 'INFO', clinicalSeverity: severity }] }), null);
  }
});
