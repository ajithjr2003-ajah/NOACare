/**
 * NOACare sex-applicability regression checks.
 * Software wiring tests only; not clinical validation.
 * Run from E:\NOACare\frontend:
 * node .\test-noacare-sex-applicability.mjs
 */
import assert from 'node:assert/strict';
import { evaluateNoacClinicalRules } from './src/components/noacClinicalRuleAdapter.js';

  const base = {
    patient: { age: 68, sex: 'male', weight: 78 },
    clinicalInfo: {
      indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No', pregnancy: 'Unknown'
    },
    laboratoryVitals: { crcl: 78, serumCreatinine: 1.0, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
    medications: [], region: 'India', medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    additionalSafety: {
      severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'Unknown'
    }
  };

  for (const drug of ['dabigatran', 'edoxaban']) {
    const male = evaluateNoacClinicalRules({ ...base, drug });
    const maleMessages = (male?.flags || []).map((flag) => String(flag.message || '').toLowerCase());
    assert.equal(maleMessages.some((message) => message.includes('pregnancy status is unknown')), false,
      `${drug}: male patient must not receive an unknown-pregnancy review flag`);
    assert.equal(maleMessages.some((message) => message.includes('breastfeeding status is unknown')), false,
      `${drug}: male patient must not receive an unknown-breastfeeding review flag`);

    const female = evaluateNoacClinicalRules({
      ...base, drug, patient: { ...base.patient, sex: 'female' }
    });
    const femaleMessages = (female?.flags || []).map((flag) => String(flag.message || '').toLowerCase());
    assert.equal(femaleMessages.some((message) => message.includes('pregnancy status is unknown')), true,
      `${drug}: female patient with unknown pregnancy status must remain under review`);
    assert.equal(femaleMessages.some((message) => message.includes('breastfeeding status is unknown')), true,
      `${drug}: female patient with unknown breastfeeding status must remain under review`);
    console.log(`PASS ${drug}: sex-specific pregnancy/breastfeeding applicability`);
  }

  const unknownSex = evaluateNoacClinicalRules({
    ...base, drug: 'dabigatran', patient: { ...base.patient, sex: '' }
  });
  assert.ok((unknownSex?.flags || []).some((flag) => flag.code === 'SAFETY_STATUS_UNKNOWN_REPRODUCTIVE_APPLICABILITY'),
    'Unrecorded sex must remain a review requirement');
  console.log('PASS unrecorded sex remains a review requirement');
console.log('4/4 sex-applicability software checks passed. This is not clinical validation.');
