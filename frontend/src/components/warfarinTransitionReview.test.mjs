import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';
import { resolveSwitchingSourceProfile } from './switchingSourceProfileGate.js';
import { integrateSwitchingReview } from './integratedSwitchingReview.js';

const defaults = { region: 'EU', currentAnticoagulant: 'Dabigatran', newAnticoagulant: 'Warfarin',
  indication: 'NVAF', age: 65, productName: 'Pradaxa', productPresentation: '150 mg capsule',
  productIdentityVerified: true, sourceRevisionVerified: true, indicationMappingVerified: true,
  switchDate: '2026-07-07', switchTime: '08:00', lastDoseDate: '2026-07-06', lastDoseTime: '20:00',
  now: '2026-07-07T10:00:00', crcl: 50 };
const renalPlan = { confirmed: true, stopAt: '2026-07-10T08:00', followupAt: '2026-07-12T08:00' };
const matched = 'REVIEW_REQUIRED';
const blocked = 'BLOCK_AND_CLINICIAN_REVIEW';
const held = 'MANUAL_REVIEW_REQUIRED';
function evaluate(input, plan) {
  const fields = { ...defaults, ...input };
  const sourceProfile = resolveSwitchingSourceProfile(fields);
  const result = evaluateAnticoagulantSwitch({ ...fields, sourceProfile, warfarinPlan: plan });
  assert.equal(result.startTime, undefined);
  assert.equal(result.dose, undefined);
  return { result, sourceProfile };
}
const status = (input, plan) => evaluate(input, plan).result.status;

test('Clock changes hold bridge timestamps and scheduled source intervals for offset verification', () => {
  const originalTimezone = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    const fields = { region: 'USA', currentAnticoagulant: 'Edoxaban', productName: 'Savaysa',
      productPresentation: '60 mg tablet', now: '2026-11-01T00:15:00',
      lastDoseDate: '2026-10-31', lastDoseTime: '00:30', switchDate: '2026-11-01', switchTime: '00:30' };
    const plan = { confirmed: true, nextAt: '2026-11-01T00:30', bridgeAt: '2026-11-01T00:30' };
    assert.equal(status(fields, plan), held);

    const injectable = { ...defaults, ...fields, newAnticoagulant: 'UFH',
      switchTime: '09:00', confirmedSourceSchedule: true, nextDoseDate: '2026-11-01', nextDoseTime: '09:00' };
    const sourceProfile = resolveSwitchingSourceProfile(injectable);
    const result = evaluateAnticoagulantSwitch({ ...injectable, sourceProfile });
    assert.equal(result.status, held);
    assert.match(result.title, /clock change/i);
  } finally {
    if (originalTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimezone;
  }
});

