import assert from 'node:assert/strict';
import { CLINICAL_STATUS, normalizeClinicalStatus, applyUniversalReviewGates } from './noacClinicalRuleAdapter.js';

assert.equal(normalizeClinicalStatus('CONTRAINDICATED', []), CLINICAL_STATUS.BLOCK);
assert.equal(normalizeClinicalStatus('BLOCK_AND_CLINICIAN_REVIEW', []), CLINICAL_STATUS.BLOCK);
assert.equal(normalizeClinicalStatus('MANUAL_VERIFICATION_REQUIRED', []), CLINICAL_STATUS.REVIEW);
assert.equal(normalizeClinicalStatus('MANUAL_PROTOCOL_REQUIRED', []), CLINICAL_STATUS.REVIEW);
assert.equal(normalizeClinicalStatus('MANUAL_REVIEW_ONLY', []), CLINICAL_STATUS.REVIEW);
assert.equal(normalizeClinicalStatus('REVIEW_REQUIRED', []), CLINICAL_STATUS.REVIEW);
assert.equal(normalizeClinicalStatus('UNRECOGNIZED_LEGACY_STATE', []), CLINICAL_STATUS.REVIEW);
assert.equal(normalizeClinicalStatus('INFORMATIONAL', [{ severity: 'INFO' }]), CLINICAL_STATUS.INFO);
assert.equal(normalizeClinicalStatus('INFORMATIONAL', [{ severity: 'INFO' }, { severity: 'REVIEW' }]), CLINICAL_STATUS.REVIEW);
assert.equal(normalizeClinicalStatus('INFORMATIONAL', [{ severity: 'INFO' }, { severity: 'BLOCK' }]), CLINICAL_STATUS.BLOCK);

const base = {
  status: 'INFORMATIONAL',
  flags: [{ severity: 'INFO', code: 'INFO_ONLY' }],
  dose: null, frequency: null, doseGenerated: false, raw: { status: 'INFORMATIONAL' }
};
const reviewed = applyUniversalReviewGates(base, {
  patient: { age: 40, sex: 'male' }, crcl: 80, region: 'USA',
  medications: ['aspirin'], medicationReconciliationStatus: 'COMPLETE',
  activeBleedingKnown: true, activeBleeding: false,
  clinicalInfo: { mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' },
  additionalSafety: { triplePositiveAPS: 'No', hepaticCoagulopathy: 'No', severeHypersensitivity: 'No' }
});
assert.equal(reviewed.clinicalStatus, CLINICAL_STATUS.INFO);
assert.equal(reviewed.statusContractVersion, '1.0.0');
assert.equal(reviewed.statusContract.level, CLINICAL_STATUS.INFO);
assert.equal(reviewed.statusContract.requiresClinicianReview, true);
assert.equal(reviewed.statusContract.automatedPrescribing, false);

const blocked = applyUniversalReviewGates({ ...base, status: 'CONTRAINDICATED', flags: [{ severity: 'BLOCK', code: 'BLOCK' }] }, {});
assert.equal(blocked.clinicalStatus, CLINICAL_STATUS.BLOCK);
console.log('11/11 clinical status contract assertions passed. Software contract checks only; not clinical validation.');
