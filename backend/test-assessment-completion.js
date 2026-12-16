const assert = require('node:assert/strict');
const { validateAssessmentForCompletion } = require('./validation/assessmentCompletion');

function validAssessment() {
  return {
    patientId: 'P-TEST-001',
    age: 45,
    sex: 'female',
    height: 160,
    weight: 62,
    // Step 1 creatinine is intentionally not required; Step 3 is authoritative.
    clinicalInfo: {
      indication: 'NVAF',
      treatmentStatus: 'Newly diagnosed',
      activeMajorBleeding: 'No'
    },
    laboratoryVitals: {
      serumCreatinine: '0.9',
      activeBleeding: 'Unknown'
    },
    medicationDetails: {
      noacUnderAssessment: 'Apixaban',
      medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      medicationReviewCompleted: true,
      isSwitching: 'No',
      currentAnticoagulant: 'None'
    }
  };
}

function hasError(result, fragment) {
  return result.errors.some((error) => error.includes(fragment));
}

let data = validAssessment();
let result = validateAssessmentForCompletion(data);
assert.equal(result.valid, true, `Expected valid assessment; got: ${result.errors.join('; ')}`);

// Latest Step 3 creatinine is required even if a legacy Step 1 value exists.
data = validAssessment();
data.creatinine = '1.0';
data.laboratoryVitals.serumCreatinine = '';
result = validateAssessmentForCompletion(data);
assert.equal(result.valid, false);
assert.equal(hasError(result, 'Latest laboratory serum creatinine'), true);

// A mismatch between explicit bleeding answers must block completion.
data = validAssessment();
data.laboratoryVitals.activeBleeding = 'Yes';
result = validateAssessmentForCompletion(data);
assert.equal(result.valid, false);
assert.equal(hasError(result, 'Active bleeding status conflicts'), true);

// One explicit answer is sufficient when the other source remains Unknown.
data = validAssessment();
data.laboratoryVitals.activeBleeding = 'Unknown';
result = validateAssessmentForCompletion(data);
assert.equal(result.valid, true, `Expected one explicit bleeding answer to pass; got: ${result.errors.join('; ')}`);

// Sex must be explicit.
data = validAssessment();
data.sex = '';
result = validateAssessmentForCompletion(data);
assert.equal(result.valid, false);
assert.equal(hasError(result, 'Patient sex must be recorded'), true);

// Age must be an integer adult age.
data = validAssessment();
data.age = 45.5;
result = validateAssessmentForCompletion(data);
assert.equal(result.valid, false);
assert.equal(hasError(result, 'Patient age must be a valid adult age'), true);

console.log('PASS: 6 assessment completion integrity tests.');