test('Ambiguous or nonexistent reference clock values cannot verify an assessment', () => {
  const originalTimezone = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    const fields = { region: 'USA', currentAnticoagulant: 'Edoxaban', productName: 'Savaysa',
      productPresentation: '60 mg tablet', lastDoseDate: '2026-10-31', lastDoseTime: '12:00',
      switchDate: '2026-11-01', switchTime: '12:00' };
    const plan = { confirmed: true, nextAt: '2026-11-01T12:00', bridgeAt: '2026-11-01T12:00' };
    assert.equal(status({ ...fields, now: '2026-11-01T01:30:00' }, plan), held);
    assert.equal(status({ ...fields, now: '2026-11-01T08:30:00.123Z' }, plan), held);
    assert.equal(status({ ...fields, now: '2026-10-32T12:00:00Z' }, plan), held);
    for (const now of ['2026-11-01T01:30:00', '2026-03-08T02:30:00', '2026-02-30T12:00:00Z', true, '2026-02-28']) {
      const result = evaluateAnticoagulantSwitch({ ...defaults, now, region: 'USA',
        currentAnticoagulant: 'Warfarin', newAnticoagulant: 'Apixaban' });
      assert.equal(result.status, held);
      assert.equal(result.title, 'Invalid reference date/time');
    }
    const afterChange = { ...fields, lastDoseDate: '2026-11-02', switchDate: '2026-11-03' };
    const laterPlan = { ...plan, nextAt: '2026-11-03T12:00', bridgeAt: '2026-11-03T12:00' };
    assert.equal(status({ ...afterChange, now: '2026-11-03T08:30:00-05:00' }, laterPlan), matched);
    assert.equal(status({ ...afterChange, now: '2026-11-03T17:00:00.001Z' }, laterPlan), held);
    process.env.TZ = 'Australia/Lord_Howe';
    for (const now of ['2026-04-05T01:45:00', '2026-10-04T02:15:00']) {
      const result = evaluateAnticoagulantSwitch({ ...defaults, now, region: 'USA',
        currentAnticoagulant: 'Warfarin', newAnticoagulant: 'Apixaban' });
      assert.equal(result.title, 'Invalid reference date/time');
    }
  } finally {
    if (originalTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimezone;
  }
});
test('EU Pradaxa: renal boundary, exact overlap, and delayed INR', () => {
  assert.equal(status({}, renalPlan), matched);
  assert.equal(status({ crcl: 49.99 }, renalPlan), blocked);
  assert.equal(status({ crcl: 30 }, { ...renalPlan, stopAt: '2026-07-09T08:00' }), matched);
  assert.equal(status({ crcl: 29.99 }, renalPlan), held);
  assert.equal(status({}, { ...renalPlan, followupAt: '2026-07-12T07:59' }), blocked);
  assert.equal(status({}, { ...renalPlan, confirmed: false }), held);
  assert.equal(status({ productName: 'Prazaxa' }, renalPlan), held);
});
test('US Pradaxa: ambiguous printed boundaries hold; 1, 2 and 3 day paths', () => {
  const us = { region: 'USA' };
  for (const crcl of [30, 50, 14.99]) assert.equal(status({ ...us, crcl }, renalPlan), held);
  assert.equal(status({ ...us, crcl: 50.01 }, renalPlan), matched);
  assert.equal(status({ ...us, crcl: 49.99 }, { ...renalPlan, stopAt: '2026-07-09T08:00' }), matched);
  assert.equal(status({ ...us, crcl: 15 }, { ...renalPlan, stopAt: '2026-07-08T08:00' }), matched);
});
for (const [currentAnticoagulant, productName, productPresentation] of [
  ['Apixaban', 'Eliquis', '5 mg tablet'], ['Rivaroxaban', 'Xarelto', '20 mg tablet'], ['Edoxaban', 'Savaysa', '60 mg tablet']
]) test(`US ${productName} evaluates submitted bridge and warfarin start only`, () => {
  const fields = { region: 'USA', currentAnticoagulant, productName, productPresentation, switchTime: '20:00' };
  const plan = { confirmed: true, nextAt: '2026-07-07T20:00', bridgeAt: '2026-07-07T20:00' };
  assert.equal(status(fields, plan), matched);
  assert.equal(status(fields, { ...plan, bridgeAt: '2026-07-07T19:59' }), blocked);
  const { result, sourceProfile } = evaluate(fields, plan);
  const integrated = integrateSwitchingReview({ switching: result, target: 'Warfarin', assessedDrug: currentAnticoagulant,
    currentAnticoagulant, region: 'USA', sourceProfile, indication: 'NVAF' });
  assert.equal(integrated.status, held);
  assert.equal(integrated.actionable, false);
});
for (const region of ['EU', 'INDIA']) test(`${region} Eliquis: pre-dose INR and minimum two days`, () => {
  const fields = { region, currentAnticoagulant: 'Apixaban', productName: 'Eliquis', productPresentation: '5 mg tablet',
    switchDate: '2026-07-05', switchTime: '08:00', lastDoseDate: '2026-07-06', lastDoseTime: '21:00' };
  const plan = { confirmed: true, nextAt: '2026-07-07T11:00', stopAt: '2026-07-07T11:00', inrAt: '2026-07-07T08:00', inr: '2' };
  assert.equal(status(fields, plan), matched);
  assert.equal(status(fields, { ...plan, inrAt: '2026-07-07T07:59' }), blocked);
  assert.equal(status(fields, { ...plan, inr: '1.99' }), blocked);
  assert.equal(status(fields, { ...plan, inrAt: '2026-07-07T11:00' }), held);
});
test('EU adult Xarelto: INR 2 and sample at least 24 hours since last dose, before next', () => {
  const fields = { currentAnticoagulant: 'Rivaroxaban', productName: 'Xarelto', productPresentation: '20 mg tablet',
    switchDate: '2026-07-04', lastDoseTime: '08:00' };
  const plan = { confirmed: true, nextAt: '2026-07-07T11:00', stopAt: '2026-07-07T11:00', inrAt: '2026-07-07T08:00',
    inr: '2', followupAt: '2026-07-08T08:00' };
  assert.equal(status(fields, plan), matched);
  assert.equal(status(fields, { ...plan, inrAt: '2026-07-07T07:59' }), blocked);
  assert.equal(status(fields, { ...plan, inr: '1.99' }), blocked);
});

