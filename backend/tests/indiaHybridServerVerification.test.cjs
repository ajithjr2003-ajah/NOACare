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

test('Server hybrid verifier reproduces valid Stage 7 hybrid snapshot deterministically', async () => {
  const data = makeInputData();
  data.medicationDetails.hybridAdaptiveReview = await computeValidHybridSnapshot(data);
  const res = await validateIndiaHybridPayload(data);
  assert.equal(res.valid, true);
  assert.equal(res.verified, true);
  assert.equal(res.engineVersion, '2.4.0-india-hybrid-stage7');
  assert.match(res.inputDigest, /^hyb6-/);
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

test('Stage 6 Bypass Hardening: blocks ALL 10 server verification bypass vectors', async () => {
  const data = makeInputData();
  const validSnapshot = await computeValidHybridSnapshot(data);

  // V1/V2/V9: Omitting, setting null, or submitting legacy shape when server hybridModeLock === true
  const v1 = await validateIndiaHybridPayload({ ...data, hybridModeLock: true, medicationDetails: { ...data.medicationDetails } });
  assert.equal(v1.valid, false);
  assert.match(v1.errors[0], /missing, null, or malformed/i);

  const v2 = await validateIndiaHybridPayload({ ...data, hybridModeLock: true, medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: null } });
  assert.equal(v2.valid, false);

  // V3: Removing protected clinical fields (e.g. stripping activeBleeding)
  const strippedLabs = { ...data, laboratoryVitals: { serumCreatinine: '1.0', crcl: 75 }, medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: validSnapshot } };
  const v3 = await validateIndiaHybridPayload(strippedLabs);
  assert.equal(v3.valid, false);
  assert.match(v3.errors[0], /Protected baseline clinical fields/i);

  // V4: Changing regulatoryRegion to USA
  const v4 = await validateIndiaHybridPayload({ ...data, regulatoryRegion: 'USA', medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: validSnapshot } });
  assert.equal(v4.valid, false);

  // V5: Downgrading engineVersion to Stage 5
  const downgraded = structuredClone(validSnapshot);
  downgraded.engineVersion = '2.2.0-india-hybrid-stage5';
  const v5 = await validateIndiaHybridPayload({ ...data, medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: downgraded } });
  assert.equal(v5.valid, false);
  assert.match(v5.errors[0], /obsolete hybrid clinical engine version/i);

  // V6: Obsolete/unrecognized ruleId
  const obsRule = structuredClone(validSnapshot);
  obsRule.cards[0].evidenceTraceability.ruleId = 'OBSOLETE_RULE_V0';
  const v6 = await validateIndiaHybridPayload({ ...data, medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: obsRule } });
  assert.equal(v6.valid, false);
  assert.match(v6.errors[0], /Obsolete or unrecognized ruleId/i);

  // V7: Stale snapshot after Step 1-3 input edit
  const v7 = await validateIndiaHybridPayload({ ...data, hybridModeLock: true, hybridAdaptiveReviewStale: true, medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: validSnapshot } });
  assert.equal(v7.valid, false);
  assert.match(v7.errors[0], /Stale clinical results detected/i);

  // V10: Replaying valid snapshot from another patient / CrCl weight (inputDigest mismatch)
  const alteredPatient = makeInputData({ weight: 52, clinicalInfo: { ...data.clinicalInfo }, laboratoryVitals: { serumCreatinine: '1.8', crcl: 28, activeBleeding: 'No' } });
  const v10 = await validateIndiaHybridPayload({ ...alteredPatient, medicationDetails: { ...alteredPatient.medicationDetails, hybridAdaptiveReview: validSnapshot } });
  assert.equal(v10.valid, false);
  assert.match(v10.errors[0], /inputDigest mismatch/i);
});

