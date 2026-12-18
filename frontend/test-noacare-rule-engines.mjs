import assert from 'node:assert/strict';
import { evaluateApixaban } from './src/clinicalRules/apixabanRules.js';
import { evaluateDabigatranRules } from './src/clinicalRules/dabigatranRules.js';
import { evaluateEdoxabanRules } from './src/clinicalRules/edoxabanRules.js';
import { evaluateRivaroxabanRules } from './src/clinicalRules/rivaroxabanRules.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

check('Apixaban refuses an unspecified product-information profile', () => {
  const r = evaluateApixaban({ indication: 'NVAF', age: 68, weightKg: 78, crcl: 78, serumCreatinineMgDl: 1, medications: [] });
  assert.equal(r.dose, null);
  assert.ok(r.warnings.some((x) => x.includes('Select a supported, explicit product-information profile')));
});

check('Apixaban NVAF reference pathway runs with explicit profile and known safety fields', () => {
  const r = evaluateApixaban({
    indication: 'NVAF', age: 68, weightKg: 78, crcl: 78, serumCreatinineMgDl: 1,
    childPughClass: 'A', medications: [], activePathologicalBleeding: false,
    severeHypersensitivity: false, hepaticCoagulopathyWithBleedingRisk: false,
    mechanicalHeartValve: false, triplePositiveAPS: false, pregnancy: false, breastfeeding: false,
    medicationReconciliationStatus: 'EMPTY_CONFIRMED', unresolvedMedicationCount: 0
  }, { labelProfile: 'PFIZER_INDIA_PI', region: 'INDIA' });
  assert.equal(r.dose, '5 mg');
  assert.equal(r.doseGenerated, true);
});

check('Dabigatran EU rejects CrCl below 30 mL/min', () => {
  const r = evaluateDabigatranRules({ region: 'EU', indication: 'NVAF', age: 68, crcl: 29, medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED', activeBleeding: false, mechanicalHeartValve: false, triplePositiveAPS: false, pregnant: false, breastfeeding: false, severeHypersensitivity: false });
  assert.ok(r.flags.some((x) => x.code === 'EU_CRCL_BELOW_30'));
});

check('Dabigatran US NVAF pathway returns a structured review result', () => {
  const r = evaluateDabigatranRules({ region: 'USA', indication: 'NVAF', age: 68, crcl: 78, medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED', activeBleeding: false, mechanicalHeartValve: false, triplePositiveAPS: false, pregnant: false, breastfeeding: false, severeHypersensitivity: false });
  assert.equal(r.drug, 'dabigatran');
  assert.ok(Array.isArray(r.flags));
  assert.equal(r.doseGenerated, false);
});

check('Edoxaban US NVAF blocks CrCl above 95 mL/min', () => {
  const r = evaluateEdoxabanRules({ region: 'USA', indication: 'NVAF', age: 68, crcl: 96, weight: 78, concomitantMedications: ['amlodipine'], activeBleeding: false, mechanicalHeartValve: false, moderateSevereMitralStenosis: false, triplePositiveAPS: false, pregnant: false, breastfeeding: false, hepaticCoagulopathy: false });
  assert.ok(r.flags.some((x) => x.code === 'US_NVAF_CRCL_ABOVE_95'));
});

check('Edoxaban does not claim an unimplemented P-gp dose-reduction rule', () => {
  const r = evaluateEdoxabanRules({ region: 'EU', indication: 'NVAF', age: 68, crcl: 78, weight: 78, concomitantMedications: ['dronedarone'], activeBleeding: false, mechanicalHeartValve: false, moderateSevereMitralStenosis: false, triplePositiveAPS: false, pregnant: false, breastfeeding: false, hepaticCoagulopathy: false });
  assert.equal(r.doseRecommendation, null);
  assert.ok(!r.flags.some((x) => x.code === 'EU_PGP_DOSE_REDUCTION_CRITERION'));
});

check('Edoxaban US VTE does not claim an unimplemented P-gp dose-reduction rule', () => {
  const r = evaluateEdoxabanRules({ region: 'USA', indication: 'DVT', age: 68, crcl: 78, weight: 78, concomitantMedications: ['verapamil'], activeBleeding: false, mechanicalHeartValve: false, moderateSevereMitralStenosis: false, triplePositiveAPS: false, pregnant: false, breastfeeding: false, hepaticCoagulopathy: false });
  assert.equal(r.doseRecommendation, null);
  assert.ok(!r.flags.some((x) => x.code === 'US_VTE_PGP_DOSE_REDUCTION_CRITERION'));
});

check('Rivaroxaban rejects zero CrCl instead of treating it as missing/normal', () => {
  const r = evaluateRivaroxabanRules({ region: 'USA', indication: 'NVAF', age: 68, crcl: 0, concomitantMedications: [] });
  assert.ok(r.flags.some((x) => x.code === 'CRCL_INVALID'));
});

check('Rivaroxaban US NVAF normal renal reference pathway runs', () => {
  const r = evaluateRivaroxabanRules({ region: 'USA', indication: 'NVAF', age: 68, crcl: 78, childPugh: 'A', liverDisease: 'No', cirrhosis: 'No', pregnant: false, breastfeeding: false, activeBleeding: false, hepaticCoagulopathy: false, concomitantMedications: ['amlodipine'] });
  assert.equal(r.drug, 'rivaroxaban');
  assert.ok(Array.isArray(r.flags));
});

console.log(`\n${passed}/9 rule-engine checks passed. These are software regression checks, not clinical validation.`);