test('EU Lixiana parenteral bridge timing and label-specific INR monitoring reference', () => {
  const fields = { currentAnticoagulant: 'Edoxaban', productName: 'Lixiana', productPresentation: '60 mg tablet', switchTime: '20:00' };
  const plan = { confirmed: true, nextAt: '2026-07-07T20:00', bridgeAt: '2026-07-07T20:00' };
  const { result } = evaluate(fields, plan);
  assert.equal(result.status, matched);
  assert.match(result.action, /stable INR of at least 2.0/);
  assert.equal(status(fields, { ...plan, confirmed: false }), held);
});

test('US Eliquis bridge cessation checks the clinician-authored range and reliable INR', () => {
  const fields = { region: 'USA', currentAnticoagulant: 'Apixaban', productName: 'Eliquis',
    productPresentation: '5 mg tablet', switchDate: '2026-07-03', switchTime: '20:00',
    lastDoseDate: '2026-07-03', lastDoseTime: '08:00' };
  const plan = { confirmed: true, bridgeCheckpoint: 'cessation', nextAt: '2026-07-03T20:00',
    bridgeAt: '2026-07-03T20:00', inrAt: '2026-07-07T08:00', stopAt: '2026-07-07T12:00',
    followupAt: '2026-07-08T08:00', inr: '2.5', bridgeInrMinimum: '2.5', bridgeInrMaximum: '3.5',
    bridgeInrReliable: true, bridgeMonitoringVerified: true };
  const { result, sourceProfile } = evaluate(fields, plan);
  assert.equal(result.status, matched);
  assert.equal(result.actionable, false);
  assert.equal(result.requiresClinicianApproval, true);
  assert.equal(status(fields, { ...plan, inr: '3.5' }), matched);
  for (const change of [{ inr: '2.49' }, { inr: '3.51' }, { bridgeAt: '2026-07-03T19:59' }]) {
    assert.equal(status(fields, { ...plan, ...change }), blocked);
  }
  for (const change of [{ bridgeInrReliable: false }, { bridgeInrMinimum: undefined },
    { bridgeInrMaximum: '2.49' }, { bridgeMonitoringVerified: false }, { inrAt: plan.bridgeAt }]) {
    assert.equal(status(fields, { ...plan, ...change }), held);
  }
  const integrated = integrateSwitchingReview({ switching: result, target: 'Warfarin', assessedDrug: 'Apixaban',
    currentAnticoagulant: 'Apixaban', region: 'USA', sourceProfile, indication: 'NVAF' });
  assert.equal(integrated.status, held);
  assert.equal(integrated.actionable, false);
});

for (const [region, productName] of [['USA', 'Savaysa'], ['EU', 'Lixiana']]) {
  test(`${region} ${productName} bridge cessation requires stable INR and verified clinical chronology`, () => {
    const fields = { region, currentAnticoagulant: 'Edoxaban', productName, productPresentation: '60 mg tablet',
      switchDate: '2026-07-03', switchTime: '20:00', lastDoseDate: '2026-07-02', lastDoseTime: '20:00' };
    const plan = { confirmed: true, edoxabanOption: 'parenteral', bridgeCheckpoint: 'cessation',
      nextAt: '2026-07-03T20:00', bridgeAt: '2026-07-03T20:00', inrAt: '2026-07-07T08:00',
      stopAt: '2026-07-07T12:00', followupAt: '2026-07-08T08:00', inr: '2.0',
      bridgeStableInr: true, bridgeMonitoringVerified: true };
    const { result, sourceProfile } = evaluate(fields, plan);
    assert.equal(result.status, matched);
    assert.equal(result.actionable, false);
    assert.equal(result.requiresClinicianApproval, true);
    assert.match(result.action, /continued INR monitoring/);
    const integrated = integrateSwitchingReview({ switching: result, target: 'Warfarin', assessedDrug: 'Edoxaban',
      currentAnticoagulant: 'Edoxaban', region, sourceProfile, indication: 'NVAF' });
    assert.equal(integrated.status, held);
    assert.equal(integrated.actionable, false);
    for (const change of [{ inr: '1.99' }, { bridgeStableInr: false }, { bridgeAt: '2026-07-03T19:59' }]) {
      assert.equal(status(fields, { ...plan, ...change }), blocked);
    }
    for (const change of [{ bridgeStableInr: undefined }, { bridgeMonitoringVerified: false },
      { inrAt: '2026-07-03T20:00' }, { inrAt: '2026-07-07T10:01' }, { followupAt: '2026-07-07T12:00' },
      { stopAt: '2026-07-07T09:59' }]) {
      assert.equal(status(fields, { ...plan, ...change }), held);
    }
  });
}

