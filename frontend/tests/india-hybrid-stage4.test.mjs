import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HYBRID_ENGINE_VERSION,
  HYBRID_RESULT_SUBTYPES,
  LIFECYCLE_STAGES,
  getRegistryAuditSummary,
} from '../src/clinicalRules/indiaHybridEvidenceRegistry.mjs';
import { evaluateAllIndiaHybridNoacs } from '../src/components/indiaHybridAdaptiveEngine.mjs';
import {
  validateSingleCardConsistency,
  validateIndiaHybridConsistency,
  validateHistoricalAssessmentCompatibility,
} from '../src/components/indiaClinicalConsistencyValidator.mjs';
import { buildIndiaAdaptiveQuestionnaire } from '../src/components/indiaAdaptiveQuestionnaire.mjs';
import { normalizeIndiaHybridDdi, DDI_CLASSIFICATIONS } from '../src/components/indiaHybridDdiRegistry.mjs';
import { getIndiaSwitchingCoverageMatrix, SWITCHING_SUPPORT_TIERS } from '../src/components/indiaHybridSwitching.mjs';
import { buildTreatmentDurationAndAdminGuidance, buildSpecialPopulationProfile } from '../src/components/indiaTreatmentDurationAndAdmin.mjs';
import { run3200ValidationSuite, runStage2Vs3Vs4Comparison } from '../scripts/india-hybrid-3000-matrix.mjs';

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

test('Stage 4 evidence registry exposes lifecycle stages and all 10 clinical subtypes', () => {
  const summary = getRegistryAuditSummary();
  assert.equal(summary.version, '2.2.0-india-hybrid-stage5');
  assert.equal(HYBRID_ENGINE_VERSION, '2.2.0-india-hybrid-stage5');
  assert.equal(Object.keys(HYBRID_RESULT_SUBTYPES).length, 10);
  assert.equal(Object.keys(LIFECYCLE_STAGES).length, 10);
  assert.ok(summary.evidenceInventoryCount >= 9);
});

test('Structured subtypes & outputFlags distinguish confirmed numerical doses from conditional null doses', () => {
  const res = evaluateAllIndiaHybridNoacs(cleanBase());
  assert.equal(res.consistencyValidation.passed, true);

  const api = res.cards.find((c) => c.drug === 'Apixaban');
  assert.equal(api.subtype, HYBRID_RESULT_SUBTYPES.CONFIRMED_PATIENT_SPECIFIC_NUMERICAL_DOSE);
  assert.deepEqual(
    {
      hasNumericalDose: api.outputFlags.hasNumericalDose,
      hasFrequency: api.outputFlags.hasFrequency,
      isPatientSpecific: api.outputFlags.isPatientSpecific,
      unresolvedConditionsRemain: api.outputFlags.unresolvedConditionsRemain,
      clinicalApprovalRequired: api.outputFlags.clinicalApprovalRequired,
      eligibleForClinicalDisplay: api.outputFlags.eligibleForClinicalDisplay,
    },
    {
      hasNumericalDose: true,
      hasFrequency: true,
      isPatientSpecific: true,
      unresolvedConditionsRemain: false,
      clinicalApprovalRequired: true,
      eligibleForClinicalDisplay: true,
    }
  );

  // Edoxaban conditional never counts dose:null or unverified Supexa PI options as numerical dosing coverage
  const edo = res.cards.find((c) => c.drug === 'Edoxaban');
  assert.equal(edo.status, 'CONDITIONAL_DOSING');
  assert.equal(edo.subtype, HYBRID_RESULT_SUBTYPES.CONDITIONAL_ELIGIBILITY_WITHOUT_NUMERICAL_DOSE);
  assert.equal(edo.dose, null);
  assert.equal(edo.outputFlags.hasNumericalDose, false);
  assert.equal(edo.outputFlags.isPatientSpecific, false);
  assert.equal(edo.outputFlags.conditionalNumericalOptionCount, 0);
});

