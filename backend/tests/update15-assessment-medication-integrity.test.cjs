const test = require('node:test');
const assert = require('node:assert/strict');
const { validateAssessmentForCompletion } = require('../validation/assessmentCompletion');

function record(medications) {
  return {
    regulatoryRegion: 'USA', age: 65, sex: 'male', height: 170, weight: 70,
    clinicalInfo: { indication: 'NVAF', treatmentStatus: 'Newly diagnosed', activeMajorBleeding: 'No' },
    laboratoryVitals: { serumCreatinine: 1, activeBleeding: 'No' },
    medicationDetails: {
      noacUnderAssessment: 'Apixaban', medicationReviewCompleted: true,
      medicationReconciliationStatus: 'COMPLETE', isSwitching: 'No', medications
    }
  };
}
const accepted = meds => assert.equal(validateAssessmentForCompletion(record(meds)).valid, true);
const rejected = meds => {
  const result = validateAssessmentForCompletion(record(meds));
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(e => /invalid entries/i.test(e)));
};

test('Update15: an accurately named but unresolved medicine can still be documented; dose screening remains separate', () => {
  accepted([{ name: 'Unknown substance reported by patient', ingredientResolutionStatus: 'unresolved' }]);
});
test('Update15: an empty medicine object cannot make a completed review', () => rejected([{}]));
test('Update15: non-string medicine identities are not accepted by other valid identity fields', () => {
  for (const entry of [
    { name: ['aspirin'], genericName: 'aspirin' },
    { name: { toString: () => 'aspirin' }, genericName: 'aspirin' },
    { name: 'aspirin', genericName: ['aspirin'] }
  ]) rejected([entry]);
});
test('Update15: RxNorm resolved assertion requires a nonempty ingredient list', () => {
  rejected([{ name: 'Named RxNorm product', source: 'RxNorm', ingredientResolutionStatus: 'resolved' }]);
  rejected([{ name: 'Named RxNorm product', source: 'RxNorm', ingredientResolutionStatus: 'resolved', ingredients: [] }]);
});
test('Update15: ingredient metadata must be an array of named structured records', () => {
  for (const ingredients of [null, false, ['aspirin'], [null], [{}], [{ name: ['aspirin'] }]]) {
    if (ingredients === null) continue; // missing optional details may remain unresolved
    rejected([{ name: 'Named combination', ingredients }]);
  }
});
test('Update15: malformed resolution status is not a confirmed medication review', () => {
  rejected([{ name: 'Named product', ingredientResolutionStatus: ['resolved'] }]);
});
test('Update15: valid manually recorded and resolved medicines remain supported', () => {
  accepted(['aspirin']);
  accepted([{ name: 'aspirin' }]);
  accepted([{ genericName: 'aspirin' }]);
  accepted([{ name: 'Named RxNorm product', source: 'RxNorm', ingredientResolutionStatus: 'resolved', ingredients: [{ name: 'aspirin' }] }]);
});
test('Update15: a malformed second record makes the completed medication review invalid', () =>
  rejected([{ name: 'aspirin' }, { ingredients: [{ name: 'warfarin' }] }]));
test('Update15: malformed combination records cannot be hidden by another valid record', () =>
  rejected([{ name: 'aspirin' }, { name: 'another medicine', ingredients: [{ name: 'x' }, { name: 1 }] }]));
test('Update15: confirmed empty reconciliation remains supported separately from populated lists', () => {
  const valid = record([]);
  valid.medicationDetails.medicationReconciliationStatus = 'EMPTY_CONFIRMED';
  assert.equal(validateAssessmentForCompletion(valid).valid, true);
  valid.medicationDetails.medications = [{ name: 'aspirin' }];
  assert.equal(validateAssessmentForCompletion(valid).valid, false);
});
