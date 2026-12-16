import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeNoacInteractions } from '../src/components/medicationInteractionChecker.js';
import { classifyInteractionIngredient, ddiSelectorInventory } from '../src/components/interactionKnowledgeBase.js';

const screen = (drug, region, medications) => analyzeNoacInteractions({
  anticoagulant: drug, regulatoryRegion: region, medications, indication: 'NVAF',
  crcl: 64, medicationReconciliationStatus: 'COMPLETE'
});

test('bounded DDI selector denominator matches the auditable catalog', () => {
  assert.equal(ddiSelectorInventory.classCount, 7);
  assert.equal(ddiSelectorInventory.membershipCount, 64);
  assert.equal(ddiSelectorInventory.literalNameCount, 60);
  assert.equal(ddiSelectorInventory.canonicalIdCount, 55);
  assert.equal(ddiSelectorInventory.sharedPharmacodynamicPolicyCount, 4);
  assert.equal(classifyInteractionIngredient('Acetylsalicylic acid').antiplatelets, true);
  assert.equal(classifyInteractionIngredient('Aspirin plus an unverified product').antiplatelets, false);
});

for (const drug of ['apixaban', 'rivaroxaban']) {
  test(`${drug}: possible P-gp mechanism does not clear a missing disposition`, () => {
    const result = screen(drug, 'USA', ['amiodarone']);
    assert.equal(result.screeningStatus, 'INCOMPLETE');
    assert.ok(result.coverageIssues.includes('MEDICINE_NOT_CLASSIFIED'));
    assert.ok(result.alerts.some(alert => alert.code === 'MEDICINE_NOT_CLASSIFIED'));
  });
}

test('category-only unknown medicine preserves its warning and remains incompletely screened', () => {
  const result = screen('apixaban', 'USA', [{ name: 'Not a resolved ingredient', category: 'Antiplatelet' }]);
  assert.equal(result.screeningStatus, 'INCOMPLETE');
  assert.ok(result.alerts.some(alert => alert.code === 'ANTIPLATELET_BLEEDING_RISK'));
  assert.ok(result.alerts.some(alert => alert.code === 'MEDICINE_NOT_CLASSIFIED'));
});

test('an exact regional exception counts as a disposition outside the generic mechanism groups', () => {
  const result = screen('rivaroxaban', 'EU', ['fluconazole']);
  assert.equal(result.screeningStatus, 'COMPLETED');
  assert.equal(result.alerts.length, 1);
  assert.equal(result.alerts[0].code, 'EU_XARELTO_FLUCONAZOLE_EXPOSURE_REVIEW');
  assert.equal(result.alerts[0].severity, 'review');
});

test('edoxaban rifamycin alert distinguishes FDA avoidance, EMA caution and unverified Indian guidance', () => {
  const alerts = ['USA', 'EU', 'INDIA'].map(region => screen('edoxaban', region, ['rifampicin'])
    .alerts.find(alert => alert.code === 'EDOXABAN_PGP_INDUCER'));
  assert.equal(alerts[0].labelDisposition, 'AVOID_COMBINATION');
  assert.match(alerts[0].evidence.url, /dailymed/);
  assert.equal(alerts[1].labelDisposition, 'CAUTION_REVIEW_REQUIRED');
  assert.match(alerts[1].evidence.url, /ema.europa.eu/);
  assert.equal(alerts[2].labelDisposition, undefined);
  assert.equal(alerts[2].evidence.verificationStatus, 'requires_current_document_verification');
  assert.ok(alerts.every(alert => alert.severity === 'high'));
});
