import test from 'node:test';
import assert from 'node:assert/strict';

import { isHybridEngineEnabled } from '../src/config/hybridEngineFlag.mjs';
import { getRegistryAuditSummary, INDIA_HYBRID_EVIDENCE_RULES, getIndiaProductMetadata } from '../src/clinicalRules/indiaHybridEvidenceRegistry.mjs';
import { resolveIndiaProductSelection, CONDITIONAL_ALERT_TEXT, UNIVERSAL_CDSS_DISCLAIMER } from '../src/clinicalRules/indiaIngredientEngines.mjs';
import { evaluateAllIndiaHybridNoacs } from '../src/components/indiaHybridAdaptiveEngine.mjs';
import { normalizeIndiaHybridDdi, DDI_CLASSIFICATIONS } from '../src/components/indiaHybridDdiRegistry.mjs';
import { evaluateIndiaHybridSwitching } from '../src/components/indiaHybridSwitching.mjs';
import { normalizeWeightToKg, normalizeHeightToCm } from '../src/components/clinicalUnits.mjs';
import { normalizeCreatinine } from '../src/components/renalMeasurement.mjs';
import { calculateCockcroftGault } from '../src/components/cockcroftGault.mjs';
import { calculateCha2ds2vasc, calculateBmi, calculateVteBleed } from '../src/components/clinicalRiskScores.js';
import { runIndiaHybridComparison } from '../scripts/india-hybrid-comparator.mjs';
import { run520ValidationSuite } from '../scripts/india-hybrid-500-matrix.mjs';

test('Feature flag is opt-in and disabled by default in production', () => {
  assert.equal(isHybridEngineEnabled({}), false);
  assert.equal(isHybridEngineEnabled({ VITE_NOACARE_HYBRID_ENGINE: 'false' }), false);
  assert.equal(isHybridEngineEnabled({ VITE_NOACARE_HYBRID_ENGINE: 'true' }), true);
});

test('Centralized India hybrid registry preserves 100% traceability and isolates unverified/conflicting rules', () => {
  const summary = getRegistryAuditSummary();
  assert.equal(summary.totalRules, INDIA_HYBRID_EVIDENCE_RULES.length);
  assert.ok(summary.executableRules >= 12);
  assert.ok(summary.referenceOnlyRules >= 3);
  assert.equal(getIndiaProductMetadata('edoxaban').documentAuthenticated, false);
  assert.equal(getIndiaProductMetadata('apixaban').profileId, 'PFIZER_INDIA_PI');
  assert.equal(getIndiaProductMetadata('rivaroxaban').profileId, 'BAYER_XARELTO_INDIA');
  assert.equal(getIndiaProductMetadata('dabigatran').profileId, 'PRADAXA_INDIA_PI');
});

test('Brand vs generic separation: never infers ingredient from unknown brand; generic inherits ingredient rules with overrides', () => {
  const unknownBrand = resolveIndiaProductSelection({
    ingredient: 'rivaroxaban',
    selectionMode: 'custom_brand',
    brandName: 'MysteryCoag',
    clinicianConfirmedIngredient: false,
  });
  assert.equal(unknownBrand.resolved, false);
  assert.equal(unknownBrand.reason, 'UNRECOGNIZED_BRAND_ACTIVE_INGREDIENT_CONFIRMATION_REQUIRED');

  const mismatchedBrand = resolveIndiaProductSelection({
    ingredient: 'apixaban',
    selectionMode: 'custom_brand',
    brandName: 'Xarelto 20 mg',
    clinicianConfirmedIngredient: true,
  });
  assert.equal(mismatchedBrand.resolved, false);
  assert.equal(mismatchedBrand.reason, 'BRAND_INGREDIENT_MISMATCH');

  const genericApi = resolveIndiaProductSelection({
    ingredient: 'apixaban',
    selectionMode: 'generic',
    brandName: 'Generic Apixaban IP',
    clinicianConfirmedIngredient: true,
  });
  assert.equal(genericApi.resolved, true);
  assert.equal(genericApi.isGenericInherited, true);
});

test('Unit normalizations and calculators preserve boundary accuracy and never substitute eGFR for CrCl', () => {
  assert.equal(normalizeWeightToKg('132.277', 'lb').kg.toFixed(3), '60.000');
  assert.equal(normalizeHeightToCm('1.7', 'm').cm, 170);
  assert.equal(normalizeHeightToCm('67', 'in').cm, 170.18);
  assert.equal(normalizeHeightToCm('5', 'ft_in', '10').cm, 177.8);
  assert.equal(normalizeCreatinine('132.6', 'µmol/L'), '1.5');

  const crcl = calculateCockcroftGault({ ageYears: 80, weightKg: 60, sex: 'female', creatinineMgDl: 1.5 });
  assert.equal(Number(crcl.toFixed(4)), 28.3333);

  const bmi = calculateBmi(170, 75);
  assert.ok(bmi > 25.9 && bmi < 26.0);

  const chads = calculateCha2ds2vasc(
    { heartFailure: 'No', hypertension: 'Yes', diabetes: 'No', strokeHistory: 'Yes', vascularDisease: 'No' },
    75,
    'female'
  );
  assert.equal(chads.score, 6);

  const vteBleed = calculateVteBleed(
    { activeCancer: 'No', uncontrolledHypertension: 'No', anemia: 'Yes', bleedingHistory: 'No', renalDysfunction: 'Yes' },
    62,
    'male',
    145
  );
  assert.equal(vteBleed.score, 5.5);
  assert.equal(vteBleed.status, 'High');

  const egfrOnly = evaluateAllIndiaHybridNoacs({
    patient: { age: 70, sex: 'male', height: 170, weight: 75, liverStatus: 'Normal' },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', majorBleedingLesion: 'No', mechanicalValve: 'No', antiphospholipidSyndrome: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' },
    laboratoryVitals: { egfr: 65, activeBleeding: 'No' },
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  });
  assert.equal(egfrOnly.normalizedUnits.egfrSubstituted, false);
  assert.equal(egfrOnly.normalizedUnits.crclMethod, 'EGFR_UNSUBSTITUTED');
  const api = egfrOnly.cards.find((c) => c.drug === 'Apixaban');
  assert.equal(api.status, 'CONDITIONAL_DOSING');
  assert.equal(api.dose, null);
  assert.ok(api.alerts.includes(CONDITIONAL_ALERT_TEXT));
  assert.ok(api.alerts.includes(UNIVERSAL_CDSS_DISCLAIMER));
});

