import assert from 'node:assert/strict';
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';
import { resolveSwitchingSourceProfile } from './switchingSourceProfileGate.js';

const formulations = {
  Eliquis: '5 mg film-coated tablet',
  Xarelto: '20 mg film-coated tablet',
  Pradaxa: '150 mg hard capsule',
  Savaysa: '60 mg film-coated tablet',
  Lixiana: '60 mg film-coated tablet'
};
const group = (region, from, to, product, mode) =>
  from.flatMap(source => to.map(target => [region, source, target, product, mode]));
const cases = [
  ...group('USA', ['Apixaban'], ['Dabigatran', 'LMWH'], 'Eliquis', 'next'),
  ...group('USA', ['Dabigatran', 'Edoxaban', 'Rivaroxaban', 'LMWH'], ['Apixaban'], 'Eliquis', 'next'),
  ...group('USA', ['Apixaban', 'Dabigatran', 'Rivaroxaban', 'LMWH'], ['Edoxaban'], 'Savaysa', 'next'),
  ...group('USA', ['Edoxaban'], ['Dabigatran', 'Rivaroxaban'], 'Savaysa', 'next'),
  ...group('USA', ['Apixaban'], ['Rivaroxaban'], 'Eliquis', 'next'),
  ...group('USA', ['UFH'], ['Edoxaban'], 'Savaysa', '240'),
  ...group('USA', ['Dabigatran'], ['UFH', 'LMWH'], 'Pradaxa', 'renal'),
  ...group('USA', ['LMWH', 'Dabigatran'], ['Rivaroxaban'], 'Xarelto', 'window'),
  ...group('USA', ['UFH'], ['Rivaroxaban'], 'Xarelto', 'stop'),
  ...group('USA', ['Rivaroxaban'], ['Dabigatran', 'UFH', 'LMWH'], 'Xarelto', 'next'),
  ...group('EU', ['Edoxaban'], ['Apixaban', 'Rivaroxaban', 'Dabigatran'], 'Lixiana', 'next'),
  ...group('EU', ['LMWH'], ['Dabigatran'], 'Pradaxa', 'window'),
  ...group('EU', ['UFH'], ['Dabigatran'], 'Pradaxa', 'stop'),
  ...group('EU', ['LMWH'], ['Rivaroxaban'], 'Xarelto', 'window'),
  ...group('EU', ['UFH'], ['Rivaroxaban'], 'Xarelto', 'stop'),
  ...group('EU', ['Dabigatran'], ['UFH', 'LMWH'], 'Pradaxa', '12'),
  ...['EU', 'India'].flatMap(region => [
    ...group(region, ['LMWH'], ['Apixaban'], 'Eliquis', 'next'),
    ...group(region, ['Apixaban'], ['LMWH'], 'Eliquis', 'next')
  ])
];

const base = {
  age: 68, indication: 'NVAF', now: '2026-07-07T10:00:00',
  lastDoseDate: '2026-07-07', lastDoseTime: '08:00',
  nextDoseDate: '2026-07-07', nextDoseTime: '16:00',
  switchDate: '2026-07-07', switchTime: '16:00',
  confirmedSourceSchedule: true, ufhInfusionStopConfirmed: true, confirmedLastSourceDose: true, crcl: 30
};
const review = (region, from, to, product, extra = {}) => {
  const input = { ...base, currentAnticoagulant: from, newAnticoagulant: to, region,
    productName: product, productPresentation: formulations[product],
    productIdentityVerified: true, sourceRevisionVerified: true, indicationMappingVerified: true, ...extra };
  return evaluateAnticoagulantSwitch({ ...input, sourceProfile: resolveSwitchingSourceProfile(input) });
};
const times = {
  next: [{ switchTime: '16:00' }, { switchTime: '15:59' }],
  window: [{ switchTime: '14:00' }, { switchTime: '13:59' }],
  stop: [{ lastDoseTime: '16:00' }, { lastDoseTime: '15:59' }],
  240: [{ switchTime: '12:00' }, { switchTime: '12:01' }],
  12: [{ switchTime: '20:00' }, { switchTime: '19:59' }],
  renal: [{ switchTime: '20:00' }, { switchTime: '19:59' }]
};
for (const [region, from, to, product, mode] of cases) {
  const [match, mismatch] = times[mode];
  const args = [region, from, to, product];
  const result = review(...args, match);
  assert.equal(result.status, 'REVIEW_REQUIRED', JSON.stringify({ args, result }));
  assert.match(result.ruleCode, /_MET$/);
  assert.equal(result.actionable, false);
  assert.equal(result.automatedPrescribing, false);
  assert.equal(result.requiresClinicianApproval, true);
  assert.equal(result.startTime, undefined);
  assert.equal(result.dose, undefined);
  assert.equal(review(...args, mismatch).status, 'BLOCK_AND_CLINICIAN_REVIEW', args.join(' '));
  assert.equal(review(...args, { ...match, productPresentation: '42 mg tablet' }).status, 'MANUAL_REVIEW_REQUIRED');
}
for (const target of ['UFH', 'LMWH']) {
  const args = ['USA', 'Dabigatran', target, 'Pradaxa'];
  assert.equal(review(...args, { crcl: 29.99, switchDate: '2026-07-08', switchTime: '07:59' }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
  assert.equal(review(...args, { crcl: 29.99, switchDate: '2026-07-08', switchTime: '08:00' }).status, 'REVIEW_REQUIRED');
  assert.equal(review(...args, { crcl: '' }).status, 'MANUAL_REVIEW_REQUIRED');
  for (const indication of ['NVAF', 'DVT', 'PE']) {
    const eu = ['EU', 'Dabigatran', target, 'Pradaxa'];
    const proposal = { indication, switchTime: '20:00' };
    assert.match(review(...eu, { ...proposal, crcl: 30 }).ruleCode, /_MET$/);
    for (const crcl of [undefined, 29.99, 'unknown', 0]) {
      const result = review(...eu, { ...proposal, crcl });
      assert.equal(result.status, 'MANUAL_REVIEW_REQUIRED');
      assert.match(result.title, /renal review/i);
      assert.equal(result.actionable, false);
    }
  }
}
for (const [to, product, indication, met, fail] of [
  ['Apixaban', 'Eliquis', 'NVAF', 1.99, 2],
  ['Dabigatran', 'Pradaxa', 'NVAF', 1.99, 2],
  ['Rivaroxaban', 'Xarelto', 'NVAF', 3, 3.01],
  ['Rivaroxaban', 'Xarelto', 'DVT', 2.5, 2.51]
]) {
  const extra = { indication, inrDate: '2026-07-07', today: '2026-07-07' };
  assert.match(review('EU', 'Warfarin', to, product, { ...extra, inr: met }).ruleCode, /_MET$/);
  assert.match(review('EU', 'Warfarin', to, product, { ...extra, inr: fail }).ruleCode, /_NOT_MET$/);
}
console.log(`PASS: ${cases.length} new timing directions, exact and off-boundary plans, product mismatch, renal cutoffs, and four EU indication-specific INR boundary sets.`);
