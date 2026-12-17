const test = require('node:test');
const assert = require('node:assert/strict');
const { validateAssessmentForCompletion: validate } = require('../validation/assessmentCompletion');

const valid = () => ({
  age: 65, sex: 'female', height: 170, weight: 72,
  regulatoryRegion: 'USA',
  clinicalInfo: { indication: 'NVAF', treatmentStatus: 'Newly diagnosed', activeMajorBleeding: 'No' },
  laboratoryVitals: { serumCreatinine: '1.1', activeBleeding: 'No' },
  medicationDetails: {
    noacUnderAssessment: 'Apixaban', isSwitching: 'No',
    medicationReconciliationStatus: 'EMPTY_CONFIRMED', medications: [], medicationReviewCompleted: true
  }
});
const rejected = (draft, message) => {
  const result = validate(draft);
  assert.equal(result.valid, false, JSON.stringify(result));
  assert.ok(result.errors.some(e => e.includes(message)), JSON.stringify(result.errors));
};

test('Update16: complete synthetic adult NVAF assessment with an explicit FDA region still passes', () => {
  assert.deepEqual(validate(valid()), { valid: true, errors: [] });
});
test('Update16: all three exact prescribing jurisdictions remain accepted', () => {
  for (const region of ['USA', 'EU', 'India']) {
    const draft = valid(); draft.regulatoryRegion = region;
    assert.deepEqual(validate(draft), { valid: true, errors: [] }, region);
  }
});
test('Update16: missing top-level region cannot complete even a general NVAF record', () => {
  for (const region of [undefined, null, '', '  ']) {
    const draft = valid(); draft.regulatoryRegion = region;
    rejected(draft, 'prescribing reference region');
  }
});
test('Update16: unsupported or malformed stored region cannot complete', () => {
  for (const region of ['Australia', ['USA'], { toString: () => 'USA' }, false]) {
    const draft = valid(); draft.regulatoryRegion = region;
    rejected(draft, 'prescribing reference region');
  }
});
test('Update16: optional Step 2/3/4 region metadata must agree with the authoritative region', () => {
  for (const section of ['clinicalInfo', 'laboratoryVitals', 'medicationDetails']) {
    for (const region of ['EU', ['USA'], 'Australia']) {
      const draft = valid(); draft[section].regulatoryRegion = region;
      rejected(draft, 'prescribing reference region');
    }
  }
});
test('Update16: matching jurisdiction metadata may be saved at every stage', () => {
  const draft = valid();
  for (const section of ['clinicalInfo', 'laboratoryVitals', 'medicationDetails']) {
    draft[section].regulatoryRegion = 'USA';
  }
  assert.equal(validate(draft).valid, true);
});
test('Update16: a recorded Step 2 switching intent cannot be silently saved as no switch', () => {
  const draft = valid(); draft.clinicalInfo.treatmentStatus = 'Switching anticoagulant';
  rejected(draft, 'Reconcile switching intent');
});
test('Update16: a Step 4 switch cannot contradict a newly diagnosed status', () => {
  const draft = valid(); draft.medicationDetails.isSwitching = 'Yes';
  rejected(draft, 'Reconcile switching intent');
});
test('Update16: a Step 4 switch cannot contradict Already on NOAC', () => {
  const draft = valid(); draft.clinicalInfo.treatmentStatus = 'Already on NOAC';
  draft.medicationDetails.isSwitching = 'Yes';
  rejected(draft, 'Reconcile switching intent');
});
test('Update16: an aligned, documented switch completes as a clinical record, not an order', () => {
  const draft = valid(); draft.clinicalInfo.treatmentStatus = 'Switching anticoagulant';
  Object.assign(draft.medicationDetails, {
    isSwitching: 'Yes', currentAnticoagulant: 'Warfarin', currentDose: 'Recorded source dose',
    newAnticoagulant: 'Apixaban', switchReason: 'Clinician entered decision'
  });
  assert.deepEqual(validate(draft), { valid: true, errors: [] });
});
test('Update16: matching status does not bypass required source dose, target or reason', () => {
  const draft = valid(); draft.clinicalInfo.treatmentStatus = 'Switching anticoagulant';
  Object.assign(draft.medicationDetails, { isSwitching:'Yes', currentAnticoagulant:'Warfarin',
    newAnticoagulant:'Apixaban', switchReason:'Documented clinical reason' });
  assert.equal(validate(draft).valid,false);
  draft.medicationDetails.currentDose = 'Recorded source dose';
  assert.equal(validate(draft).valid,true);
});
test('Update16: region and switching mismatches yield separate workflow errors', () => {
  const draft = valid(); draft.regulatoryRegion = null;
  draft.clinicalInfo.treatmentStatus = 'Switching anticoagulant';
  const result = validate(draft);
  assert.equal(result.valid,false);
  assert.ok(result.errors.some(e => e.includes('prescribing reference region')));
  assert.ok(result.errors.some(e => e.includes('Reconcile switching intent')));
});
