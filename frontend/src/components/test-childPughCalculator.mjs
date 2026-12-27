import assert from 'node:assert/strict';
import { calculateChildPugh } from './childPughCalculator.mjs';

const classA = calculateChildPugh({
  bilirubin: '1.0',
  albumin: '4.0',
  inr: '1.0',
  encephalopathy: 'No',
  ascites: 'No'
});
assert.equal(classA.complete, true);
assert.equal(classA.total, 5);
assert.equal(classA.category, 'A');

const classB = calculateChildPugh({
  bilirubin: '2.5',
  albumin: '3.0',
  inr: '2.0',
  encephalopathy: 'Grade 1–2',
  ascites: 'No'
});
assert.equal(classB.complete, true);
assert.equal(classB.total, 9);
assert.equal(classB.category, 'B');

const classC = calculateChildPugh({
  bilirubin: '4.0',
  albumin: '2.0',
  inr: '3.0',
  encephalopathy: 'Grade 3–4',
  ascites: 'Moderate–severe'
});
assert.equal(classC.complete, true);
assert.equal(classC.total, 15);
assert.equal(classC.category, 'C');

for (const invalid of ['', ' ', null, undefined, 'abc', '0', '-1', 'Infinity', 'NaN']) {
  const result = calculateChildPugh({
    bilirubin: invalid,
    albumin: '4.0',
    inr: '1.0',
    encephalopathy: 'No',
    ascites: 'No'
  });
  assert.equal(result.complete, false, `Invalid bilirubin ${String(invalid)} must be incomplete`);
  assert.equal(result.total, null);
}

for (const field of ['bilirubin', 'albumin', 'inr', 'encephalopathy', 'ascites']) {
  const input = {
    bilirubin: '1.0',
    albumin: '4.0',
    inr: '1.0',
    encephalopathy: 'No',
    ascites: 'No'
  };
  input[field] = '';
  const result = calculateChildPugh(input);
  assert.equal(result.complete, false, `Missing ${field} must be incomplete`);
}

const boundary = calculateChildPugh({
  bilirubin: '2',
  albumin: '3.5',
  inr: '1.7',
  encephalopathy: 'No',
  ascites: 'No'
});
assert.equal(boundary.complete, true);
assert.equal(boundary.total, 8);
assert.equal(boundary.category, 'B');

console.log('PASS: Class A, B and C scoring');
console.log('PASS: Invalid numeric inputs rejected');
console.log('PASS: Missing components remain incomplete');
console.log('PASS: Scoring boundaries');
console.log('Child-Pugh calculator regression tests passed.');

for (const invalid of [[1], { toString: () => '1' }, true, 1n, Symbol('1')]) {
  for (const field of ['bilirubin', 'albumin', 'inr']) {
    const result = calculateChildPugh({ bilirubin: 1, albumin: 4, inr: 1, encephalopathy: 'No', ascites: 'No', [field]: invalid });
    assert.equal(result.complete, false);
    assert.equal(result.total, null);
  }
}
for (const invalid of [null, [], true, 'invalid']) assert.equal(calculateChildPugh(invalid).complete, false);
console.log('PASS: malformed Child-Pugh containers and lab types held');

// Snapshot integrity does not infer liver disease from an isolated INR.
const {hepaticAssessmentIssue}=await import('./childPughCalculator.mjs');
assert.equal(hepaticAssessmentIssue({liverDisease:'No',cirrhosis:'No',inr:2.5}),null);
assert.equal(hepaticAssessmentIssue({childPughCategory:'A',liverDisease:'No',cirrhosis:'No'}),null);
assert.equal(hepaticAssessmentIssue({childPugh:{category:'A'},liverDisease:'No',cirrhosis:'No'}),null);
assert.equal(hepaticAssessmentIssue({liverDisease:'No',cirrhosis:'No',ascites:'Mild'})?.code,'HEPATIC_HISTORY_CONFLICT');
