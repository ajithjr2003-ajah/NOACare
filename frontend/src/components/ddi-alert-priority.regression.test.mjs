import test from 'node:test';
import assert from 'node:assert/strict';

import {
  mergeNoacAlerts,
  analyzeNoacInteractions
} from './medicationInteractionChecker.js';

const weaker = {
  severity: 'warning',
  medicine: 'ketoconazole',
  code: 'PGP_INHIBITOR',
  title: 'Interaction review',
  explanation: 'Lower priority message',
  action: 'Review interaction',
  evidence: {
    sourceId: 'synthetic-test-a',
    region: 'USA',
    documentTitle: 'Synthetic test source A'
  }
};

const stronger = {
  severity: 'block',
  medicine: 'ketoconazole',
  code: 'STRONG_PGP_INHIBITOR',
  title: 'Higher priority interaction',
  explanation: 'Higher priority message',
  action: 'Higher priority review',
  evidence: {
    sourceId: 'synthetic-test-b',
    region: 'USA',
    documentTitle: 'Synthetic test source B'
  }
};

test('Merged alert displays stronger clinical severity', () => {
  const result = mergeNoacAlerts([weaker], [stronger]);

  assert.equal(result.length, 1);
  assert.equal(result[0].clinicalSeverity, 'BLOCK');
  assert.equal(result[0].severity, 'high');
});

test('Merged alert retains stronger management message', () => {
  const result = mergeNoacAlerts([weaker], [stronger]);

  assert.equal(result[0].title, stronger.title);
  assert.equal(result[0].explanation, stronger.explanation);
  assert.equal(result[0].action, stronger.action);
  assert.equal(result[0].code, stronger.code);
});

test('Weaker alert cannot overwrite stronger alert', () => {
  const result = mergeNoacAlerts([stronger], [weaker]);

  assert.equal(result[0].clinicalSeverity, 'BLOCK');
  assert.equal(result[0].action, stronger.action);
});

test('Both original alerts and evidence are preserved', () => {
  const result = mergeNoacAlerts([weaker], [stronger]);

  assert.equal(result[0].sources.length, 2);
  assert.equal(result[0].evidenceRefs.length, 2);
});

test('Concomitant aspirin triggers configured screening for all four NOACs', () => {
  for (const anticoagulant of [
    'Apixaban',
    'Rivaroxaban',
    'Dabigatran',
    'Edoxaban'
  ]) {
    const result = analyzeNoacInteractions({
      anticoagulant,
      medications: ['aspirin'],
      medicationReconciliationStatus: 'COMPLETE',
      regulatoryRegion: 'USA',
      indication: 'NVAF',
      crcl: 75
    });

    assert.ok(
      result.alerts.some(
        alert => alert.code === 'ANTIPLATELET_BLEEDING_RISK'
      ),
      `Expected aspirin alert for ${anticoagulant}`
    );
  }
});

test('Unclassified medicine cannot imply interaction safety', () => {
  const result = analyzeNoacInteractions({
    anticoagulant: 'Apixaban',
    medications: ['synthetic-unknown-medicine'],
    medicationReconciliationStatus: 'COMPLETE',
    regulatoryRegion: 'USA',
    indication: 'NVAF',
    crcl: 75
  });

  assert.equal(result.coverageIncomplete, true);
  assert.equal(result.screeningCompleted, false);
});