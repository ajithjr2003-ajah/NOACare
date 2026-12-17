import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeNoacInteractions } from '../src/components/medicationInteractionChecker.js';

const analyze = (medications) => analyzeNoacInteractions({
  anticoagulant: 'apixaban',
  medications,
  regulatoryRegion: 'INDIA',
  indication: 'NVAF'
});

test('India label confirmation retains exactly one evidence reference', () => {
  const result = analyze([]);
  const matches = result.alerts.filter(
    (alert) => alert.code === 'INDIA_LABEL_CONFIRMATION_REQUIRED'
  );

  assert.equal(matches.length, 1, 'Expected exactly one India label alert');

  const alert = matches[0];
  assert.equal(alert.evidenceRefs.length, 1);
  assert.equal(new Set(alert.evidenceRefs.map((item) => item.sourceId)).size, 1);
  assert.deepEqual(alert.evidence, alert.evidenceRefs[0]);
});

test('antiplatelet bleeding alert preserves four distinct evidence sources including the new AF cohort', () => {
  const result = analyze(['aspirin']);
  const matches = result.alerts.filter(
    (alert) => alert.code === 'ANTIPLATELET_BLEEDING_RISK'
  );

  assert.equal(matches.length, 1, 'Expected exactly one aspirin bleeding alert');

  const alert = matches[0];
  const sourceIds = alert.evidenceRefs.map((item) => item.sourceId);

  assert.equal(sourceIds.length, 4);
  assert.ok(sourceIds.includes('IN92-PD-DDI-37930588'));
  assert.equal(new Set(sourceIds).size, 4);
  assert.deepEqual(sourceIds.filter(id=>id!=='IN92-PD-DDI-37930588').sort(), [
    'NOAC-international-drugdruginteractionsofdirectoralanticoagulantsdo-section4potentialdrugdruginteractionwithantiplat',
    'NOAC-international-drugdruginteractionswithdirectoralanticoagulants-concomitantantiplateletagentsandbleedingrisk',
    'NOAC-india-expertrecommendationsontheusageofnonvitaminkanta-expertgrouprecommendationsnoactherapywithconcomi'
  ].sort());
  assert.deepEqual(alert.evidence, alert.evidenceRefs[0]);
});

test('repeated aspirin entries do not duplicate alert evidence references', () => {
  const result = analyze(['aspirin', 'aspirin']);
  const matches = result.alerts.filter(
    (alert) => alert.code === 'ANTIPLATELET_BLEEDING_RISK'
  );

  assert.equal(matches.length, 1, 'Expected duplicate matching alerts to be merged');

  const sourceIds = matches[0].evidenceRefs.map((item) => item.sourceId);
  assert.equal(sourceIds.length, 4);
  assert.ok(sourceIds.includes('IN92-PD-DDI-37930588'));
  assert.equal(new Set(sourceIds).size, 4);
  assert.deepEqual(sourceIds.filter(id=>id!=='IN92-PD-DDI-37930588').sort(), [
    'NOAC-international-drugdruginteractionsofdirectoralanticoagulantsdo-section4potentialdrugdruginteractionwithantiplat',
    'NOAC-international-drugdruginteractionswithdirectoralanticoagulants-concomitantantiplateletagentsandbleedingrisk',
    'NOAC-india-expertrecommendationsontheusageofnonvitaminkanta-expertgrouprecommendationsnoactherapywithconcomi'
  ].sort());
});
