import assert from 'node:assert/strict';

import {
  evaluateDabigatranRules,
  getDabigatranInteractions,
  getDabigatranSwitchingAdvice,
  DABIGATRAN_RULE_VERSION
} from './dabigatranRules.js';

const base = {
  region: 'USA',
  indication: 'NVAF',
  age: 65,
  crcl: 60,
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  activeBleeding: false,
  severeHypersensitivity: false
};

let passed = 0;
const totalTests = 31;

function test(description, callback) {
  callback();
  passed++;
  console.log(`TEST ${passed} PASSED: ${description}`);
}

function hasFlag(result, code) {
  return result.flags.some(flag => flag.code === code);
}

console.log('\n===== NOACare DABIGATRAN TESTS =====\n');

// 1. Rule version
test('Dabigatran rule version is available', () => {
assert.equal(DABIGATRAN_RULE_VERSION, '1.1.0-review');
});

// 2. Standard US NVAF renal range
test('US NVAF with CrCl above 30', () => {
  const result = evaluateDabigatranRules(base);

  assert.equal(result.status, 'REFERENCE_CHECK_COMPLETED');
  assert.equal(result.doseGenerated, false);
  assert.ok(hasFlag(result, 'US_NVAF_STANDARD_RENAL_RANGE'));
});

// 3. US NVAF CrCl 15-30
test('US NVAF CrCl 15-30 requires dose review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    crcl: 25
  });

  assert.ok(hasFlag(result, 'US_NVAF_RENAL_DOSE_REVIEW'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(result.doseGenerated, false);
});

// 4. US NVAF CrCl below 15
test('US NVAF CrCl below 15 is blocked', () => {
  const result = evaluateDabigatranRules({
    ...base,
    crcl: 14
  });

  assert.ok(hasFlag(result, 'US_NVAF_CRCL_BELOW_15'));
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
});

// 5. US VTE CrCl above 30
test('US VTE CrCl above 30', () => {
  const result = evaluateDabigatranRules({
    ...base,
    indication: 'DVT',
    crcl: 45
  });

  assert.ok(hasFlag(result, 'US_VTE_RENAL_RANGE'));
  assert.equal(result.doseGenerated, false);
});

// 6. US VTE CrCl 30 or below
test('US VTE CrCl 30 is blocked', () => {
  const result = evaluateDabigatranRules({
    ...base,
    indication: 'PE',
    crcl: 30
  });

  assert.ok(hasFlag(result, 'US_VTE_CRCL_LIMIT'));
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
});

// 7. EU CrCl below 30
test('EU CrCl below 30 is blocked', () => {
  const result = evaluateDabigatranRules({
    ...base,
    region: 'EU',
    crcl: 29
  });

  assert.ok(hasFlag(result, 'EU_CRCL_BELOW_30'));
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
});

// 8. EU CrCl exactly 30
test('EU CrCl exactly 30 does not trigger below-30 flag', () => {
  const result = evaluateDabigatranRules({
    ...base,
    region: 'EU',
    crcl: 30
  });

  assert.equal(hasFlag(result, 'EU_CRCL_BELOW_30'), false);
});

// 9. India regional verification
test('India requires product-label verification', () => {
  const result = evaluateDabigatranRules({
    ...base,
    region: 'India'
  });

  assert.ok(hasFlag(result, 'INDIA_PRADAXA_SOURCE_VERIFICATION_PENDING'));
  assert.ok(hasFlag(result, 'SOURCE_VERIFICATION_REQUIRED'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
});

// 10. LVT specialist review
test('LVT requires specialist review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    indication: 'LVT'
  });

  assert.ok(hasFlag(result, 'LVT_SPECIALIST_REVIEW'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
});

// 11. Paediatric age
test('Age below 18 is blocked', () => {
  const result = evaluateDabigatranRules({
    ...base,
    age: 17
  });

  assert.ok(hasFlag(result, 'ADULT_AGE_REQUIRED'));
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
});

// 12. Missing age
test('Missing age is blocked', () => {
  const result = evaluateDabigatranRules({
    ...base,
    age: undefined
  });

  assert.ok(hasFlag(result, 'ADULT_AGE_REQUIRED'));
});

// 13. Missing region
test('Missing region is blocked', () => {
  const result = evaluateDabigatranRules({
    ...base,
    region: ''
  });

  assert.ok(hasFlag(result, 'REGION_REQUIRED'));
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
});

// 14. Missing indication
test('Missing indication requires review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    indication: ''
  });

  assert.ok(hasFlag(result, 'INDICATION_REQUIRED'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
});

// 15. Missing CrCl
test('Missing CrCl requires review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    crcl: null
  });

  assert.ok(hasFlag(result, 'CRCL_REQUIRED'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
});

// 16. Missing medication reconciliation
test('Missing medication list requires review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    medications: undefined
  });

  assert.ok(hasFlag(result, 'MEDICATION_LIST_REQUIRED'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
});

