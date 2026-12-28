/**
 * NOACare India — Deterministic Clinical Decision Consistency Validator (Stage 4)
 *
 * Independently audits evaluated clinical cards before final return so no
 * contradictory numerical dose can ever leak alongside a contraindication,
 * unverified evidence gap, wrong indication phase, or invalid threshold.
 * Also validates backward compatibility of historical assessment payloads.
 */

import { HYBRID_RESULT_SUBTYPES, INDIA_HYBRID_EVIDENCE_RULES } from '../clinicalRules/indiaHybridEvidenceRegistry.mjs';

const VALID_ADULT_INDICATIONS = new Set(['NVAF', 'DVT', 'PE', 'EXTENDED_VTE']);
const UNVERIFIED_PROFILES = new Set(['SANOXABAN_DOCUMENT_ONLY', 'DABLEXA', 'SUPEXA_OD_INDIA_PI']);
const VALID_RULE_IDS = new Set(INDIA_HYBRID_EVIDENCE_RULES.map((r) => r.ruleId));

function stableJson(value) {
  if (value == null) return 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  if (Array.isArray(value)) return `[${value.map((x) => stableJson(x)).join(',')}]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`;
  }
  return 'null';
}

/**
 * Browser-safe and Node-identical deterministic canonical input digest (128-bit dual FNV-1a).
 * Binds evaluated hybrid outputs strictly to normalized clinical inputs for replay defense.
 */
export function computeHybridInputDigest(inputEnvelope) {
  const s = stableJson(inputEnvelope);
  const hash32 = (seed) => {
    let h = seed >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  };
  return `hyb6-${hash32(2166136261)}${hash32(3735928559)}${hash32(2654435761)}${hash32(305419896)}`;
}

function hasNumericalDoseText(dose) {
  return typeof dose === 'string' && /\d+(?:\.\d+)?\s*mg/i.test(dose.trim());
}

/**
 * Derive explicit machine-readable output flags for a card.
 * Never counts a null dose or unconfirmed regimen as a patient-specific prediction.
 */
export function buildCardOutputFlags(card) {
  const isConfirmedSupported = card?.status === 'EVIDENCE_SUPPORTED';
  const hasNumericalDose = Boolean(isConfirmedSupported && hasNumericalDoseText(card?.dose));
  const hasFrequency = Boolean(isConfirmedSupported && typeof card?.frequency === 'string' && card.frequency.trim().length > 0);
  const conditionalNumericalOptionCount = Array.isArray(card?.conditionalRegimens)
    ? card.conditionalRegimens.filter((r) => hasNumericalDoseText(r?.dose) && Boolean(r?.frequency)).length
    : 0;
  const unresolvedConditionsRemain = Boolean(
    card?.status !== 'EVIDENCE_SUPPORTED' ||
    (Array.isArray(card?.missingInformation) && card.missingInformation.length > 0)
  );
  const clinicalApprovalRequired = Boolean(
    !isConfirmedSupported ||
    card?.evidenceTraceability?.clinicalApprovalStatus !== 'CLINICALLY_APPROVED' ||
    card?.requiresClinicianApproval !== false
  );

  return {
    hasNumericalDose,
    hasFrequency,
    isPatientSpecific: Boolean(isConfirmedSupported && hasNumericalDose && hasFrequency),
    unresolvedConditionsRemain,
    clinicalApprovalRequired,
    eligibleForClinicalDisplay: true,
    conditionalNumericalOptionCount,
  };
}

/**
 * Independent consistency audit on a single card. Fail-closed on ANY violation.
 */
