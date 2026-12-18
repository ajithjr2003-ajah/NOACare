import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeNoacInteractions } from '../src/components/medicationInteractionChecker.js';

const check = (anticoagulant, regulatoryRegion, indication, profile, name = 'rifampicin', routeConfirmed = true) =>
  analyzeNoacInteractions({
    anticoagulant, regulatoryRegion, indication, crcl: 80, medicationReconciliationStatus: 'COMPLETE',
    indiaProduct: profile && { currentLabelAndAuthorizationConfirmed: true, profile },
    medications: [{ name, route: 'Oral', routeConfirmed }]
  }).alerts.find(alert => alert.code.endsWith('STRONG_DUAL_INDUCER') || alert.code === 'DABIGATRAN_PGP_INHIBITOR');

for (const [drug, market, profile, expected] of [
  ['apixaban', 'USA', undefined, 'AVOID_COMBINATION'],
  ['rivaroxaban', 'USA', undefined, 'AVOID_COMBINATION'],
  ['apixaban', 'EU', undefined, 'CAUTION_REVIEW_REQUIRED'],
  ['rivaroxaban', 'EU', undefined, 'AVOID_UNLESS_CLOSE_OBSERVATION'],
  ['apixaban', 'INDIA', 'PFIZER_INDIA_PI', 'CAUTION_REVIEW_REQUIRED'],
  ['rivaroxaban', 'INDIA', 'RIVAXA', 'AVOID_UNLESS_CLOSE_OBSERVATION']
]) {
  test(`${market} ${drug} reports its applicable oral inducer instruction and maintains a high safety alert`, () => {
    const alert = check(drug, market, 'NVAF', profile);
    assert.equal(alert.labelDisposition, expected);
    assert.equal(alert.severity, 'high');
    assert.equal(alert.evidence.verificationStatus, 'primary_label_checked');
    assert.equal(check(drug, market, 'NVAF', profile, 'rifampicin', false).labelDisposition, undefined);
  });
}

test('EU Eliquis highlights active VTE treatment restrictions without assuming phase', () => {
  const alert = check('apixaban', 'EU', 'DVT_PE');
  assert.equal(alert.labelDisposition, undefined);
  assert.match(alert.explanation, /should not be used for active DVT\/PE treatment/);
  assert.match(alert.explanation, /Verify the indication and phase/);
});

test('Indian product not confirmed has no product-specific inducer disposition', () => {
  assert.equal(check('apixaban', 'INDIA', 'NVAF').labelDisposition, undefined);
});

test('EU oral tacrolimus with Pradaxa is not recommended and retains high-severity review', () => {
  const alert = check('dabigatran', 'EU', 'NVAF', undefined, 'tacrolimus');
  assert.equal(alert.labelDisposition, 'NOT_RECOMMENDED');
  assert.equal(alert.severity, 'high');
  assert.equal(alert.evidence.section, '4.5, Table 8');
  assert.equal(check('dabigatran', 'EU', 'NVAF', undefined, 'tacrolimus', false).labelDisposition, undefined);
  assert.equal(check('dabigatran', 'USA', 'NVAF', undefined, 'tacrolimus').labelDisposition, undefined);
});

test('EMA Eliquis distinguishes named oral dual inhibitors from uncertain exposure', () => {
  for (const name of ['ketoconazole', 'itraconazole', 'voriconazole', 'posaconazole', 'ritonavir', 'cobicistat']) {
    const screen = (regulatoryRegion, route, routeConfirmed) => analyzeNoacInteractions({
      anticoagulant: 'apixaban', regulatoryRegion, indication: 'NVAF', crcl: 80,
      medicationReconciliationStatus: 'COMPLETE', anticoagulantDose: '5 mg', anticoagulantFrequency: 'Twice daily',
      medications: [{ name, route, routeConfirmed }]
    }).alerts.find(alert => alert.code === 'APIXABAN_STRONG_DUAL_INHIBITOR');
    const oral = screen('EU', 'Oral', true);
    assert.equal(oral.severity, 'high');
    assert.equal(oral.labelDisposition, name === 'cobicistat' ? undefined : 'NOT_RECOMMENDED');
    if (name !== 'cobicistat') assert.equal(oral.evidence.verificationStatus, 'primary_label_checked');
    assert.equal(screen('EU', 'Oral', false).labelDisposition, undefined);
    assert.equal(screen('EU', 'Topical', true).labelDisposition, undefined);
    assert.notEqual(screen('USA', 'Oral', true).labelDisposition, 'NOT_RECOMMENDED');
  }
});

test('US Xarelto systemic erythromycin restriction respects exact CrCl and confirmation boundaries', () => {
  const check = (crcl, routeConfirmed = true, regulatoryRegion = 'USA') => analyzeNoacInteractions({
    anticoagulant: 'rivaroxaban', regulatoryRegion, indication: 'NVAF', crcl,
    medicationReconciliationStatus: 'COMPLETE', medications: [{ name: 'erythromycin', route: 'oral', routeConfirmed }]
  }).alerts.find(alert => alert.code === 'RIVAROXABAN_MODERATE_INHIBITOR_RENAL');

  for (const crcl of [15, 79.999]) {
    assert.equal(check(crcl).labelDisposition, 'AVOID_UNLESS_BENEFIT_JUSTIFIES_RISK');
    assert.equal(check(crcl).evidence.verificationStatus, 'primary_label_checked');
  }
  for (const crcl of [14.999, 80]) assert.equal(check(crcl), undefined);
  assert.equal(check(30, false).labelDisposition, undefined);
  assert.equal(check(undefined).severity, 'high');
  assert.equal(check(undefined).labelDisposition, undefined);
  assert.equal(check(30, true, 'EU'), undefined);
});

test('EMA Xarelto identifies named systemic dual inhibitors and preserves review for uncertain exposure', () => {
  const screen = (name, route, routeConfirmed, regulatoryRegion = 'EU') => analyzeNoacInteractions({
    anticoagulant: 'rivaroxaban', regulatoryRegion, indication: 'NVAF', crcl: 80,
    medicationReconciliationStatus: 'COMPLETE', medications: [{ name, route, routeConfirmed }]
  }).alerts.find(alert => alert.code === 'RIVAROXABAN_STRONG_DUAL_INHIBITOR');
  for (const name of ['ketoconazole', 'itraconazole', 'voriconazole', 'posaconazole', 'ritonavir']) {
    const oral = screen(name, 'oral', true);
    assert.equal(oral.labelDisposition, 'NOT_RECOMMENDED');
    assert.equal(oral.severity, 'high');
    assert.equal(oral.evidence.verificationStatus, 'primary_label_checked');
    assert.equal(screen(name, 'oral', false).labelDisposition, undefined);
    assert.equal(screen(name, 'topical', true).labelDisposition, undefined);
    assert.equal(screen(name, 'oral', true, 'USA').labelDisposition, undefined);
  }
});