test('New labeled injectable directions respect submitted dosing and infusion chronology', () => {
  for (const [region, currentAnticoagulant, newAnticoagulant, productName, productPresentation, time, miss] of [
    ['USA', 'LMWH', 'Dabigatran', 'Pradaxa', '150 mg capsule', '10:00', '12:01'],
    ['EU', 'Rivaroxaban', 'UFH', 'Xarelto', '20 mg tablet', '12:00', '12:01'],
    ['EU', 'Rivaroxaban', 'LMWH', 'Xarelto', '20 mg tablet', '12:00', '12:01'],
    ['EU', 'Edoxaban', 'UFH', 'Lixiana', '60 mg tablet', '12:00', '12:01'],
    ['EU', 'Edoxaban', 'LMWH', 'Lixiana', '60 mg tablet', '12:00', '12:01'],
    ['EU', 'Fondaparinux', 'Edoxaban', 'Lixiana', '60 mg tablet', '12:00', '12:01']
  ]) {
    const fields = { region, currentAnticoagulant, newAnticoagulant, productName, productPresentation,
      nextDoseDate: '2026-07-07', nextDoseTime: '12:00', confirmedSourceSchedule: true };
    assert.equal(status({ ...fields, switchTime: time }), matched, region + currentAnticoagulant + newAnticoagulant);
    assert.equal(status({ ...fields, switchTime: miss }), blocked);
    assert.equal(status({ ...fields, switchTime: time, confirmedSourceSchedule: false }), held);
  }
  const fromInfusion = { region: 'USA', currentAnticoagulant: 'UFH', newAnticoagulant: 'Dabigatran',
    lastDoseDate: '2026-07-07', lastDoseTime: '12:00', ufhInfusionStopConfirmed: true };
  assert.equal(status({ ...fromInfusion, switchTime: '12:00' }), matched);
  assert.equal(status({ ...fromInfusion, switchTime: '12:01' }), blocked);
});

test('edoxaban oral overlap checks the submitted regimen and jurisdiction-specific stop criteria', () => {
  const eu = { currentAnticoagulant: 'Edoxaban', productName: 'Lixiana', productPresentation: '60 mg tablet' };
  const us = { ...eu, region: 'USA', productName: 'Savaysa' };
  const plan = { confirmed: true, edoxabanOption: 'oral', currentEdoxabanDose: '60 mg', overlapDose: 30,
    overlapAt: '2026-07-07T08:00', overlapOnceDaily: true, monitoringVerified: true, vkaLoadingPlanned: false };
  assert.equal(status(eu, plan), matched);
  assert.equal(status(us, { ...plan, currentEdoxabanDose: '30 mg', overlapDose: 15 }), matched);
  assert.equal(status(eu, { ...plan, overlapDose: 15 }), blocked);
  assert.equal(status(eu, { ...plan, vkaLoadingPlanned: true }), blocked);
  assert.equal(status(us, { ...plan, monitoringVerified: false }), held);
  const stopping = { ...plan, stopAt: '2026-07-08T08:00', nextAt: '2026-07-08T08:00', inrAt: '2026-07-08T07:55', inr: 2 };
  const time = { now: '2026-07-08T07:59:00', lastDoseDate: '2026-07-07', lastDoseTime: '08:00' };
  assert.equal(status({ ...eu, ...time }, stopping), matched);
  assert.equal(status({ ...eu, ...time }, { ...stopping, inr: 1.99 }), blocked);
  assert.equal(status({ ...us, ...time }, stopping), held);
  assert.equal(status({ ...us, ...time }, { ...stopping, stableInr: true }), matched);
  assert.equal(status({ ...us, ...time }, { ...stopping, stableInr: false }), blocked);
});

