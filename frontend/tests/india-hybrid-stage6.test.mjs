import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HYBRID_ENGINE_VERSION,
  MISSING_EVIDENCE_REQUESTS,
  getExecutableRuleSpecifications,
  generateEvidenceRuleImpactReport,
} from '../src/clinicalRules/indiaHybridEvidenceRegistry.mjs';
import { INDIA_BRAND_REGISTRY, findBrandEntryByAlias } from '../src/clinicalRules/indiaBrandRegistry.mjs';
import { evaluateAllIndiaHybridNoacs } from '../src/components/indiaHybridAdaptiveEngine.mjs';
import { validateSingleCardConsistency } from '../src/components/indiaClinicalConsistencyValidator.mjs';
import { getIndiaSwitchingCoverageMatrix } from '../src/components/indiaHybridSwitching.mjs';
import { getIndiaDdiCatalogSummary } from '../src/components/indiaHybridDdiRegistry.mjs';

function cleanBase(overrides = {}) {
  return {
    regulatoryRegion: 'India',
    patient: { age: 68, sex: 'male', height: 170, weight: 75, creatinine: '1.0', liverStatus: 'Normal' },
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
    laboratoryVitals: { serumCreatinine: '1.0', crcl: 75, activeBleeding: 'No' },
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' },
    ...overrides,
  };
}

test('Stage 6 version, executable rule specs, impact report & exact missing-evidence requests verify cleanly', () => {
  assert.equal(HYBRID_ENGINE_VERSION, '2.3.0-india-hybrid-stage6');
  const specs = getExecutableRuleSpecifications();
  assert.equal(specs.length, 13);
  for (const s of specs) {
    assert.ok(s.ruleId && s.ingredient && s.productApplicability && s.region === 'INDIA');
    assert.ok(s.indication && s.treatmentPhase && s.numericalDose && s.frequency && s.evidenceReferences);
    assert.equal(s.clinicalReviewStatus, 'CLINICAL_REVIEW_PENDING' in s ? s.clinicalReviewStatus : 'CLINICAL_RELEASE_REVIEW_PENDING');
  }

  const impact = generateEvidenceRuleImpactReport();
  assert.ok(impact.auditedDocumentCount >= 9);
  assert.ok(impact.impactedMappings.every((m) => m.requiresClinicalApprovalBeforeActivation === true));
  assert.equal(MISSING_EVIDENCE_REQUESTS.length, 3);
  assert.equal(MISSING_EVIDENCE_REQUESTS[0].requestId, 'REQ_IN_EDOXABAN_01');
});

test('Stage 6 Adaptive Questionnaire Q_RENAL_CAUTION_CONFIRM resolves CrCl 15-29 NVAF interactively', () => {
  const baseSevere = cleanBase({
    patient: { age: 74, sex: 'male', height: 170, weight: 58, creatinine: '2.2', liverStatus: 'Normal' },
    laboratoryVitals: { serumCreatinine: '2.2', crcl: 24.2, activeBleeding: 'No' },
  });
  const before = evaluateAllIndiaHybridNoacs(baseSevere);
  assert.equal(before.cards.find((c) => c.drug === 'Apixaban').status, 'CONDITIONAL_DOSING');
  assert.ok(before.adaptiveQuestionnaire.questions.some((q) => q.id === 'Q_RENAL_CAUTION_CONFIRM'));

  const after = evaluateAllIndiaHybridNoacs({ ...baseSevere, renalCautionConfirmed: 'Yes' });
  const apiAfter = after.cards.find((c) => c.drug === 'Apixaban');
  assert.equal(apiAfter.status, 'EVIDENCE_SUPPORTED');
  assert.equal(apiAfter.dose, '2.5 mg');
  assert.match(before.inputDigest, /^hyb6-/);
  assert.notEqual(before.inputDigest, after.inputDigest);
});

test('Stage 6 Consistency Validator rejects obsolete ruleId, non-INDIA region, blocking co-alerts & bad unit options', () => {
  const safeRes = evaluateAllIndiaHybridNoacs(cleanBase());
  const apiCard = safeRes.cards.find((c) => c.drug === 'Apixaban');

  const badRegion = validateSingleCardConsistency({ ...apiCard, clinicalRegion: 'USA' }, { indication: 'NVAF', activeBleeding: false, crcl: 75 });
  assert.ok(badRegion.violations.includes('INVALID_CLINICAL_REGION:USA'));

  const obsRule = validateSingleCardConsistency({ ...apiCard, evidenceTraceability: { ...apiCard.evidenceTraceability, ruleId: 'OLD_RULE_99' } }, { indication: 'NVAF', activeBleeding: false, crcl: 75 });
  assert.ok(obsRule.violations.includes('OBSOLETE_OR_UNKNOWN_RULE_ID:OLD_RULE_99'));

  const badAlert = validateSingleCardConsistency({ ...apiCard, alerts: ['Contraindicated in India per warning test'] }, { indication: 'NVAF', activeBleeding: false, crcl: 75 });
  assert.ok(badAlert.violations.includes('BLOCKING_ALERT_TEXT_COEXISTS_WITH_SUPPORTED_DOSE'));

  const badFlag = validateSingleCardConsistency({ ...apiCard, legacySafetyFlags: [{ severity: 'CRITICAL', message: 'Stop' }] }, { indication: 'NVAF', activeBleeding: false, crcl: 75 });
  assert.ok(badFlag.violations.includes('BLOCKING_LEGACY_SAFETY_FLAG_COEXISTS_WITH_SUPPORTED_DOSE'));
});

test('Metamorphic unit equivalence, 42-pair switching reconciliation, expanded brands & DDI catalog', () => {
  const metricIn = evaluateAllIndiaHybridNoacs(cleanBase({
    patient: { age: 80, sex: 'male', height: 170, weight: 60.0, creatinine: '1.5', liverStatus: 'Normal' },
    laboratoryVitals: { serumCreatinine: '1.5', activeBleeding: 'No' },
  }));
  const imperialIn = evaluateAllIndiaHybridNoacs(cleanBase({
    patient: { age: 80, sex: 'male', heightRaw: '5', heightInches: '7', heightUnit: 'ft_in', weightRaw: '132.277', weightUnit: 'lb', creatinineRaw: '132.6', creatinineUnit: 'µmol/L', liverStatus: 'Normal' },
    laboratoryVitals: { serumCreatinineRaw: '132.6', serumCreatinineUnit: 'µmol/L', activeBleeding: 'No' },
  }));
  for (const drug of ['Apixaban', 'Rivaroxaban', 'Dabigatran', 'Edoxaban']) {
    const m = metricIn.cards.find((c) => c.drug === drug);
    const imp = imperialIn.cards.find((c) => c.drug === drug);
    assert.equal(m.status, imp.status);
    assert.equal(m.dose, imp.dose);
    assert.equal(m.frequency, imp.frequency);
  }

  const sw = getIndiaSwitchingCoverageMatrix();
  assert.equal(sw.supportedEntityCount, 7);
  assert.equal(sw.totalDirectedNonSelfPairs, 42);
  assert.equal(sw.totalEvaluatedPairs, 36);
  assert.equal(sw.excludedNonNoacCount, 6);

  assert.ok(INDIA_BRAND_REGISTRY.length >= 16);
  assert.equal(findBrandEntryByAlias('Apigat')?.ingredientKey, 'apixaban');
  assert.equal(findBrandEntryByAlias('Xaroban')?.ingredientKey, 'rivaroxaban');
  assert.ok(getIndiaDdiCatalogSummary().curatedInteractingCount >= 40);
});