export function validateSingleCardConsistency(card, ctx, universalBlocks = []) {
  const violations = [];
  const flags = buildCardOutputFlags(card);
  const ingKey = String(card?.activeIngredient || card?.drug || '').toLowerCase();
  const isSupported = card?.status === 'EVIDENCE_SUPPORTED';

  // 1. Null-dose invariant: confirmed subtype requires real numerical dose + frequency
  if (isSupported && (!flags.hasNumericalDose || !flags.hasFrequency)) {
    violations.push('INCONSISTENT_SUPPORTED_WITHOUT_NUMERICAL_DOSE');
  }
  if (!isSupported && (card?.dose !== null || card?.frequency !== null)) {
    violations.push('UNSAFE_DOSE_LEAK_ON_NON_SUPPORTED_CARD');
  }
  if (card?.subtype === HYBRID_RESULT_SUBTYPES.CONFIRMED_PATIENT_SPECIFIC_NUMERICAL_DOSE && (!isSupported || !flags.hasNumericalDose)) {
    violations.push('INVALID_CONFIRMED_SUBTYPE_WITH_NULL_DOSE');
  }

  // 2. Hard safety blocks must never coexist with numerical dosing
  if (universalBlocks.length > 0 && isSupported) {
    violations.push(`UNIVERSAL_SAFETY_BLOCK_VIOLATED:${universalBlocks.map((b) => b.code).join(',')}`);
  }
  if (ctx?.activeBleeding !== false && isSupported) {
    violations.push('UNCONFIRMED_OR_POSITIVE_BLEEDING_WITH_SUPPORTED_DOSE');
  }
  if (ctx?.akiOrUnstableRenal && isSupported) {
    violations.push('UNSTABLE_RENAL_AKI_WITH_SUPPORTED_DOSE');
  }
  if ((ctx?.dialysis === true || (ctx?.crcl !== null && ctx?.crcl < 15)) && isSupported) {
    violations.push('CRCL_LT_15_OR_DIALYSIS_WITH_SUPPORTED_DOSE');
  }
  if (ingKey.includes('dabigatran') && ctx?.crcl !== null && ctx?.crcl < 30 && isSupported) {
    violations.push('INDIA_PRADAXA_CRCL_LT_30_WITH_SUPPORTED_DOSE');
  }
  if (ctx?.crclLabConflict?.conflictDetected && isSupported) {
    violations.push('CONFLICTING_RENAL_LAB_CRCL_WITH_SUPPORTED_DOSE');
  }
  if (ctx?.renalCautionConfirmed === true && isSupported && (ctx?.crcl < 15 || ctx?.dialysis === true || ctx?.akiOrUnstableRenal || (ingKey.includes('dabigatran') && ctx?.crcl < 30))) {
    violations.push('RENAL_CAUTION_CANNOT_OVERRIDE_CONTRAINDICATION');
  }

  // 3. DDI severe contraindication / avoidance check
  const highestDdi = card?.ddiSummary?.highestSeverity;
  if (['CONTRAINDICATED', 'AVOID_OR_NOT_RECOMMENDED'].includes(highestDdi) && isSupported) {
    violations.push(`SEVERE_DDI_VIOLATED:${highestDdi}`);
  }

  // 4. Indication & formulation/product integrity
  if (!VALID_ADULT_INDICATIONS.has(ctx?.indication) && isSupported) {
    violations.push(`UNSUPPORTED_INDICATION_WITH_SUPPORTED_DOSE:${ctx?.indication || 'MISSING'}`);
  }
  if (ingKey.includes('edoxaban') && isSupported) {
    violations.push('EDOXABAN_UNAPPROVED_AUTONOMOUS_NUMERICAL_DOSE');
  }
  if (ingKey.includes('rivaroxaban') && ctx?.indication === 'PE' && isSupported) {
    violations.push('INDIA_RIVAROXABAN_PE_HOLD_VIOLATED');
  }
  const prodProfile = card?.productContext?.productProfile || card?.evidenceTraceability?.applicableProductProfile;
  if (UNVERIFIED_PROFILES.has(prodProfile) && isSupported) {
    violations.push(`CONFLICTED_PRODUCT_PROFILE_WITH_SUPPORTED_DOSE:${prodProfile}`);
  }
  if (card?.productContext && !card.productContext.brandName && !card.productContext.productProfile && isSupported) {
    violations.push('MISSING_PRODUCT_PROVENANCE');
  }

  // 5. Phase & label-specific safety wording invariants
  const rawIndUpper = String(ctx?.indication || '').trim().toUpperCase();
  const rawPhaseUpper = String(ctx?.clinicalInfo?.treatmentPhase || '').trim().toUpperCase();
  const isExtendedVtePath = rawIndUpper === 'EXTENDED_VTE' || (['DVT', 'PE'].includes(rawIndUpper) && rawPhaseUpper === 'EXTENDED');
  if (isExtendedVtePath && isSupported) {
    const rawPriorDone = ctx?.clinicalInfo?.priorVteTreatmentCompleted;
    const priorDoneExplicit = [true, 1, 'Yes', 'YES', 'true', 'TRUE', '1'].includes(rawPriorDone);
    if (!priorDoneExplicit) {
      violations.push('EXTENDED_VTE_MISSING_PRIOR_COMPLETION_WITH_SUPPORTED_DOSE');
    }
    if (ingKey.includes('apixaban') || ingKey.includes('rivaroxaban')) {
      const mRaw = ctx?.clinicalInfo?.completedTreatmentMonths;
      const mNum = mRaw === '' || mRaw === null || mRaw === undefined ? NaN : Number(mRaw);
      if (!Number.isFinite(mNum) || mNum < 6) {
        violations.push('EXTENDED_VTE_INSUFFICIENT_OR_MISSING_6M_DURATION');
      }
    }
  }
  if (ingKey.includes('apixaban') && ['DVT', 'PE'].includes(ctx?.indication) && ctx?.clinicalInfo?.apixabanTreatmentDay) {
    const day = Number(ctx.clinicalInfo.apixabanTreatmentDay);
    if (Number.isFinite(day) && day >= 1 && day <= 7 && isSupported && card?.dose !== '10 mg') {
      violations.push('APIXABAN_ACUTE_VTE_DAYS_1_TO_7_DOSE_MISMATCH');
    }
  }
  if (ingKey.includes('rivaroxaban') && isSupported && ['15 mg', '20 mg'].includes(card?.dose)) {
    const freqAndAdmin = `${card?.frequency || ''} ${(card?.administrationInstructions || []).join(' ')}`.toLowerCase();
    if (!freqAndAdmin.includes('food')) {
      violations.push('RIVAROXABAN_15_OR_20MG_MISSING_FOOD_INSTRUCTION');
    }
  }
  if (ingKey.includes('dabigatran') && isSupported) {
    const freqAndAdmin = `${card?.frequency || ''} ${(card?.administrationInstructions || []).join(' ')}`.toLowerCase();
    if (!freqAndAdmin.includes('whole')) {
      violations.push('DABIGATRAN_MISSING_SWALLOW_WHOLE_WARNING');
    }
  }
  if (ingKey.includes('dabigatran') && Array.isArray(card?.conditionalRegimens)) {
    const dabHasVerapamil = Array.isArray(ctx?.medNames) && ctx.medNames.some((n) => String(n).toLowerCase().includes('verapamil'));
    const dabMandatory110 = (ctx?.age !== null && ctx?.age >= 80) || dabHasVerapamil;
    const dabBleedRisk = Boolean(
      ctx?.additionalSafety?.euPradaxaGiCondition ||
      ctx?.clinicalInfo?.hasbledBleeding === 'Yes' ||
      ctx?.priorBleedingHistory
    );
    if ((dabMandatory110 || dabBleedRisk) && card.conditionalRegimens.some((r) => String(r?.dose || '').includes('150'))) {
      violations.push('DABIGATRAN_INCOMPATIBLE_150MG_CONDITIONAL_OPTION');
    }
    if (rawIndUpper === 'NVAF' && card.conditionalRegimens.some((r) => /parenteral lead-in|\bVTE\b/i.test(`${r?.condition || ''} ${(r?.eligibilityConditions || []).join(' ')}`))) {
      violations.push('DABIGATRAN_NVAF_CONTAINS_VTE_LEAD_IN_WORDING');
    }
  }

  // 6. Evidence traceability, unit & coexisting blocking-warning invariants
  if (card?.clinicalRegion && card.clinicalRegion !== 'INDIA') {
    violations.push(`INVALID_CLINICAL_REGION:${card.clinicalRegion}`);
  }
  const traceRuleId = card?.evidenceTraceability?.ruleId;
  if (traceRuleId && !VALID_RULE_IDS.has(traceRuleId)) {
    violations.push(`OBSOLETE_OR_UNKNOWN_RULE_ID:${traceRuleId}`);
  }
  if (isSupported && (!card?.evidenceTraceability?.sourceDocument || !card?.evidenceTraceability?.executable)) {
    violations.push('EXECUTABLE_RULE_LACKS_PROVENANCE');
  }
  if (isSupported && Array.isArray(card?.legacySafetyFlags)) {
    const blockingLegacy = card.legacySafetyFlags.filter((f) => ['BLOCK', 'HIGH', 'CRITICAL', 'CONTRAINDICATED'].includes(String(f?.severity || '').toUpperCase()));
    if (blockingLegacy.length > 0) {
      violations.push('BLOCKING_LEGACY_SAFETY_FLAG_COEXISTS_WITH_SUPPORTED_DOSE');
    }
  }
  if (isSupported && Array.isArray(card?.alerts)) {
    const coexistingStop = card.alerts.some((a) => /(contraindicated in india|absolute contraindication|do not initiate|avoid concomitant systemic)/i.test(String(a || '')));
    if (coexistingStop) {
      violations.push('BLOCKING_ALERT_TEXT_COEXISTS_WITH_SUPPORTED_DOSE');
    }
  }
  if (Array.isArray(card?.conditionalRegimens)) {
    for (const opt of card.conditionalRegimens) {
      if (!hasNumericalDoseText(opt?.dose) || !opt?.frequency || !opt?.evidenceReference) {
        violations.push('INCOMPLETE_CONDITIONAL_NUMERICAL_OPTION_STRUCTURE');
        break;
      }
    }
  }

  if (violations.length === 0) {
    return {
      card: {
        ...card,
        outputFlags: flags,
        consistencyCheck: { passed: true, violations: [] },
      },
      violations: [],
    };
  }

  // Fail-closed quarantine: strip any leaked dose/frequency immediately
  const quarantinedFlags = {
    ...flags,
    hasNumericalDose: false,
    hasFrequency: false,
    isPatientSpecific: false,
    unresolvedConditionsRemain: true,
    clinicalApprovalRequired: true,
    eligibleForClinicalDisplay: false,
  };

  return {
    card: {
      ...card,
      status: 'REFERENCE_ONLY',
      subtype: HYBRID_RESULT_SUBTYPES.CONFLICTING_EVIDENCE,
      dose: null,
      frequency: null,
      conditionalRegimens: [],
      outputFlags: quarantinedFlags,
      alerts: [
        `Consistency validator blocked inconsistent output: ${violations.join('; ')}`,
        ...(card?.alerts || []),
      ],
      consistencyCheck: { passed: false, violations },
    },
    violations,
  };
}