test('US Savaysa to UFH and LMWH checks the original scheduled dose time', () => {
  for (const target of ['UFH', 'LMWH']) {
    const input = { region: 'USA', currentAnticoagulant: 'Edoxaban', newAnticoagulant: target, productName: 'Savaysa',
      productPresentation: '60 mg tablet', nextDoseDate: '2026-07-07', nextDoseTime: '12:00', confirmedSourceSchedule: true };
    assert.equal(status({ ...input, switchTime: '12:00' }), matched);
    assert.equal(status({ ...input, switchTime: '11:59' }), blocked);
  }
});

test('India Rivaxa brand gate and INR direction use the Indian insert', () => {
  const input = { region: 'INDIA', currentAnticoagulant: 'Warfarin', newAnticoagulant: 'Rivaroxaban', productName: 'Rivaxa',
    productPresentation: '20 mg tablet', inrDate: '2026-07-07', switchTime: '20:00', indication: 'DVT' };
  assert.equal(status({ ...input, inr: 2.5 }), matched);
  assert.equal(status({ ...input, inr: 2.51 }), blocked);
  assert.equal(status({ ...input, inr: 2, indication: 'NVAF' }), held);
  assert.equal(status({ ...input, inr: 2, productName: 'Xarelto' }), held);
  const outbound = { ...input, currentAnticoagulant: 'Rivaroxaban', newAnticoagulant: 'Warfarin', switchDate: '2026-07-04',
    lastDoseTime: '08:00' };
  const plan = { confirmed: true, nextAt: '2026-07-07T11:00', stopAt: '2026-07-07T11:00', inrAt: '2026-07-07T08:00',
    inr: '2', followupAt: '2026-07-08T08:00' };
  assert.equal(status(outbound, plan), matched);
  assert.equal(status(outbound, { ...plan, inr: '1.99' }), blocked);
});

test('India Rivaxa injectable directions check clinician-entered schedules', () => {
  const base = { region: 'INDIA', productName: 'Rivaxa', productPresentation: '20 mg tablet',
    nextDoseDate: '2026-07-07', nextDoseTime: '12:00', confirmedSourceSchedule: true };
  for (const target of ['LMWH', 'UFH']) {
    const fields = { ...base, currentAnticoagulant: 'Rivaroxaban', newAnticoagulant: target };
    assert.equal(status({ ...fields, switchTime: '12:00' }), matched);
    assert.equal(status({ ...fields, switchTime: '12:01' }), blocked);
  }
  const lmwh = { ...base, currentAnticoagulant: 'LMWH', newAnticoagulant: 'Rivaroxaban' };
  assert.equal(status({ ...lmwh, switchTime: '10:00' }), matched);
  assert.equal(status({ ...lmwh, switchTime: '09:59' }), held);
  const ufh = { ...lmwh, currentAnticoagulant: 'UFH', lastDoseDate: '2026-07-07', lastDoseTime: '12:00', ufhInfusionStopConfirmed: true };
  assert.equal(status({ ...ufh, switchTime: '12:00' }), matched);
  assert.equal(status({ ...ufh, switchTime: '12:01' }), blocked);
});

test('Eliquis to UFH schedules are product-specific and remain partial in all three regions', () => {
  for (const region of ['USA', 'EU', 'INDIA']) {
    const fields = { region, currentAnticoagulant: 'Apixaban', newAnticoagulant: 'UFH', productName: 'Eliquis',
      productPresentation: '5 mg tablet', nextDoseDate: '2026-07-07', nextDoseTime: '12:00', confirmedSourceSchedule: true };
    const { result, sourceProfile } = evaluate({ ...fields, switchTime: '12:00' });
    assert.equal(result.status, matched);
    assert.equal(status({ ...fields, switchTime: '12:01' }), blocked);
    assert.equal(status({ ...fields, productName: 'Unknown', switchTime: '12:00' }), held);
    assert.equal(integrateSwitchingReview({ switching: result, target: 'UFH', assessedDrug: 'Apixaban',
      currentAnticoagulant: 'Apixaban', region, sourceProfile, indication: 'NVAF' }).status, held);
  }
});