test('Mutation tests: Consistency Validator fails closed against leaked doses, threshold bypasses & contradictory states', () => {
  const safeRes = evaluateAllIndiaHybridNoacs(cleanBase());
  const apiCard = safeRes.cards.find((c) => c.drug === 'Apixaban');

  // Mutation 1: Illegally emit Edoxaban autonomous dose
  const edoCard = { ...safeRes.cards.find((c) => c.drug === 'Edoxaban'), status: 'EVIDENCE_SUPPORTED', dose: '60 mg', frequency: 'Once daily' };
  const qEdo = validateSingleCardConsistency(edoCard, { indication: 'NVAF', activeBleeding: false, crcl: 75 });
  assert.ok(qEdo.violations.includes('EDOXABAN_UNAPPROVED_AUTONOMOUS_NUMERICAL_DOSE'));
  assert.equal(qEdo.card.dose, null);
  assert.equal(qEdo.card.outputFlags.eligibleForClinicalDisplay, false);

  // Mutation 2: Dabigatran CrCl 25 (<30) illegally emitting 110 mg BID
  const dabBad = { ...safeRes.cards.find((c) => c.drug === 'Dabigatran'), status: 'EVIDENCE_SUPPORTED', dose: '110 mg', frequency: 'Twice daily (swallow capsule whole)' };
  const qDab = validateSingleCardConsistency(dabBad, { indication: 'NVAF', activeBleeding: false, crcl: 25 });
  assert.ok(qDab.violations.includes('INDIA_PRADAXA_CRCL_LT_30_WITH_SUPPORTED_DOSE'));
  assert.equal(qDab.card.dose, null);

  // Mutation 3: Active bleeding unknown alongside EVIDENCE_SUPPORTED Apixaban
  const qBleed = validateSingleCardConsistency(apiCard, { indication: 'NVAF', activeBleeding: null, crcl: 75 });
  assert.ok(qBleed.violations.includes('UNCONFIRMED_OR_POSITIVE_BLEEDING_WITH_SUPPORTED_DOSE'));
  assert.equal(qBleed.card.dose, null);

  // Mutation 4: LVT unsupported indication illegally emitting Apixaban 5 mg
  const qLvt = validateSingleCardConsistency(apiCard, { indication: 'LVT', activeBleeding: false, crcl: 75 });
  assert.ok(qLvt.violations.some((v) => v.startsWith('UNSUPPORTED_INDICATION_WITH_SUPPORTED_DOSE')));
  assert.equal(qLvt.card.dose, null);

  // Mutation 5: Universal safety block (pediatric age 17)
  const qPed = validateIndiaHybridConsistency([apiCard], { indication: 'NVAF', activeBleeding: false, crcl: 110 }, [{ code: 'PEDIATRIC_HOLD' }]);
  assert.equal(qPed.consistencyValidation.passed, false);
  assert.equal(qPed.consistencyValidation.failClosedEnforced, true);
  assert.equal(qPed.auditedCards[0].dose, null);
});

test('Adaptive Clinical Questionnaire asks minimal questions & recalculates Dabigatran CrCl 30-50 immediately', () => {
  const baseModRenal = cleanBase({
    patient: { age: 72, sex: 'male', height: 170, weight: 68, creatinine: '1.3', liverStatus: 'Normal' },
    laboratoryVitals: { serumCreatinine: '1.3', crcl: 49.4, activeBleeding: 'No' },
  });
  const step1 = evaluateAllIndiaHybridNoacs(baseModRenal);
  const dabBefore = step1.cards.find((c) => c.drug === 'Dabigatran');
  assert.equal(dabBefore.status, 'CONDITIONAL_DOSING');
  assert.equal(dabBefore.subtype, HYBRID_RESULT_SUBTYPES.MULTIPLE_EVIDENCE_SUPPORTED_CONDITIONAL_OPTIONS);
  assert.ok(step1.adaptiveQuestionnaire.questions.some((q) => q.id === 'Q_DABIGATRAN_BLEED_OPTION'));

  const step2 = evaluateAllIndiaHybridNoacs({
    ...baseModRenal,
    clinicalInfo: { ...baseModRenal.clinicalInfo, dabigatranBleedSelection: 'PREFER_110' },
  });
  const dabAfter = step2.cards.find((c) => c.drug === 'Dabigatran');
  assert.equal(dabAfter.status, 'EVIDENCE_SUPPORTED');
  assert.equal(dabAfter.dose, '110 mg');
  assert.equal(dabAfter.outputFlags.hasNumericalDose, true);

  // Direct unit check on empty unrelated questions when everything supported
  const fullQ = buildIndiaAdaptiveQuestionnaire({ activeBleeding: false, crcl: 75, indication: 'NVAF', medicationReconciliationStatus: 'EMPTY_CONFIRMED' }, step2.cards.map((c) => ({ ...c, status: 'EVIDENCE_SUPPORTED' })));
  assert.equal(fullQ.needed, false);
});

