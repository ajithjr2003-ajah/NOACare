'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateIndiaHybridPayload } = require('../validation/indiaHybridServerVerifier.cjs');

function makeInputData(overrides = {}) {
  return {
    regulatoryRegion: 'India',
    age: 68,
    sex: 'male',
    height: 170,
    weight: 75,
    creatinine: '1.0',
    liverStatus: 'Normal',
    clinicalInfo: {
      indication: 'NVAF',
      treatmentStatus: 'Newly diagnosed',
      currentAnticoagulant: 'None',
      activeMajorBleeding: 'No',
      majorBleedingLesion: 'No',
      mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No',
      antiphospholipidSyndrome: 'No',
      pregnancy: 'No',
    },
    laboratoryVitals: {
      serumCreatinine: '1.0',
      crcl: 75,
      activeBleeding: 'No',
    },
    medicationDetails: {
      noacUnderAssessment: 'Apixaban',
      currentAnticoagulant: 'None',
      isSwitching: 'No',
      medications: [],
      medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      apixabanProfile: 'PFIZER_INDIA_PI',
      confirmedIndiaProfile: 'PFIZER_INDIA_PI',
      severeHypersensitivity: 'No',
      hepaticCoagulopathy: 'No',
      triplePositiveAPS: 'No',
      breastfeeding: 'No',
    },
    ...overrides,
  };
}

async function computeValidHybridSnapshot(data) {
  const { evaluateAllIndiaHybridNoacs } = await import('../../frontend/src/components/indiaHybridAdaptiveEngine.mjs');
  return evaluateAllIndiaHybridNoacs({
    patient: {
      age: data.age,
      sex: data.sex,
      height: data.height,
      weight: data.weight,
      creatinine: data.creatinine,
      liverStatus: data.liverStatus,
    },
    clinicalInfo: data.clinicalInfo,
    laboratoryVitals: data.laboratoryVitals,
    medications: data.medicationDetails.medications,
    medicationReconciliationStatus: data.medicationDetails.medicationReconciliationStatus,
    currentAnticoagulant: data.medicationDetails.currentAnticoagulant,
    isSwitching: data.medicationDetails.isSwitching,
    medicationDetails: data.medicationDetails,
    additionalSafety: {
      severeHypersensitivity: data.medicationDetails.severeHypersensitivity,
      hepaticCoagulopathy: data.medicationDetails.hepaticCoagulopathy,
      triplePositiveAPS: data.medicationDetails.triplePositiveAPS,
      breastfeeding: data.medicationDetails.breastfeeding,
    },
  });
}

test('Backward compatibility: legacy/flag-off assessments without hybridAdaptiveReview pass cleanly', async () => {
  const legacyData = makeInputData();
  const res = await validateIndiaHybridPayload(legacyData);
  assert.equal(res.valid, true);
  assert.equal(res.skipped, 'NO_HYBRID_SNAPSHOT');
});

test('Server hybrid verifier reproduces valid Stage 5 hybrid snapshot deterministically', async () => {
  const data = makeInputData();
  data.medicationDetails.hybridAdaptiveReview = await computeValidHybridSnapshot(data);
  const res = await validateIndiaHybridPayload(data);
  assert.equal(res.valid, true);
  assert.equal(res.verified, true);
  assert.equal(res.engineVersion, '2.2.0-india-hybrid-stage5');
});

test('Adversarial: rejects tampered Apixaban dose, forged clinical approval, wrong version & illegal Edoxaban dose', async () => {
  const data = makeInputData();
  const validSnapshot = await computeValidHybridSnapshot(data);

  // 1. Manipulate Apixaban dose from 5 mg to 2.5 mg
  const tamperedDose = structuredClone(validSnapshot);
  tamperedDose.cards[0].dose = '2.5 mg';
  const r1 = await validateIndiaHybridPayload({ ...data, medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: tamperedDose } });
  assert.equal(r1.valid, false);
  assert.match(r1.errors[0], /dose mismatch/i);

  // 2. Forge CLINICALLY_APPROVED or requiresClinicianApproval: false
  const forgedApproval = structuredClone(validSnapshot);
  forgedApproval.cards[0].evidenceTraceability.clinicalApprovalStatus = 'CLINICALLY_APPROVED';
  const r2 = await validateIndiaHybridPayload({ ...data, medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: forgedApproval } });
  assert.equal(r2.valid, false);
  assert.match(r2.errors[0], /Unauthorized client clinical approval/i);

  // 3. Inject illegal autonomous Edoxaban 60 mg dose
  const forgedEdo = structuredClone(validSnapshot);
  forgedEdo.cards[3].status = 'EVIDENCE_SUPPORTED';
  forgedEdo.cards[3].dose = '60 mg';
  forgedEdo.cards[3].frequency = 'Once daily';
  const r3 = await validateIndiaHybridPayload({ ...data, medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: forgedEdo } });
  assert.equal(r3.valid, false);

  // 4. Forged automatedPrescribing flag
  const forgedAuto = structuredClone(validSnapshot);
  forgedAuto.automatedPrescribing = true;
  const r4 = await validateIndiaHybridPayload({ ...data, medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: forgedAuto } });
  assert.equal(r4.valid, false);

  // 5. Follow-up override attempting to bypass pediatric age 17
  const pedData = makeInputData({ age: 17 });
  const adultSnapshot = structuredClone(validSnapshot);
  adultSnapshot.appliedInputMeta = { productSelections: {}, followUpOverrides: { patient: { age: 70 } } };
  const r5 = await validateIndiaHybridPayload({ ...pedData, medicationDetails: { ...pedData.medicationDetails, hybridAdaptiveReview: adultSnapshot } });
  assert.equal(r5.valid, false);
  assert.match(r5.errors[0], /protected baseline field "age"/i);
});
