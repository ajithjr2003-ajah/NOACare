import assert from 'node:assert/strict';
import { evaluateNoacClinicalRules } from './noacClinicalRuleAdapter.js';

const base = {
  drug: 'apixaban',
  patient: { age: 65, sex: 'male', weight: 75 },
  clinicalInfo: {
    indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No', pregnancy: 'No'
  },
  laboratoryVitals: {
    crcl: 80, serumCreatinine: 1, activeBleeding: 'No', childPugh: { category: 'A' }
  },
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: {
    severeHypersensitivity: 'No', hepaticCoagulopathy: 'No',
    triplePositiveAPS: 'No', breastfeeding: 'No'
  }
};

const usa = evaluateNoacClinicalRules({ ...base, region: 'USA' });
assert.equal(usa.raw.sourceProfile, 'FDA_US_PI');
assert.equal(usa.raw.dose, '5 mg');

const eu = evaluateNoacClinicalRules({ ...base, region: 'EU' });
assert.equal(eu.raw.sourceProfile, 'EMA_EU_PI');
assert.equal(eu.raw.dose, '5 mg');

const indiaMissingProfile = evaluateNoacClinicalRules({ ...base, region: 'India' });
assert.equal(indiaMissingProfile.raw.sourceProfile, undefined);
assert.equal(indiaMissingProfile.raw.dose, null);

console.log('PASS: adapter maps USA to FDA, EU to EMA, and requires explicit India product profile (6 assertions).');


// India must not silently accept supplied profiles whose product identity or
// Indian jurisdiction has not been independently verified in this release.
for (const unverifiedProfile of ['DR_REDDY_PI', 'APIGY_PI']) {
  const result = evaluateNoacClinicalRules({
    ...base,
    region: 'India',
    apixabanProfile: unverifiedProfile
  });
  assert.equal(result.raw.sourceProfile, undefined);
  assert.equal(result.dose, null);
  assert.equal(result.raw.dose, null);
}
const indiaAttributedProfile = evaluateNoacClinicalRules({
  ...base,
  region: 'India',
  apixabanProfile: 'PFIZER_INDIA_PI'
});
assert.equal(indiaAttributedProfile.raw.sourceProfile, 'PFIZER_INDIA_PI');
console.log('PASS: India adapter accepts only the explicitly India-attributed Pfizer profile; unverified supplied profiles remain manual review.');