// 17. P-gp inducer
test('Rifampicin triggers P-gp inducer alert', () => {
  const result = evaluateDabigatranRules({
    ...base,
    medications: ['Rifampicin']
  });

  assert.ok(hasFlag(result, 'PGP_INDUCER'));
  assert.equal(result.status, 'HIGH_PRIORITY_CLINICIAN_REVIEW');
});

// 18. P-gp inhibitor
test('Amiodarone triggers P-gp inhibitor alert', () => {
  const result = evaluateDabigatranRules({
    ...base,
    medications: ['Amiodarone']
  });

  assert.ok(hasFlag(result, 'PGP_INHIBITOR'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
});

// 19. Specific US NVAF P-gp pathway
test('Dronedarone with CrCl 30-50 triggers specific review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    crcl: 40,
    medications: ['Dronedarone']
  });

  assert.ok(hasFlag(result, 'US_NVAF_SPECIFIC_PGP_PATHWAY'));
  assert.equal(result.status, 'HIGH_PRIORITY_CLINICIAN_REVIEW');
});

// 20. Additive bleeding risk
test('Aspirin triggers additive bleeding-risk alert', () => {
  const result = evaluateDabigatranRules({
    ...base,
    medications: ['Aspirin']
  });

  assert.ok(hasFlag(result, 'ADDITIVE_BLEEDING_RISK'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
});

// 21. Other anticoagulant
test('Warfarin triggers anticoagulant overlap alert', () => {
  const result = evaluateDabigatranRules({
    ...base,
    medications: ['Warfarin']
  });

  assert.ok(hasFlag(result, 'ANTICOAGULANT_OVERLAP'));
  assert.equal(result.status, 'HIGH_PRIORITY_CLINICIAN_REVIEW');
});

// 22. Active bleeding
test('Active pathological bleeding is blocked', () => {
  const result = evaluateDabigatranRules({
    ...base,
    activeBleeding: true
  });

  assert.ok(hasFlag(result, 'ACTIVE_PATHOLOGICAL_BLEEDING'));
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
});

// 23. Mechanical heart valve
test('Mechanical heart valve is blocked', () => {
  const result = evaluateDabigatranRules({
    ...base,
    mechanicalHeartValve: true
  });

  assert.ok(hasFlag(result, 'MECHANICAL_HEART_VALVE'));
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
});

// 24. Triple-positive APS
test('Triple-positive APS triggers specialist review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    triplePositiveAPS: true
  });

  assert.ok(hasFlag(result, 'TRIPLE_POSITIVE_APS'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
});

// 25. Pregnancy
test('Pregnancy requires specialist review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    pregnant: true
  });

  assert.ok(hasFlag(result, 'PREGNANCY_OR_BREASTFEEDING'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
});

// 26. Breastfeeding
test('Breastfeeding requires specialist review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    breastfeeding: true
  });

  assert.ok(hasFlag(result, 'PREGNANCY_OR_BREASTFEEDING'));
});

// 27. Interaction helper
test('Interaction helper detects multiple interaction categories', () => {
  const result = getDabigatranInteractions([
    'Amiodarone',
    'Rifampicin',
    'Aspirin',
    'Warfarin'
  ]);

  assert.equal(result.valid, true);
  assert.ok(result.pgpInhibitors.includes('Amiodarone'));
  assert.ok(result.pgpInducers.includes('Rifampicin'));
  assert.ok(result.bleedingRiskMedicines.includes('Aspirin'));
  assert.ok(result.otherAnticoagulants.includes('Warfarin'));
});

// 28. Invalid interaction input
test('Interaction helper rejects non-array input', () => {
  const result = getDabigatranInteractions('Amiodarone');

  assert.equal(result.valid, false);
});

// 29. Switching advice
test('Dabigatran switching remains manual', () => {
  const result = getDabigatranSwitchingAdvice();

  assert.equal(result.status, 'MANUAL_PROTOCOL_REQUIRED');
  assert.ok(result.sources.USA);
  assert.ok(result.sources.EU);
  assert.ok(result.sources.INDIA);
});

// 30. Unsupported indication
test('Unsupported CAD indication requires manual review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    indication: 'CAD'
  });

  assert.ok(hasFlag(result, 'INDICATION_NOT_CONFIGURED'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(result.doseGenerated, false);
});

// 31. Hip replacement pathway is not implemented
test('Hip replacement prophylaxis requires manual review', () => {
  const result = evaluateDabigatranRules({
    ...base,
    indication: 'HIP_REPLACEMENT_PROPHYLAXIS'
  });

  assert.ok(hasFlag(result, 'INDICATION_NOT_CONFIGURED'));
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(result.doseGenerated, false);
});

// Print the summary only after all 31 tests have executed.
console.log('\n==========================================');
console.log(`DABIGATRAN TEST RESULTS: ${passed}/${totalTests} PASSED`);
console.log('==========================================');

console.log(
  'Software regression tests only. Not clinical validation.'
);

console.log(
  'No automatic dose, switching instruction or treatment authorisation is generated.'
);