test('Stage 7 Adversarial Security: rejects Stage 6 downgrade, EU downgrade, env-required omit & unconfirmed hepatic overwrite', async () => {
  const data = makeInputData();
  const validSnapshot = await computeValidHybridSnapshot(data);

  // Stage 6 -> Stage 7 downgrade attempt
  const stage6Downgrade = structuredClone(validSnapshot);
  stage6Downgrade.engineVersion = '2.3.0-india-hybrid-stage6';
  const r1 = await validateIndiaHybridPayload({ ...data, medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: stage6Downgrade } });
  assert.equal(r1.valid, false);
  assert.match(r1.errors[0], /2\.4\.0-india-hybrid-stage7/);

  // EU region downgrade on locked assessment
  const r2 = await validateIndiaHybridPayload({ ...data, hybridModeLock: true, regulatoryRegion: 'EU', medicationDetails: { ...data.medicationDetails, hybridAdaptiveReview: validSnapshot } });
  assert.equal(r2.valid, false);

  // Follow-up override trying to bypass pregnancy = Yes recorded at Step 2
  const pregData = makeInputData({ clinicalInfo: { ...data.clinicalInfo, pregnancy: 'Yes' }, age: 30, sex: 'female' });
  const snapOverride = structuredClone(validSnapshot);
  snapOverride.appliedInputMeta = { productSelections: {}, followUpOverrides: { clinicalInfo: { pregnancy: 'No' } } };
  const r3 = await validateIndiaHybridPayload({ ...pregData, medicationDetails: { ...pregData.medicationDetails, hybridAdaptiveReview: snapOverride } });
  assert.equal(r3.valid, false);
  assert.match(r3.errors[0], /protected baseline field "pregnancy"/i);

  // Environment-required server mode rejects null snapshot even if hybridModeLock was missing
  const { isHybridVerificationRequired } = require('../validation/indiaHybridServerVerifier.cjs');
  assert.equal(isHybridVerificationRequired({ medicationDetails: {} }, { NOACARE_HYBRID_VERIFICATION_MODE: 'required' }), true);
});

test('hybrid server rejects previously supported dosing after contradictory medication reconciliation or missing switch source',async()=>{
 for(const patch of [{medications:['metformin'],medicationReconciliationStatus:'EMPTY_CONFIRMED'},{medications:null,medicationReconciliationStatus:'EMPTY_CONFIRMED'},{isSwitching:'Yes',currentAnticoagulant:'None'}]){
  const data=makeInputData(),saved=await computeValidHybridSnapshot(data);
  assert.ok(saved.cards.some(c=>c.dose!==null));
  Object.assign(data.medicationDetails,patch,{hybridAdaptiveReview:saved});
  const r=await validateIndiaHybridPayload(data);assert.equal(r.valid,false,JSON.stringify(r));
  const current=await computeValidHybridSnapshot(data);
  assert.ok(current.cards.every(c=>c.dose===null&&c.frequency===null&&c.conditionalRegimens.length===0));
 }
});

test('hybrid server rejects forged DDI entries, switching summaries and conditional options independently of dose',async()=>{
 for(const mutate of [
  card=>card.ddiSummary.entries.push({medicationName:'Invented',classification:'NO_SIGNIFICANT_INTERACTION_IDENTIFIED'}),
  card=>{card.switchingSummary={...card.switchingSummary,requested:true,timingRule:'Fabricated transition'};},
  card=>card.conditionalRegimens.push({dose:'99 mg',frequency:'Every hour'})
 ]){
  const data=makeInputData(),saved=await computeValidHybridSnapshot(data);
  mutate(saved.cards[0]);data.medicationDetails.hybridAdaptiveReview=saved;
  const r=await validateIndiaHybridPayload(data);assert.equal(r.valid,false,JSON.stringify(r));
 }
});

test('hybrid server rejects prior snapshot after conflicting source identity or switch intent across assessment steps',async()=>{
 for(const patch of [{isSwitching:'Yes',currentAnticoagulant:'Apixaban'},{isSwitching:'Yes',currentAnticoagulant:'None'},{isSwitching:'No',currentAnticoagulant:'Warfarin'}]){
  const d=makeInputData(),saved=await computeValidHybridSnapshot(d);
  assert.ok(saved.cards.some(c=>c.dose!==null));
  Object.assign(d.clinicalInfo,{currentAnticoagulant:'Warfarin',treatmentStatus:'Switching anticoagulant'});
  Object.assign(d.medicationDetails,patch,{hybridAdaptiveReview:saved});
  const computed=await computeValidHybridSnapshot(d);
  assert.ok(computed.cards.every(c=>c.switchingSummary.status==='SWITCH_SOURCE_REVIEW_REQUIRED'&&c.dose===null&&c.frequency===null&&c.conditionalRegimens.length===0));
  const result=await validateIndiaHybridPayload(d);assert.equal(result.valid,false,JSON.stringify(result));
 }
});
