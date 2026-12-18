/**
 * NOACare clinical-rule adapter integration tests.
 * These tests verify adapter wiring and fail-safe handling.
 * They do NOT validate clinical correctness or prescribing recommendations.
 *
 * Run from E:\NOACare\frontend:
 * node --experimental-specifier-resolution=node .\src\components\test-noacClinicalRuleAdapter.mjs
 */

import assert from 'node:assert/strict';
import {
  evaluateNoacClinicalRules,
  getMedicationNames,
  resolveActiveBleeding
} from './noacClinicalRuleAdapter.js';

// Active bleeding status resolution regression tests.
// A confirmed Yes in either source is positive; a negative requires both No.
assert.deepEqual(
  resolveActiveBleeding(['Yes', 'Unknown']),
  { active: true, known: true },
  'A confirmed Yes must not be masked by an unknown second field'
);
assert.deepEqual(
  resolveActiveBleeding(['No', 'Unknown']),
  { active: false, known: false },
  'One No plus one Unknown must remain unresolved'
);
assert.deepEqual(
  resolveActiveBleeding(['No', 'No']),
  { active: false, known: true },
  'Both No values confirm a negative status'
);
assert.deepEqual(
  resolveActiveBleeding(['Unknown', 'Unknown']),
  { active: false, known: false },
  'Two unknown values must remain unresolved'
);
console.log('PASS: active bleeding status resolution (4 combinations)');

const baseInput = {
  patient: {
    age: 65,
    sex: 'male',
    weight: 70,
    creatinine: 1.0
  },
  clinicalInfo: {
    indication: 'NVAF',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No'
  },
  laboratoryVitals: {
    crcl: 75,
    serumCreatinine: 1.0,
    activeBleeding: 'No',
    liverDisease: 'No',
    cirrhosis: 'No',
    childPugh: { category: 'A' }
  },
  medications: [],
  region: 'India',
  apixabanProfile: 'DR_REDDYS_PI',
  additionalSafety: {
    severeHypersensitivity: 'No',
    hepaticCoagulopathy: 'No',
    triplePositiveAPS: 'No',
    breastfeeding: 'No'
  }
};

const drugs = ['apixaban', 'dabigatran', 'edoxaban', 'rivaroxaban'];

for (const drug of drugs) {
  const result = evaluateNoacClinicalRules({ ...baseInput, drug });
  assert.ok(result && typeof result === 'object', `${drug}: adapter should return an object`);
  assert.equal(typeof result.drug, 'string', `${drug}: result should identify the drug`);
  assert.equal(typeof result.status, 'string', `${drug}: result should contain a status`);
  assert.ok(Array.isArray(result.flags), `${drug}: flags should be an array`);
  assert.equal(typeof result.disclaimer, 'string', `${drug}: disclaimer should be present`);
}

console.log('PASS: all four drug pathways return normalized adapter results');

// Unknown safety statuses must remain visible for dabigatran. Use a female
// fixture so pregnancy and breastfeeding applicability is explicitly exercised.
const dabigatranUnknown = evaluateNoacClinicalRules({
  ...baseInput,
  drug: 'dabigatran',
  patient: {
    ...baseInput.patient,
    sex: 'female'
  },
  clinicalInfo: {
    ...baseInput.clinicalInfo,
    activeMajorBleeding: 'Unknown',
    mechanicalValve: 'Unknown',
    pregnancy: 'Unknown'
  },
  laboratoryVitals: {
    ...baseInput.laboratoryVitals,
    activeBleeding: 'Unknown'
  },
  additionalSafety: {
    ...baseInput.additionalSafety,
    triplePositiveAPS: 'Unknown',
    breastfeeding: 'Unknown'
  }
});

const dabigatranUnknownFlags = dabigatranUnknown.flags
  .filter((flag) => String(flag.code || '').startsWith('SAFETY_STATUS_UNKNOWN_'));
assert.equal(
  dabigatranUnknownFlags.length,
  5,
  'Dabigatran should flag unknown bleeding, valve, APS, pregnancy and breastfeeding statuses'
);
assert.equal(
  dabigatranUnknown.status,
  'MANUAL_REVIEW_REQUIRED',
  'Dabigatran should require manual review when essential safety statuses are unknown'
);
console.log('PASS: dabigatran unknown safety statuses trigger five review flags and manual review');

// Confirmed Yes/No values should not generate adapter-level unknown-status flags.
const dabigatranKnown = evaluateNoacClinicalRules({
  ...baseInput,
  drug: 'dabigatran'
});
const dabigatranKnownUnknownFlags = dabigatranKnown.flags
  .filter((flag) => String(flag.code || '').startsWith('SAFETY_STATUS_UNKNOWN_'));
assert.equal(
  dabigatranKnownUnknownFlags.length,
  0,
  'Dabigatran should not add unknown-status flags when all five safety statuses are known'
);
console.log('PASS: confirmed dabigatran safety statuses do not generate unknown-status flags');

// Unresolved RxNorm entries must not be treated as verified active ingredients.
const medicationNames = getMedicationNames([
  {
    name: 'Unresolved product label',
    source: 'RxNorm',
    rxnormId: '12345',
    ingredientResolutionStatus: 'unresolved',
    ingredients: []
  },
  {
    name: 'Verified product label',
    source: 'RxNorm',
    rxnormId: '67890',
    ingredientResolutionStatus: 'resolved',
    ingredients: [{ name: 'apixaban' }, { name: 'aspirin' }]
  },
  { name: 'warfarin', source: 'Manual' }
]);

assert.deepEqual(
  medicationNames,
  ['apixaban', 'aspirin', 'warfarin'],
  'Only verified RxNorm ingredients and manually entered medicine names should be returned'
);
console.log('PASS: RxNorm ingredient verification behavior');

// Unsupported drug key should not be interpreted as a valid rule result.
const unsupported = evaluateNoacClinicalRules({
  ...baseInput,
  drug: 'not-a-noac'
});
assert.equal(unsupported.drug, 'not-a-noac');
assert.equal(unsupported.status, 'MANUAL_REVIEW_REQUIRED');
assert.equal(unsupported.dose, null);
assert.equal(unsupported.doseGenerated, false);
assert.ok(
  unsupported.flags.some((flag) =>
    flag.code === 'NOAC_DRUG_NOT_SUPPORTED' && flag.severity === 'BLOCK'
  ),
  'Unsupported drug must return a structured blocking result'
);
console.log('PASS: unsupported drug key returns null');

console.log('\nNOACare clinical-rule adapter tests passed: 7 test groups.');
console.log('Reminder: passing software tests does not establish clinical validity.');
