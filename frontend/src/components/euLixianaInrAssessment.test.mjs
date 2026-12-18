import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveSwitchingSourceProfile } from './switchingSourceProfileGate.js';
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';
import { integrateSwitchingReview } from './integratedSwitchingReview.js';

const matrix = JSON.parse(readFileSync(new URL('../clinicalRules/switching-label-evidence-matrix.json', import.meta.url)));
const input = {
  region: 'EU', currentAnticoagulant: 'Warfarin', newAnticoagulant: 'Edoxaban',
  indication: 'NVAF', productName: 'Lixiana', productPresentation: '30 mg film-coated tablet',
  productIdentityVerified: true, sourceRevisionVerified: true, indicationMappingVerified: true
};
const timeline = {
  age: 70, inrDate: '2026-11-10', lastDoseDate: '2026-11-09', lastDoseTime: '18:00',
  switchDate: '2026-11-10', switchTime: '18:00', now: new Date(2026, 10, 10, 12)
};
const profile = resolveSwitchingSourceProfile(input, matrix);
const compare = (inr, overrides) =>
  evaluateAnticoagulantSwitch({ ...input, ...timeline, sourceProfile: profile, inr, ...overrides });

test('verified EU Lixiana INR criterion is inclusive at 2.5 and produces no transition timing', () => {
  assert.equal(profile.profileId, 'EU_LIXIANA_VKA_INR');
  for (const [inr, suffix, status] of [
    [2.49, 'MET', 'REVIEW_REQUIRED'], [2.5, 'MET', 'REVIEW_REQUIRED'],
    [2.51, 'NOT_MET', 'BLOCK_AND_CLINICIAN_REVIEW']
  ]) {
    const result = compare(inr);
    assert.equal(result.ruleCode, `EU_LIXIANA_VKA_INR_${suffix}`);
    assert.equal(result.status, status);
    assert.match(result.sources[0].url, /lixiana.*#page=4/);
    assert.equal(result.startTime, undefined);
    assert.equal(result.dose, undefined);
  }
});

test('brand, presentation, indication and independent attestations are required', () => {
  for (const override of [
    { productName: 'Savaysa' }, { productPresentation: '15 mg film-coated tablets' },
    { productPresentation: '30 mg' }, { indication: 'Unknown' },
    { sourceRevisionVerified: false }, { indicationMappingVerified: false }, { productIdentityVerified: false }
  ]) {
    assert.equal(resolveSwitchingSourceProfile({ ...input, ...override }, matrix).evidenceReady, false);
  }
  assert.equal(compare(2.5, { sourceProfile: null }).ruleCode, 'EU_EDOXABAN_REFERENCE_ONLY');
  assert.equal(compare(2.5, { indication: 'DVT' }).ruleCode, 'EU_EDOXABAN_REFERENCE_ONLY');
});

test('missing or impossible INR timeline remains a hold', () => {
  for (const value of [null, '', ' ', true, [2.5], '0x2', '2e0', -1]) {
    assert.equal(compare(value).status, 'MANUAL_REVIEW_REQUIRED');
  }
  assert.equal(compare(' 2.50 ').ruleCode, 'EU_LIXIANA_VKA_INR_MET');
  assert.equal(compare(2.5, { inrDate: '2026-11-11' }).status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(compare(2.5, { inrDate: '2026-11-11', today: '2026-11-11' }).status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(compare(2.5, { lastDoseTime: '' }).status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(compare(2.5, { switchTime: '11:59' }).status, 'MANUAL_REVIEW_REQUIRED');
});

test('integrated criterion requires consistent candidate and DDI review', () => {
  const review = {
    switching: compare(2.5, { inrTime: '10:00', followUpDate: '2026-07-08', followUpTime: '10:00' }), region: 'EU', target: 'Edoxaban', assessedDrug: 'Edoxaban',
    sourceProfile: profile, currentAnticoagulant: 'Warfarin', indication: 'NVAF',
    ddi: { screeningStatus: 'COMPLETED', screeningCompleted: true, alerts: [] },
    dose: {
      status: 'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',
      ddiScreeningStatus: 'COMPLETED', requiresClinicianApproval: true, automatedPrescribing: false,
      actionable: false, flags: [],
      candidate: { drug: 'Edoxaban', region: 'EU', dose: '30 mg', frequency: 'fixture', notAnOrder: true, requiresClinicianApproval: true }
    }
  };
  const result = integrateSwitchingReview(review);
  assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(result.actionable, false);
  assert.equal(result.requiresClinicianApproval, true);
  assert.equal(integrateSwitchingReview({ ...review, dose: null }).status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(integrateSwitchingReview({
    ...review, dose: { ...review.dose, candidate: { ...review.dose.candidate, dose: '60 mg' } }
  }).status, 'MANUAL_REVIEW_REQUIRED');
  assert.equal(integrateSwitchingReview({ ...review, ddi: { ...review.ddi, alerts: [{ severity: 'BLOCK' }] } }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
});