test('DDI brand normalization, Switching matrix, Treatment duration & Special populations work uniformly', () => {
  const ddiBrand = normalizeIndiaHybridDdi({
    ingredient: 'Dabigatran',
    medications: [
      { name: 'Ecosprin', route: 'Oral', ingredientResolutionStatus: 'resolved' },
      { name: 'Venlafaxine', route: 'Oral', ingredientResolutionStatus: 'resolved' },
      { name: 'Ginseng', route: 'Oral', ingredientResolutionStatus: 'resolved' },
    ],
    medicationReconciliationStatus: 'COMPLETE',
  });
  assert.equal(ddiBrand.entries[0].normalizedIngredient, 'aspirin');
  assert.equal(ddiBrand.highestSeverity, DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);

  const swMatrix = getIndiaSwitchingCoverageMatrix();
  assert.ok(swMatrix.executableIndiaPiCount >= 6);
  assert.ok(swMatrix.partiallySupportedCount >= 12);
  assert.ok(swMatrix.referenceOnlyGapCount >= 1);
  assert.ok(Object.hasOwn(SWITCHING_SUPPORT_TIERS, 'EXECUTABLE_INDIA_PI'));

  const dur = buildTreatmentDurationAndAdminGuidance({ ingredient: 'Rivaroxaban', indication: 'DVT', treatmentPhase: 'INITIAL', dose: '15 mg', crcl: 70 });
  assert.equal(dur.neverAutoDiscontinueByElapsedTime, true);
  assert.match(dur.missedDoseProtocol, /30 mg total daily/);

  const pops = buildSpecialPopulationProfile({ age: 82, weightKg: 130, bmi: 42, crcl: 35, polypharmacy: true, cancerAssociatedThrombosis: true });
  assert.equal(pops.evaluatedCount, 12);
  assert.equal(pops.riskScoresNeverAutoReduceDose, true);
  assert.ok(pops.activeFlags.some((f) => f.population === 'EXTREME_OBESITY_GT_120KG_OR_BMI_GE_40'));

  const compat = validateHistoricalAssessmentCompatibility(cleanBase());
  assert.equal(compat.compatible, true);
});

test('Stage 4 3,200-scenario (12,800 evaluation) suite and Stage 2 vs 3 vs 4 comparison pass with zero leakage', () => {
  const s3200 = run3200ValidationSuite();
  assert.equal(s3200.totalScenarios, 3200);
  assert.equal(s3200.totalNoacEvaluations, 12800);
  assert.equal(s3200.incorrectNumericalDoses, 0);
  assert.equal(s3200.incorrectFrequencies, 0);
  assert.equal(s3200.unsafeRecommendationLeakage, 0);
  assert.equal(s3200.consistencyValidationFailures, 0);

  const cmp = runStage2Vs3Vs4Comparison();
  assert.equal(cmp.stage4Current520.unsafeLeakage, 0);
  assert.equal(cmp.stage4Current1600.unsafeLeakage, 0);
  assert.equal(cmp.stage4Current3200.unsafeLeakage, 0);
  assert.ok(cmp.stage4Current520.evidenceSupported >= cmp.stage3Baseline520.evidenceSupported);
  assert.ok(cmp.stage4Current3200.drugEvalConfirmedNumerical >= 5000);
});
