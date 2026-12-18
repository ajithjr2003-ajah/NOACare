import assert from 'node:assert/strict';
import { evaluateNoacClinicalRules, resolveActiveBleeding, countUnresolvedMedicationEntries } from '../src/components/noacClinicalRuleAdapter.js';

const patient = { age: 68, weight: 78, sex: 'Male' };
const clinicalInfo = { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No', heartFailure: 'No', hypertension: 'No', diabetes: 'No', strokeHistory: 'No', vascularDisease: 'No' };
const laboratoryVitals = { crcl: 78, serumCreatinine: 1, childPugh: { category: 'A' }, liverDisease: 'No', cirrhosis: 'No', activeBleeding: 'No' };
const medications = [{ genericName: 'amlodipine' }];
const additionalSafety = { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' };
const base = { patient, clinicalInfo, laboratoryVitals, medications, region: 'USA', medicationReconciliationStatus: 'COMPLETE', additionalSafety };
const drugs = ['apixaban', 'dabigatran', 'edoxaban', 'rivaroxaban'];
const get = (drug, patch = {}) => evaluateNoacClinicalRules({ ...base, drug, apixabanProfile: 'DR_REDDY_PI', ...patch });
let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`PASS ${name}`); };

check('all four drug pathways return structured results', () => {
  for (const drug of drugs) {
    const result = get(drug);
    assert.ok(result && typeof result === 'object');
    assert.ok(Array.isArray(result.flags));
    assert.equal(result.automatedPrescribing, false);
  }
});

check('active bleeding from either source blocks and suppresses apixaban dose', () => {
  const result = get('apixaban', { clinicalInfo: { ...clinicalInfo, activeMajorBleeding: 'Yes' } });
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
  assert.ok(result.flags.some((f) => f.code === 'ACTIVE_BLEEDING_SHARED_GATE'));
  assert.equal(result.doseGenerated, false);
  assert.equal(result.raw.dose, null);
});

check('conflicting bleeding answers do not resolve to negative', () => {
  const r = resolveActiveBleeding(['No', 'Unknown']);
  assert.equal(r.active, false);
  assert.equal(r.known, false);
  const result = get('rivaroxaban', { clinicalInfo: { ...clinicalInfo, activeMajorBleeding: 'No' }, laboratoryVitals: { ...laboratoryVitals, activeBleeding: 'Unknown' } });
  assert.ok(result.flags.some((f) => f.code === 'SAFETY_STATUS_UNKNOWN_ACTIVE_BLEEDING'));
});

check('missing safety confirmations suppress dose for every drug pathway', () => {
  const unknownClinical = { ...clinicalInfo, mechanicalValve: 'Unknown', rheumaticMitralStenosis: 'Unknown', activeMajorBleeding: 'Unknown', pregnancy: 'Unknown' };
  const unknownLab = { ...laboratoryVitals, activeBleeding: 'Unknown' };
  const unknownSafety = { severeHypersensitivity: 'Unknown', hepaticCoagulopathy: 'Unknown', triplePositiveAPS: 'Unknown', breastfeeding: 'Unknown' };
  for (const drug of drugs) {
    const result = get(drug, { clinicalInfo: unknownClinical, laboratoryVitals: unknownLab, additionalSafety: unknownSafety });
    assert.equal(result.doseGenerated, false, drug);
    assert.ok(result.flags.some((f) => f.code === 'SAFETY_STATUS_UNKNOWN_MECHANICAL_VALVE'), drug);
    assert.ok(result.flags.some((f) => f.code === 'SAFETY_STATUS_UNKNOWN_HEPATIC_COAGULOPATHY'), drug);
  }
});

check('positive mechanical valve, mitral stenosis, APS and hepatic coagulopathy block routine pathway', () => {
  const cases = [
    { clinicalInfo: { ...clinicalInfo, mechanicalValve: 'Yes' }, code: 'MECHANICAL_VALVE_SHARED_GATE' },
    { clinicalInfo: { ...clinicalInfo, rheumaticMitralStenosis: 'Yes' }, code: 'MITRAL_STENOSIS_SHARED_GATE' },
    { additionalSafety: { ...additionalSafety, triplePositiveAPS: 'Yes' }, code: 'TRIPLE_POSITIVE_APS_SHARED_GATE' },
    { additionalSafety: { ...additionalSafety, hepaticCoagulopathy: 'Yes' }, code: 'HEPATIC_COAGULOPATHY_SHARED_GATE' },
    { additionalSafety: { ...additionalSafety, severeHypersensitivity: 'Yes' }, code: 'SEVERE_HYPERSENSITIVITY_SHARED_GATE' }
  ];
  for (const c of cases) {
    const result = get('apixaban', c);
    assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
    assert.ok(result.flags.some((f) => f.code === c.code));
    assert.equal(result.doseGenerated, false);
  }
});

