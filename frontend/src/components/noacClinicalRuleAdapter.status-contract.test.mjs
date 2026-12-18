import assert from 'node:assert/strict';
import { applyUniversalReviewGates, CLINICAL_STATUS } from './noacClinicalRuleAdapter.js';

const safeContext = {
  medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED', unresolvedMedicationCount: 0,
  activeBleedingKnown: true, activeBleeding: false,
  clinicalInfo: { mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' },
  additionalSafety: { triplePositiveAPS: 'No', hepaticCoagulopathy: 'No', severeHypersensitivity: 'No', breastfeeding: 'No' },
  patient: { age: 50, sex: 'Male' }, region: 'India', crcl: 90
};
function run(flag) {
  return applyUniversalReviewGates({ status: 'DOSE_SUGGESTION_AVAILABLE', dose: '5 mg',
    frequency: 'Twice daily', doseGenerated: true, flags: [flag] }, safeContext);
}
for (const severity of ['BLOCK', 'CONTRAINDICATED']) {
  const result = run({ severity, code: 'TEST', message: 'test' });
  assert.equal(result.clinicalStatus, CLINICAL_STATUS.BLOCK);
  assert.equal(result.status, 'BLOCK_AND_CLINICIAN_REVIEW');
  assert.equal(result.dose, null); assert.equal(result.frequency, null);
  assert.equal(result.doseGenerated, false);
}
for (const severity of ['HIGH', 'CRITICAL', 'SEVERE']) {
  const result = run({ severity, code: 'TEST', message: 'test' });
  assert.equal(result.clinicalStatus, CLINICAL_STATUS.REVIEW);
  assert.equal(result.status, 'HIGH_PRIORITY_CLINICIAN_REVIEW');
  assert.equal(result.dose, null); assert.equal(result.frequency, null);
  assert.equal(result.doseGenerated, false);
  assert.equal(result.flags[0].sourceSeverity, severity);
}
for (const severity of ['REVIEW', 'WARNING', 'CAUTION', 'MODERATE', 'LOW']) {
  const result = run({ severity, code: 'TEST', message: 'test' });
  assert.equal(result.clinicalStatus, CLINICAL_STATUS.REVIEW);
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(result.dose, null); assert.equal(result.frequency, null);
  assert.equal(result.doseGenerated, false);
}
const info = run({ severity: 'INFO', code: 'INFO_TEST', message: 'informational' });
assert.equal(info.clinicalStatus, CLINICAL_STATUS.INFO);
assert.equal(info.dose, '5 mg');
for (const severity of [undefined, '', 'UNRECOGNIZED_VENDOR_LEVEL']) {
  const result = run({ severity, code: 'UNKNOWN_TEST', message: 'unknown severity' });
  assert.equal(result.clinicalStatus, CLINICAL_STATUS.REVIEW);
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(result.flags[0].severity, 'REVIEW');
  assert.equal(result.flags[0].severityWasUnrecognized, true);
  assert.equal(result.dose, null); assert.equal(result.frequency, null);
  assert.equal(result.doseGenerated, false);
}
console.log('PASS: normalized status contract, severity preservation and fail-closed dose suppression.');
const renalConflict = applyUniversalReviewGates({status:'DOSE_SUGGESTION_AVAILABLE',dose:'5 mg',frequency:'Twice daily',doseGenerated:true,flags:[]}, {
  ...safeContext, patient:{age:68,weight:75,sex:'Male',creatinine:'2'}, crcl:75,
  laboratoryVitals:{serumCreatinine:'1',serumCreatinineRaw:'88.4',serumCreatinineUnit:'µmol/L',crcl:75}
});
assert.ok(renalConflict.flags.some(flag=>flag.code==='RENAL_MEASUREMENT_CONFLICT'));
assert.equal(renalConflict.dose,null);
assert.equal(renalConflict.frequency,null);
assert.equal(renalConflict.doseGenerated,false);
