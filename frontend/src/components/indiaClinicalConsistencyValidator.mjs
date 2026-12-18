/**
 * NOACare India — Deterministic Clinical Decision Consistency Validator (Stage 4)
 *
 * Independently audits evaluated clinical cards before final return so no
 * contradictory numerical dose can ever leak alongside a contraindication,
 * unverified evidence gap, wrong indication phase, or invalid threshold.
 * Also validates backward compatibility of historical assessment payloads.
 */

import { HYBRID_RESULT_SUBTYPES } from '../clinicalRules/indiaHybridEvidenceRegistry.mjs';

const VALID_ADULT_INDICATIONS = new Set(['NVAF', 'DVT', 'PE', 'EXTENDED_VTE']);
const UNVERIFIED_PROFILES = new Set(['SANOXABAN_DOCUMENT_ONLY', 'DABLEXA', 'SUPEXA_OD_INDIA_PI']);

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

  // 6. Evidence traceability gate
  if (isSupported && (!card?.evidenceTraceability?.sourceDocument || !card?.evidenceTraceability?.executable)) {
    violations.push('EXECUTABLE_RULE_LACKS_PROVENANCE');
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
