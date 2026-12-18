import fs from 'node:fs';
import assert from 'node:assert/strict';

const medicationPath = 'src/components/MedicationDetails.jsx';
const reviewPath = 'src/components/AssessmentReviewResult.jsx';
const medication = fs.readFileSync(medicationPath, 'utf8');
const review = fs.readFileSync(reviewPath, 'utf8');

const checks = [
  ['Candidate NOAC state is independent', /const \[noacUnderAssessment, setNoacUnderAssessment\]/.test(medication)],
  ['Candidate NOAC selector is present', /id="md-noac-under-assessment"/.test(medication)],
  ['Candidate NOAC is the explicit screening target', /const anticoagulantForReview = noacUnderAssessment;/.test(medication)],
  ['Candidate NOAC is saved in draft data', /onDraftChange\?\.\(\{\s*noacUnderAssessment,/.test(medication)],
  ['Candidate NOAC is saved on Continue', /const medicationData = \{\s*noacUnderAssessment,/.test(medication)],
  ['Continue requires a supported NOAC candidate', /Select the NOAC to be assessed before continuing/.test(medication)],
  ['Switching candidate must match intended new anticoagulant', /noacUnderAssessment !== newAnticoagulant/.test(medication)],
  ['Review report displays candidate NOAC', /Candidate NOAC under assessment/.test(review)],
  ['Interaction report identifies candidate NOAC', /Candidate NOAC:/.test(review)],
  ['Report warns when candidate NOAC is missing', /Candidate NOAC not selected/.test(review)]
];

for (const [label, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`);
}
assert.ok(checks.every(([, passed]) => passed), 'One or more NOACare patch checks failed.');
console.log(`\\n${checks.length}/${checks.length} static patch checks passed.`);