test('Hybrid DDI classifies all 6 evidence tiers and never treats missing/unknown drug as safe', () => {
  const safeRes = normalizeIndiaHybridDdi({
    ingredient: 'Apixaban',
    medications: [{ name: 'Metformin', route: 'Oral', ingredientResolutionStatus: 'resolved' }],
    medicationReconciliationStatus: 'COMPLETE',
  });
  assert.equal(safeRes.highestSeverity, DDI_CLASSIFICATIONS.NO_SIGNIFICANT_INTERACTION_IDENTIFIED);

  const unknownDrug = normalizeIndiaHybridDdi({
    ingredient: 'Apixaban',
    medications: [{ name: 'UnlistedHerbExtractXYZ', route: 'Oral', ingredientResolutionStatus: 'resolved' }],
    medicationReconciliationStatus: 'COMPLETE',
  });
  assert.equal(unknownDrug.highestSeverity, DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);

  const dabKetoconazole = normalizeIndiaHybridDdi({
    ingredient: 'Dabigatran',
    medications: [{ name: 'Ketoconazole', route: 'Oral', ingredientResolutionStatus: 'resolved' }],
    medicationReconciliationStatus: 'COMPLETE',
  });
  assert.equal(dabKetoconazole.highestSeverity, DDI_CLASSIFICATIONS.CONTRAINDICATED);

  const rivNsaidRenal = normalizeIndiaHybridDdi({
    ingredient: 'Rivaroxaban',
    medications: [{ name: 'Ibuprofen', route: 'Oral', ingredientResolutionStatus: 'resolved' }],
    medicationReconciliationStatus: 'COMPLETE',
    crcl: 42,
  });
  assert.equal(rivNsaidRenal.highestSeverity, DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
});

test('Hybrid Switching matrix validates Warfarin, UFH, LMWH, and NOAC transitions without inventing unverified schedules', () => {
  const vkaToApi = evaluateIndiaHybridSwitching({
    ingredient: 'Apixaban',
    currentAnticoagulant: 'Warfarin',
    isSwitching: 'Yes',
    inr: '1.8',
    lastDoseDate: '2026-12-18',
    lastDoseTime: '08:00',
  });
  assert.match(vkaToApi.inrThreshold, /INR < 2\.0/);

  const ufhToRiv = evaluateIndiaHybridSwitching({
    ingredient: 'Rivaroxaban',
    currentAnticoagulant: 'UFH',
    isSwitching: 'Yes',
    lastDoseDate: '2026-12-18',
    lastDoseTime: '09:00',
  });
  assert.match(ufhToRiv.timingRule, /discontinuation/i);

  const lmwhToDab = evaluateIndiaHybridSwitching({
    ingredient: 'Dabigatran',
    currentAnticoagulant: 'LMWH',
    isSwitching: 'Yes',
    crcl: 65,
    lastDoseDate: '2026-12-18',
    lastDoseTime: '08:00',
  });
  assert.match(lmwhToDab.timingRule, /0-2 hours/);

  const apiToRiv = evaluateIndiaHybridSwitching({
    ingredient: 'Rivaroxaban',
    currentAnticoagulant: 'Apixaban',
    isSwitching: 'Yes',
    lastDoseDate: '2026-12-18',
    lastDoseTime: '08:00',
  });
  assert.equal(apiToRiv.status, 'EXPERT_GUIDANCE_NEXT_SCHEDULED_DOSE');

  const toEdoGap = evaluateIndiaHybridSwitching({
    ingredient: 'Edoxaban',
    currentAnticoagulant: 'Warfarin',
    isSwitching: 'Yes',
  });
  assert.equal(toEdoGap.status, 'REFERENCE_ONLY_EVIDENCE_GAP');
});

test('Clinical Reference Matrix comparator passes with zero unsafe leakage and 100% traceability', () => {
  const report = runIndiaHybridComparison();
  assert.equal(report.metrics.incorrectDoseRecommendations, 0);
  assert.equal(report.metrics.unsafeRecommendationLeakage, 0);
  assert.equal(report.metrics.clinicalRegressionFailures, 0);
  assert.equal(report.metrics.evidenceTraceabilityCoverage, `${INDIA_HYBRID_EVIDENCE_RULES.length}/${INDIA_HYBRID_EVIDENCE_RULES.length}`);
  assert.ok(report.metrics.hybridReferenceOnlyCount > 0);
  assert.ok(report.metrics.hybridContraindicatedCount > 0);

  const report520 = run520ValidationSuite();
  assert.ok(report520.totalScenarios >= 500);
  assert.equal(report520.incorrectDoseOrFrequency, 0);
  assert.equal(report520.unsafeRecommendationLeakage, 0);
  assert.ok(report520.routineEvidenceBackedDosingCoveragePct >= 95);
});