check('incomplete medication reconciliation suppresses dose', () => {
  const result = get('apixaban', { medicationReconciliationStatus: 'INCOMPLETE' });
  assert.ok(result.flags.some((f) => f.code === 'MEDICATION_RECONCILIATION_INCOMPLETE'));
  assert.equal(result.doseGenerated, false);
});

check('unresolved RxNorm products trigger review and suppress dose', () => {
  const unresolved = [{ source: 'RxNorm', rxnormId: '123', name: 'Unknown brand', ingredientResolutionStatus: 'unresolved' }];
  assert.equal(countUnresolvedMedicationEntries(unresolved), 1);
  const result = get('apixaban', { medications: unresolved });
  assert.ok(result.flags.some((f) => f.code === 'UNRESOLVED_MEDICATIONS'));
  assert.equal(result.doseGenerated, false);
});

check('empty medicine list requires explicit EMPTY_CONFIRMED state', () => {
  const incomplete = get('apixaban', { medications: [], medicationReconciliationStatus: 'COMPLETE' });
  assert.ok(incomplete.flags.some((f) => f.code === 'EMPTY_LIST_NOT_CONFIRMED'));
  const confirmed = get('apixaban', { medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED' });
  assert.ok(!confirmed.flags.some((f) => f.code === 'EMPTY_LIST_NOT_CONFIRMED'));
});

check('male recorded sex does not trigger pregnancy/breastfeeding unknown gates', () => {
  const result = get('dabigatran', { clinicalInfo: { ...clinicalInfo, pregnancy: 'Unknown' }, additionalSafety: { ...additionalSafety, breastfeeding: 'Unknown' } });
  assert.ok(!result.flags.some((f) => ['SAFETY_STATUS_UNKNOWN_PREGNANCY', 'SAFETY_STATUS_UNKNOWN_BREASTFEEDING'].includes(f.code)));
});

check('female patient with unknown pregnancy/lactation is held for review', () => {
  const result = get('rivaroxaban', { patient: { ...patient, sex: 'Female' }, clinicalInfo: { ...clinicalInfo, pregnancy: 'Unknown' }, additionalSafety: { ...additionalSafety, breastfeeding: 'Unknown' } });
  assert.ok(result.flags.some((f) => f.code === 'SAFETY_STATUS_UNKNOWN_PREGNANCY'));
  assert.ok(result.flags.some((f) => f.code === 'SAFETY_STATUS_UNKNOWN_BREASTFEEDING'));
});

check('missing sex remains a review requirement', () => {
  const result = get('edoxaban', { patient: { age: 68, weight: 78 }, clinicalInfo: { ...clinicalInfo, pregnancy: 'Unknown' }, additionalSafety: { ...additionalSafety, breastfeeding: 'Unknown' } });
  assert.ok(result.flags.some((f) => f.code === 'SAFETY_STATUS_UNKNOWN_REPRODUCTIVE_APPLICABILITY'));
  assert.equal(result.doseGenerated, false);
});

check('missing, invalid and paediatric age suppress any dose suggestion', () => {
  const missing = get('apixaban', { patient: { ...patient, age: null } });
  assert.ok(missing.flags.some((f) => f.code === 'AGE_MISSING'));
  assert.equal(missing.doseGenerated, false);
  const child = get('apixaban', { patient: { ...patient, age: 16 } });
  assert.ok(child.flags.some((f) => f.code === 'PAEDIATRIC_PATIENT_NOT_SUPPORTED'));
  assert.equal(child.status, 'BLOCK_AND_CLINICIAN_REVIEW');
  assert.equal(child.doseGenerated, false);
  const invalid = get('apixaban', { patient: { ...patient, age: 68.5 } });
  assert.ok(invalid.flags.some((f) => f.code === 'AGE_INVALID'));
  assert.equal(invalid.doseGenerated, false);
});

check('missing or invalid Cockcroft-Gault CrCl suppresses dose', () => {
  const missing = get('apixaban', { laboratoryVitals: { ...laboratoryVitals, crcl: null } });
  assert.ok(missing.flags.some((f) => f.code === 'CRCL_MISSING'));
  assert.equal(missing.doseGenerated, false);
  const invalid = get('apixaban', { laboratoryVitals: { ...laboratoryVitals, crcl: 0 } });
  assert.ok(invalid.flags.some((f) => f.code === 'CRCL_INVALID'));
  assert.equal(invalid.doseGenerated, false);
});

check('unconfigured region suppresses automated assessment', () => {
  const result = get('rivaroxaban', { region: '' });
  assert.ok(result.flags.some((f) => f.code === 'REGION_NOT_CONFIGURED'));
  assert.equal(result.doseGenerated, false);
});

check('unsupported drug returns safe structured result', () => {
  const result = get('warfarin');
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
  assert.ok(result.flags.some((f) => f.code === 'NOAC_DRUG_NOT_SUPPORTED'));
});

console.log(`\n${passed}/${passed} universal safety-gate regression groups passed. Software testing only; not clinical validation.`);

