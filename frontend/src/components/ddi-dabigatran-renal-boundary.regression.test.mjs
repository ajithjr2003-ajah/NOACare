import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeNoacInteractions
} from './medicationInteractionChecker.js';

function getAlert(crcl, indication, region = 'USA') {
  const result = analyzeNoacInteractions({
    anticoagulant: 'Dabigatran',
    medications: [{ name: 'dronedarone' }],
    medicationReconciliationStatus: 'COMPLETE',
    crcl,
    indication,
    regulatoryRegion: region
  });

  const alert = result.alerts.find(
    item => item.code === 'DABIGATRAN_PGP_INHIBITOR'
  );

  assert.ok(alert, 'Expected P-gp interaction alert');
  return alert;
}

test('US NVAF CrCl 29 retains severe renal warning', () => {
  const alert = getAlert(29, 'NVAF');
  assert.equal(alert.severity, 'high');
  assert.match(alert.action, /avoid/i);
});

test('US NVAF CrCl 30 triggers explicit boundary review', () => {
  const alert = getAlert(30, 'NVAF');
  assert.equal(alert.severity, 'high');
  assert.match(alert.explanation, /exactly 30/i);
  assert.match(alert.action, /no automatic dose adjustment/i);
});

test('US NVAF CrCl 31 retains named-inhibitor pathway', () => {
  const alert = getAlert(31, 'NVAF');
  assert.equal(alert.severity, 'high');
  assert.match(alert.explanation, /75 mg twice-daily/i);
});

test('US NVAF CrCl 50 retains upper interaction boundary', () => {
  const alert = getAlert(50, 'NVAF');
  assert.equal(alert.severity, 'high');
  assert.match(alert.explanation, /75 mg twice-daily/i);
});

test('US NVAF CrCl 51 does not trigger reduction pathway', () => {
  const alert = getAlert(51, 'NVAF');
  assert.equal(alert.severity, 'warning');
  assert.doesNotMatch(alert.explanation, /75 mg twice-daily/i);
});

test('US VTE CrCl 25 retains VTE-specific avoidance', () => {
  const alert = getAlert(25, 'DVT');
  assert.equal(alert.severity, 'high');
  assert.match(alert.explanation, /DVT\/PE/i);
  assert.match(alert.action, /avoid/i);
});

test('US VTE CrCl 30 retains VTE-specific avoidance', () => {
  const alert = getAlert(30, 'DVT');
  assert.equal(alert.severity, 'high');
  assert.match(alert.explanation, /DVT\/PE/i);
  assert.doesNotMatch(alert.explanation, /75 mg twice-daily/i);
});

test('US VTE CrCl 49 retains P-gp restriction', () => {
  const alert = getAlert(49, 'DVT');
  assert.equal(alert.severity, 'high');
  assert.match(alert.explanation, /below 50/i);
});

test('US VTE CrCl 50 retains general interaction review', () => {
  const alert = getAlert(50, 'DVT');
  assert.equal(alert.severity, 'warning');
  assert.doesNotMatch(alert.explanation, /75 mg twice-daily/i);
});

test('EU retains separate regional interaction instructions', () => {
  const alert = getAlert(30, 'NVAF', 'EU');
  assert.equal(alert.severity, 'block');
  assert.equal(alert.labelDisposition, 'CONTRAINDICATED');
  assert.match(alert.explanation, /EU product information/i);
  assert.doesNotMatch(alert.explanation, /exactly 30/i);
});

test('India does not inherit US renal boundary instructions', () => {
  const alert = getAlert(30, 'NVAF', 'INDIA');
  assert.match(alert.explanation, /Indian brand insert/i);
  assert.doesNotMatch(alert.explanation, /exactly 30/i);
  assert.doesNotMatch(alert.explanation, /75 mg twice-daily/i);
});

test('Unsupported indication does not inherit NVAF pathway', () => {
  const alert = getAlert(30, 'LVT');
  assert.equal(alert.severity, 'review');
  assert.match(alert.explanation, /cannot be transferred/i);
  assert.doesNotMatch(alert.explanation, /75 mg twice-daily/i);
});