/**
 * Audit all 4 NOAC cards and summarize deterministic consistency compliance.
 */
export function validateIndiaHybridConsistency(cards = [], ctx = {}, universalBlocks = []) {
  const auditedCards = [];
  const allViolations = [];

  for (const card of cards) {
    const { card: audited, violations } = validateSingleCardConsistency(card, ctx, universalBlocks);
    auditedCards.push(audited);
    if (violations.length > 0) {
      allViolations.push({ drug: card?.drug || 'UNKNOWN', violations });
    }
  }

  return {
    auditedCards,
    consistencyValidation: {
      passed: allViolations.length === 0,
      checkedCards: auditedCards.length,
      violationCount: allViolations.length,
      violations: allViolations,
      failClosedEnforced: allViolations.length > 0,
    },
  };
}

/**
 * Backward compatibility check for Stage 1-3 saved assessment payloads.
 */
export function validateHistoricalAssessmentCompatibility(payload = {}) {
  const issues = [];
  if (!payload || typeof payload !== 'object') {
    return { compatible: false, issues: ['Payload is not an object'] };
  }
  if (!payload.patient || typeof payload.patient !== 'object') issues.push('Missing patient block');
  if (!payload.clinicalInfo || typeof payload.clinicalInfo !== 'object') issues.push('Missing clinicalInfo block');
  if (!payload.laboratoryVitals || typeof payload.laboratoryVitals !== 'object') issues.push('Missing laboratoryVitals block');
  return {
    compatible: issues.length === 0,
    issues,
  };
}
