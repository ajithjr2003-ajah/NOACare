import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';

const screen = overrides => analyzeNoacInteractions({
  anticoagulant: 'Apixaban', medications: [{ name: 'ketoconazole', route: 'Oral', routeConfirmed: true }],
  indication: 'NVAF', regulatoryRegion: 'USA', medicationReconciliationStatus: 'COMPLETE',
  anticoagulantDose: '2.5 mg', anticoagulantFrequency: 'Twice daily', ...overrides
}).alerts.find(item => item.code === 'APIXABAN_STRONG_DUAL_INHIBITOR');

test('US oral inhibitor and exact 2.5 mg BID gives the FDA avoid disposition', () => {
  const result = screen();
  assert.equal(result.severity, 'block');
  assert.equal(result.labelDisposition, 'AVOID_COMBINATION');
  assert.equal(result.evidence.verificationStatus, 'primary_label_checked');
  assert.equal(result.evidence.version, '2026-06');
  assert.equal(result.recommendedDose, undefined);
});

test('5 mg and 10 mg BID identify dose-reduction review without a calculated dose order', () => {
  for (const dose of ['5 mg', '10 mg']) {
    const result = screen({ anticoagulantDose: dose });
    assert.equal(result.severity, 'high');
    assert.equal(result.labelDisposition, 'REVIEW_LABEL_DOSE_REDUCTION');
    assert.equal(result.recommendedDose, undefined);
  }
});

test('unknown, nonoral, or ambiguous inputs keep high review without personalizing the US instruction', () => {
  for (const override of [
    { anticoagulantDose: '2.5/5 mg' }, { anticoagulantDose: '5 mg then 2.5 mg' },
    { anticoagulantDose: '5' }, { anticoagulantFrequency: 'Once daily' },
    { medications: [{ name: 'ketoconazole' }] },
    { medications: [{ name: 'ketoconazole', route: 'Oral' }] },
    { medications: [{ name: 'ketoconazole', route: 'Topical' }] },
    { regulatoryRegion: 'India' }
  ]) {
    const result = screen(override);
    assert.equal(result.labelDisposition, undefined);
    assert.equal(result.severity, 'high');
  }
});

test('a confirmed oral entry preserves the stricter disposition despite a duplicate unconfirmed row', () => {
  const result = screen({
    medications: [
      { name: 'ketoconazole', route: 'Oral' },
      { name: 'ketoconazole', route: 'Oral', routeConfirmed: true }
    ]
  });
  assert.equal(result.severity, 'block');
  assert.equal(result.labelDisposition, 'AVOID_COMBINATION');
});
