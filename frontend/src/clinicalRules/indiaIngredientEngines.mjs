/**
 * NOACare India — Ingredient-Based Clinical Dosing Engines
 *
 * Separates active ingredient rules from brand/manufacturer presentation,
 * enables clinician-confirmed generic inheritance with product-specific
 * restriction overrides, and classifies dosing using actual Indian evidence.
 */

import {
  INDIA_PRIMARY_PRODUCTS,
  INDIA_HYBRID_EVIDENCE_RULES,
  EVIDENCE_VERIFICATION_STATUS,
  CLINICAL_APPROVAL_STATUS,
  HOLD_TAXONOMY,
  HYBRID_ENGINE_VERSION,
  HYBRID_RESULT_SUBTYPES,
} from './indiaHybridEvidenceRegistry.mjs';
import { buildCardOutputFlags } from '../components/indiaClinicalConsistencyValidator.mjs';
import { buildTreatmentDurationAndAdminGuidance } from '../components/indiaTreatmentDurationAndAdmin.mjs';
import { findBrandEntryByAlias, findBrandRestrictionsByProfile } from './indiaBrandRegistry.mjs';

export { HYBRID_RESULT_SUBTYPES };

export const HYBRID_RESULT_STATES = Object.freeze({
  EVIDENCE_SUPPORTED: 'EVIDENCE_SUPPORTED',
  CONDITIONAL_DOSING: 'CONDITIONAL_DOSING',
  REFERENCE_ONLY: 'REFERENCE_ONLY',
  CONTRAINDICATED_OR_NOT_RECOMMENDED: 'CONTRAINDICATED_OR_NOT_RECOMMENDED',
});

export const CONDITIONAL_ALERT_TEXT =
  'Insufficient clinical information for a definitive patient-specific dose. Verify the stated eligibility criteria before prescribing.';

export const UNIVERSAL_CDSS_DISCLAIMER =
  'This is a clinical decision support tool, not a prescribing order or clinical approval. Verify patient-specific eligibility and treatment decisions before prescribing.';

const clean = (v) => String(v ?? '').trim();
const lower = (v) => clean(v).toLowerCase();
const upper = (v) => clean(v).toUpperCase();

function num(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const s = clean(value);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function explicitBool(value) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  const u = upper(value);
  if (['YES', 'TRUE', '1'].includes(u)) return true;
  if (['NO', 'FALSE', '0'].includes(u)) return false;
  return null;
}

/**
 * Separates ingredient from brand/manufacturer/formulation and resolves generic
 * inheritance without ever guessing an active ingredient from an unknown brand name.
 */
export function resolveIndiaProductSelection({
  ingredient,
  selectionMode = 'primary',
  productProfile = null,
  brandName = '',
  manufacturer = '',
  formulation = '',
  strengthMg = null,
  clinicianConfirmedIngredient = false,
} = {}) {
  const canonicalIngredient = lower(ingredient);
  const primary = INDIA_PRIMARY_PRODUCTS[canonicalIngredient] || null;

  if (!primary) {
    return {
      resolved: false,
      activeIngredient: null,
      brandName: clean(brandName) || null,
      manufacturer: clean(manufacturer) || null,
      formulation: clean(formulation) || null,
      availableStrengthsMg: [],
      approvedIndications: [],
      productProfile: null,
      selectionMode,
      isGenericInherited: false,
      productRestrictions: ['Unknown active ingredient. Select Apixaban, Rivaroxaban, Dabigatran, or Edoxaban explicitly.'],
      provenance: null,
      reason: 'UNRECOGNIZED_ACTIVE_INGREDIENT',
    };
  }

  const normalizedBrand = lower(brandName).replace(/[™®]/g, '').replace(/\s+/g, ' ');
  const bareBrand = normalizedBrand.replace(/(?:\s+|[-–]\s*)\d+(?:\.\d+)?(?:\s*mg)?$/i, '').trim();

  if (selectionMode === 'custom_brand') {
    const knownBrandEntry = findBrandEntryByAlias(bareBrand);
    const knownMappedIngredient = knownBrandEntry ? knownBrandEntry.ingredientKey : null;
    if (knownMappedIngredient && knownMappedIngredient !== canonicalIngredient) {
      return {
        resolved: false,
        activeIngredient: canonicalIngredient,
        brandName: clean(brandName),
        manufacturer: clean(manufacturer) || 'Unspecified',
        formulation: clean(formulation) || primary.formulation,
        availableStrengthsMg: primary.availableStrengthsMg,
        approvedIndications: primary.approvedIndications,
        productProfile: null,
        selectionMode,
        isGenericInherited: false,
        productRestrictions: [
          `Brand "${clean(brandName)}" maps to ${knownMappedIngredient}, contradicting selected ingredient ${primary.activeIngredient}.`,
        ],
        provenance: primary.sourceDocument,
        reason: 'BRAND_INGREDIENT_MISMATCH',
      };
    }

    if (!clinicianConfirmedIngredient || !clean(brandName)) {
      return {
        resolved: false,
        activeIngredient: canonicalIngredient,
        brandName: clean(brandName) || null,
        manufacturer: clean(manufacturer) || 'Clinician-entered',
        formulation: clean(formulation) || primary.formulation,
        availableStrengthsMg: primary.availableStrengthsMg,
        approvedIndications: primary.approvedIndications,
        productProfile: null,
        selectionMode,
        isGenericInherited: false,
        productRestrictions: [
          'Never infer active ingredient from an unrecognized brand name alone. Clinician confirmation of active ingredient, formulation, and strength is required.',
        ],
        provenance: primary.sourceDocument,
        reason: 'UNRECOGNIZED_BRAND_ACTIVE_INGREDIENT_CONFIRMATION_REQUIRED',
      };
    }
  }

  const isGeneric = selectionMode === 'generic' || selectionMode === 'custom_brand';
  const resolvedProfile = productProfile || (isGeneric ? `${canonicalIngredient.toUpperCase()}_GENERIC_INHERITED` : primary.profileId);
  const restrictionEntry = findBrandRestrictionsByProfile(resolvedProfile);
  const parsedStrength = num(strengthMg);

  return {
    resolved: true,
    activeIngredient: primary.activeIngredient,
    brandName: isGeneric ? (clean(brandName) || `Generic ${primary.activeIngredient}`) : primary.brandName,
    manufacturer: isGeneric ? (clean(manufacturer) || 'Clinician-confirmed Indian manufacturer') : primary.manufacturer,
    formulation: clean(formulation) || primary.formulation,
    availableStrengthsMg: parsedStrength ? [parsedStrength] : primary.availableStrengthsMg,
    approvedIndications: primary.approvedIndications,
    productProfile: resolvedProfile,
    selectionMode,
    isGenericInherited: isGeneric,
    genericInheritanceAllowed: primary.genericInheritanceAllowed,
    overrideMode: restrictionEntry?.overrideMode || null,
    productRestrictions: restrictionEntry?.restrictions || primary.productRestrictions,
    provenance: {
      sourceDocument: primary.sourceDocument,
      sourceRevisionDate: primary.sourceRevisionDate,
      documentAuthenticated: primary.documentAuthenticated,
      evidenceVerificationStatus: primary.evidenceVerificationStatus,
    },
    reason: null,
  };
}

function findRule(ruleId) {
  return INDIA_HYBRID_EVIDENCE_RULES.find((r) => r.ruleId === ruleId) || null;
}

function deriveCardSubtype({ status, holdCategory, conditionalRegimens }) {
  if (status === HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED) {
    return HYBRID_RESULT_SUBTYPES.CONFIRMED_PATIENT_SPECIFIC_NUMERICAL_DOSE;
  }
  if (status === HYBRID_RESULT_STATES.CONDITIONAL_DOSING) {
    if (Array.isArray(conditionalRegimens) && conditionalRegimens.length > 1) {
      return HYBRID_RESULT_SUBTYPES.MULTIPLE_EVIDENCE_SUPPORTED_CONDITIONAL_OPTIONS;
    }
    if (Array.isArray(conditionalRegimens) && conditionalRegimens.length === 1) {
      return HYBRID_RESULT_SUBTYPES.CONDITIONAL_NUMERICAL_REGIMEN;
    }
    return HYBRID_RESULT_SUBTYPES.CONDITIONAL_ELIGIBILITY_WITHOUT_NUMERICAL_DOSE;
  }
  if (status === HYBRID_RESULT_STATES.CONTRAINDICATED_OR_NOT_RECOMMENDED) {
    return holdCategory === HOLD_TAXONOMY.CLINICALLY_NECESSARY_SPECIALIST_REVIEW
      ? HYBRID_RESULT_SUBTYPES.NOT_RECOMMENDED
      : HYBRID_RESULT_SUBTYPES.CONTRAINDICATED;
  }
  if (holdCategory === HOLD_TAXONOMY.CONFLICTING_PRESCRIBING_INFORMATION || holdCategory === HOLD_TAXONOMY.BRAND_VERIFICATION_ISSUE) {
    return HYBRID_RESULT_SUBTYPES.CONFLICTING_EVIDENCE;
  }
  if (holdCategory === HOLD_TAXONOMY.UNSUPPORTED_INDICATION || holdCategory === HOLD_TAXONOMY.CLINICALLY_NECESSARY_SPECIALIST_REVIEW) {
    return HYBRID_RESULT_SUBTYPES.SPECIALIST_REVIEW_REQUIRED;
  }
  if (holdCategory === HOLD_TAXONOMY.MISSING_PATIENT_INFORMATION) {
    return HYBRID_RESULT_SUBTYPES.MISSING_ESSENTIAL_CLINICAL_INFORMATION;
  }
  return HYBRID_RESULT_SUBTYPES.GENERAL_REFERENCE_REGIMEN;
}

function buildOutcome({
  ingredient,
  status,
  subtype = null,
  treatmentPhase = null,
  dose = null,
  frequency = null,
  administrationInstructions = [],
  clinicalReasoning = [],
  doseAdjustmentCriteria = [],
  missingInformation = [],
  followUpQuestions = [],
  conditionalRegimens = [],
  alerts = [],
  rule = null,
  productSelection,
  verificationOverride = null,
  holdCategory = null,
  crcl = null,
  indication = null,
}) {
  const safeAlerts = [...alerts];
  if (status === HYBRID_RESULT_STATES.CONDITIONAL_DOSING && !safeAlerts.includes(CONDITIONAL_ALERT_TEXT)) {
    safeAlerts.unshift(CONDITIONAL_ALERT_TEXT);
  }
  if (!safeAlerts.includes(UNIVERSAL_CDSS_DISCLAIMER)) {
    safeAlerts.push(UNIVERSAL_CDSS_DISCLAIMER);
  }

  const resolvedHoldCategory =
    status === HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED
      ? null
      : holdCategory ||
        (status === HYBRID_RESULT_STATES.CONTRAINDICATED_OR_NOT_RECOMMENDED
          ? HOLD_TAXONOMY.CONTRAINDICATION
          : status === HYBRID_RESULT_STATES.CONDITIONAL_DOSING
            ? HOLD_TAXONOMY.MISSING_PATIENT_INFORMATION
            : HOLD_TAXONOMY.MISSING_EVIDENCE);

  const rawCond = status === HYBRID_RESULT_STATES.CONDITIONAL_DOSING ? conditionalRegimens : [];
  const resolvedPhase = treatmentPhase || rule?.treatmentPhase || 'UNSPECIFIED';
  const resolvedInd = indication || rule?.indication || 'UNSPECIFIED';
  const resolvedSourceDoc = rule?.sourceDocument || productSelection?.provenance?.sourceDocument || 'Indian prescribing evidence';
  const normalizedConditional = rawCond.map((opt) => {
    const matchMg = String(opt?.dose || '').match(/(\d+(?:\.\d+)?)\s*mg/i);
    return {
      dose: opt?.dose || null,
      doseMg: matchMg ? Number(matchMg[1]) : null,
      unit: matchMg ? 'mg' : null,
      frequency: opt?.frequency || null,
      indication: opt?.indication || resolvedInd,
      treatmentPhase: opt?.treatmentPhase || resolvedPhase,
      evidenceReference: opt?.evidenceReference || resolvedSourceDoc,
      condition: opt?.condition || '',
      eligibilityConditions: Array.isArray(opt?.eligibilityConditions)
        ? opt.eligibilityConditions
        : opt?.condition
          ? [opt.condition]
          : [],
    };
  });
  const resolvedSubtype = subtype || deriveCardSubtype({ status, holdCategory: resolvedHoldCategory, conditionalRegimens: normalizedConditional });

  const outcome = {
    drug: ingredient,
    activeIngredient: productSelection?.activeIngredient || ingredient,
    clinicalRegion: 'INDIA',
    status,
    subtype: resolvedSubtype,
    treatmentPhase: resolvedPhase,
    holdCategory: resolvedHoldCategory,
    dose: status === HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED ? dose : null,
    frequency: status === HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED ? frequency : null,
    administrationInstructions,
    treatmentGuidance: buildTreatmentDurationAndAdminGuidance({
      ingredient,
      indication: indication || rule?.indication || '',
      treatmentPhase: resolvedPhase,
      dose: status === HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED ? dose : null,
      crcl,
    }),
    clinicalReasoning,
    doseAdjustmentCriteria,
    missingInformation,
    followUpQuestions: followUpQuestions.length ? followUpQuestions : missingInformation.map((m) => `Verify: ${m}`),
    conditionalRegimens: normalizedConditional,
    alerts: safeAlerts,
    productContext: {
      brandName: productSelection?.brandName || null,
      manufacturer: productSelection?.manufacturer || null,
      formulation: productSelection?.formulation || null,
      availableStrengthsMg: productSelection?.availableStrengthsMg || [],
      productProfile: productSelection?.productProfile || null,
      isGenericInherited: Boolean(productSelection?.isGenericInherited),
      restrictions: productSelection?.productRestrictions || [],
    },
    evidenceTraceability: {
      ruleId: rule?.ruleId || null,
      activeIngredient: rule?.activeIngredient || productSelection?.activeIngredient || ingredient,
      clinicalRegion: 'INDIA',
      applicableProductProfile: rule?.applicableProductProfile || productSelection?.productProfile || null,
      indication: rule?.indication || null,
      treatmentPhase: resolvedPhase,
      eligibilityConditions: rule?.eligibilityConditions || [],
      contraindications: rule?.contraindications || [],
      sourceDocument: rule?.sourceDocument || productSelection?.provenance?.sourceDocument || null,
      sourceRevisionDate: rule?.sourceRevisionDate || productSelection?.provenance?.sourceRevisionDate || null,
      sourcePage: rule?.sourcePage || null,
      exactSourceSection: rule?.exactSourceSection || null,
      evidenceVerificationStatus:
        verificationOverride ||
        rule?.evidenceVerificationStatus ||
        productSelection?.provenance?.evidenceVerificationStatus ||
        EVIDENCE_VERIFICATION_STATUS.EVIDENCE_GAP_MANUAL_REVIEW_ONLY,
      clinicalApprovalStatus: rule?.clinicalApprovalStatus || CLINICAL_APPROVAL_STATUS.CLINICAL_RELEASE_REVIEW_PENDING,
      ruleVersion: rule?.ruleVersion || HYBRID_ENGINE_VERSION,
      ruleLifecycleStage: rule?.ruleLifecycleStage || 'REFERENCE_ONLY',
      executable: Boolean(rule?.executable) && status === HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
    },
    requiresClinicianApproval: true,
    automatedPrescribing: false,
    notAnOrder: true,
  };
  outcome.outputFlags = buildCardOutputFlags(outcome);
  return outcome;
}

function resolveVtePhase(clinicalInfo = {}, ingredient) {
  const rawPhase = upper(clinicalInfo.treatmentPhase);
  const priorDone = explicitBool(clinicalInfo.priorVteTreatmentCompleted);
  const months = num(clinicalInfo.completedTreatmentMonths);
  if (rawPhase === 'EXTENDED' || priorDone === true) {
    if (priorDone !== true || months === null || months < 6) {
      return 'EXTENDED_PREREQUISITE_UNMET';
    }
    if (months !== null && months >= 6) return 'EXTENDED';
  }
  if (ingredient === 'apixaban') {
    const day = num(clinicalInfo.apixabanTreatmentDay);
    if (day !== null && day >= 1) return day <= 7 ? 'INITIAL' : 'CONTINUATION';
    if (rawPhase === 'INITIAL') return 'INITIAL';
    if (rawPhase === 'CONTINUATION') return 'CONTINUATION';
    return 'UNSPECIFIED';
  }
  if (ingredient === 'rivaroxaban') {
    const day = num(clinicalInfo.rivaroxabanTreatmentDay);
    if (day !== null && day >= 1) return day <= 21 ? 'INITIAL' : 'CONTINUATION';
    if (rawPhase === 'INITIAL') return 'INITIAL';
    if (rawPhase === 'CONTINUATION') return 'CONTINUATION';
    return 'UNSPECIFIED';
  }
  return rawPhase || 'UNSPECIFIED';
}

export function evaluateApixabanIndiaHybrid(ctx) {
  const product = ctx.products.apixaban;
  const admin = ['Swallow 2.5 mg or 5 mg tablets with or without food. Do not double missed dose.'];

  if (product.overrideMode === 'HOLD_RENAL_CONFLICT' || !product.resolved) {
    return buildOutcome({
      ingredient: 'Apixaban',
      status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
      holdCategory: product.resolved ? HOLD_TAXONOMY.CONFLICTING_PRESCRIBING_INFORMATION : HOLD_TAXONOMY.BRAND_VERIFICATION_ISSUE,
      administrationInstructions: admin,
      clinicalReasoning: product.productRestrictions,
      alerts: ['Apixaban generic/product identity conflict must be reconciled before definitive dosing.'],
      productSelection: product,
      verificationOverride: EVIDENCE_VERIFICATION_STATUS.CONFLICT_REQUIRES_REVIEW,
    });
  }

  if (product.isGenericInherited && !product.genericInheritanceAllowed) {
    return buildOutcome({
      ingredient: 'Apixaban',
      status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
      holdCategory: HOLD_TAXONOMY.BRAND_VERIFICATION_ISSUE,
      administrationInstructions: admin,
      clinicalReasoning: ['Generic inheritance requires confirmed Indian generic status.'],
      productSelection: product,
    });
  }

  const crcl = ctx.crcl;
  if (ctx.dialysis === true || (crcl !== null && crcl < 15)) {
    return buildOutcome({
      ingredient: 'Apixaban',
      status: HYBRID_RESULT_STATES.CONTRAINDICATED_OR_NOT_RECOMMENDED,
      holdCategory: HOLD_TAXONOMY.CONTRAINDICATION,
      administrationInstructions: admin,
      clinicalReasoning: ['Pfizer India Eliquis PI does not recommend routine use when CrCl <15 mL/min or on dialysis.'],
      alerts: ['Renal exclusion triggered: CrCl <15 mL/min or dialysis requires specialist nephrology/anticoagulation review.'],
      rule: findRule('IN_HYB_API_NVAF_STD_01'),
      productSelection: product,
    });
  }

  if (ctx.indication === 'NVAF') {
    const metAge = ctx.age !== null ? ctx.age >= 80 : null;
    const metWeight = ctx.weightKg !== null ? ctx.weightKg <= 60 : null;
    const metScr = ctx.creatinineMgDl !== null ? ctx.creatinineMgDl >= 1.5 : null;
    const guaranteedReduced = [metAge === true, metWeight === true, metScr === true].filter(Boolean).length >= 2;
    const guaranteedStandard = [metAge === false, metWeight === false, metScr === false].filter(Boolean).length >= 2;
    const canResolve2Of3 = guaranteedReduced || guaranteedStandard || (metAge !== null && metWeight !== null && metScr !== null);

    const missing = [];
    if (crcl === null) missing.push('Cockcroft-Gault CrCl (>=15 mL/min verification)');
    if (!canResolve2Of3) {
      if (metAge === null) missing.push('Patient age (to verify >=80 years criterion)');
      if (metWeight === null) missing.push('Body weight in kg (to verify <=60 kg criterion)');
      if (metScr === null) missing.push('Serum creatinine in mg/dL (to verify >=1.5 mg/dL criterion)');
    }

    if (crcl !== null && crcl < 30 && crcl >= 15 && !ctx.renalCautionConfirmed) {
      missing.push('CrCl 15-29 mL/min caution confirmation for NVAF (Pfizer India §4.2)');
    }

    if (missing.length > 0) {
      const metCount = [metAge === true, metWeight === true, metScr === true].filter(Boolean).length;

      return buildOutcome({
        ingredient: 'Apixaban',
        status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
        holdCategory: HOLD_TAXONOMY.MISSING_PATIENT_INFORMATION,
        administrationInstructions: admin,
        clinicalReasoning: [
          `Confirmed ${metCount} of 3 NVAF reduction criteria so far (age >=80, weight <=60 kg, SCr >=1.5 mg/dL).`,
          'Missing parameters could alter either CrCl >=15 mL/min eligibility or the final 2-of-3 dose-reduction decision.',
        ],
        doseAdjustmentCriteria: ['2 of 3 required for 2.5 mg BID: Age >=80 years, Weight <=60 kg, SCr >=1.5 mg/dL.'],
        missingInformation: missing,
        conditionalRegimens: [
          { dose: '5 mg', frequency: 'Twice daily', condition: 'If fewer than 2 of 3 reduction criteria apply AND CrCl >=15 mL/min (non-dialysis).' },
          { dose: '2.5 mg', frequency: 'Twice daily', condition: 'If >=2 of 3 reduction criteria apply (or CrCl 15-29 mL/min per India PI severe renal caution review).' },
        ],
        alerts: ['Verify missing renal/anthropometric inputs before selecting 5 mg BID vs 2.5 mg BID.'],
        rule: findRule('IN_HYB_API_NVAF_STD_01'),
        productSelection: product,
      });
    }

    const metCount = [metAge === true, metWeight === true, metScr === true].filter(Boolean).length;
    const isReduced = guaranteedReduced || (crcl >= 15 && crcl < 30);
    const rule = findRule(isReduced ? 'IN_HYB_API_NVAF_RED_02' : 'IN_HYB_API_NVAF_STD_01');
    return buildOutcome({
      ingredient: 'Apixaban',
      status: HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
      dose: isReduced ? '2.5 mg' : '5 mg',
      frequency: 'Twice daily',
      administrationInstructions: admin,
      clinicalReasoning: [
        isReduced
          ? `Reduced dose triggered (${metCount}/3 confirmed reduction criteria; CrCl ${crcl.toFixed(1)} mL/min).`
          : `Standard NVAF dose supported (fewer than 2/3 reduction criteria possible; CrCl ${crcl.toFixed(1)} mL/min).`,
        product.isGenericInherited ? 'Applied via clinician-confirmed generic ingredient inheritance.' : 'Applied using Pfizer India Eliquis PI (LPDELI042025).',
      ],
      doseAdjustmentCriteria: ['Age >=80 yr', 'Weight <=60 kg', 'SCr >=1.5 mg/dL (requires >=2 of 3 for 2.5 mg BID).'],
      alerts: crcl < 30 ? ['CrCl 15-29 mL/min: limited clinical experience in Pfizer India PI; monitor closely for bleeding.'] : [],
      rule,
      productSelection: product,
    });
  }

  if (['DVT', 'PE', 'EXTENDED_VTE'].includes(ctx.indication)) {
    const resolvedPhase = resolveVtePhase(ctx.clinicalInfo, 'apixaban');
    const priorDone = explicitBool(ctx.clinicalInfo?.priorVteTreatmentCompleted);
    const months = num(ctx.clinicalInfo?.completedTreatmentMonths);
    const extPrereqUnmet =
      resolvedPhase === 'EXTENDED_PREREQUISITE_UNMET' ||
      (ctx.indication === 'EXTENDED_VTE' && (priorDone !== true || months === null || months < 6));
    const phase = ctx.indication === 'EXTENDED_VTE'
      ? (extPrereqUnmet ? 'EXTENDED_PREREQUISITE_UNMET' : 'EXTENDED')
      : resolvedPhase;
    if (crcl === null) {
      return buildOutcome({
        ingredient: 'Apixaban',
        status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
        administrationInstructions: admin,
        clinicalReasoning: ['Cockcroft-Gault CrCl is missing; cannot rule out CrCl <15 mL/min exclusion.'],
        missingInformation: ['Serum creatinine / weight / age for Cockcroft-Gault CrCl >=15 mL/min verification'],
        conditionalRegimens: [
          { dose: '10 mg', frequency: 'Twice daily (days 1-7)', condition: 'If acute DVT/PE days 1-7 and CrCl >=15 mL/min.' },
          { dose: '5 mg', frequency: 'Twice daily (day 8+)', condition: 'If acute DVT/PE day >=8 and CrCl >=15 mL/min.' },
          { dose: '2.5 mg', frequency: 'Twice daily', condition: 'If extended prevention after >=6 months of prior VTE therapy.' },
        ],
        rule: findRule('IN_HYB_API_VTE_INIT_03'),
        productSelection: product,
      });
    }

    if (phase === 'EXTENDED_PREREQUISITE_UNMET') {
      return buildOutcome({
        ingredient: 'Apixaban',
        status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
        administrationInstructions: admin,
        clinicalReasoning: ['Extended recurrent VTE prevention (2.5 mg BID) requires >=6 months of prior acute VTE treatment completion (Pfizer India LPDELI042025 §4.2).'],
        doseAdjustmentCriteria: ['Acute continuation 5 mg BID applies until >=6 months prior VTE treatment is completed; extended 2.5 mg BID applies thereafter.'],
        missingInformation: ['Confirmation of >=6 months completed prior acute VTE therapy'],
        conditionalRegimens: [
          { dose: '5 mg', frequency: 'Twice daily', condition: 'If still completing initial/continuation VTE treatment (<6 months elapsed after day 7).' },
          { dose: '2.5 mg', frequency: 'Twice daily', condition: 'Only after >=6 months of prior VTE treatment is completed.' },
        ],
        rule: findRule('IN_HYB_API_VTE_EXT_05'),
        productSelection: product,
        crcl,
        indication: ctx.indication,
      });
    }

    if (phase === 'UNSPECIFIED') {
      return buildOutcome({
        ingredient: 'Apixaban',
        status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
        administrationInstructions: admin,
        clinicalReasoning: ['Acute VTE treatment day / phase is not specified. NVAF reduction criteria are never applied to acute VTE.'],
        doseAdjustmentCriteria: ['Days 1-7: 10 mg BID; after day 7: 5 mg BID; after >=6 months completed therapy: 2.5 mg BID.'],
        missingInformation: ['Acute VTE treatment day (days 1-7 vs >7) or >=6 months completed treatment confirmation'],
        conditionalRegimens: [
          { dose: '10 mg', frequency: 'Twice daily', condition: 'Acute DVT/PE days 1-7.' },
          { dose: '5 mg', frequency: 'Twice daily', condition: 'Acute DVT/PE after day 7.' },
          { dose: '2.5 mg', frequency: 'Twice daily', condition: 'Extended recurrent VTE prevention after >=6 months therapy.' },
        ],
        rule: findRule('IN_HYB_API_VTE_INIT_03'),
        productSelection: product,
      });
    }

    if (phase === 'INITIAL') {
      return buildOutcome({
        ingredient: 'Apixaban',
        status: HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
        dose: '10 mg',
        frequency: 'Twice daily (for 7 days)',
        administrationInstructions: admin,
        clinicalReasoning: [`Acute ${ctx.indication} initial phase (days 1-7); CrCl ${crcl.toFixed(1)} mL/min.`],
        doseAdjustmentCriteria: ['Transition to 5 mg twice daily on day 8.'],
        alerts: crcl < 30 ? ['CrCl 15-29 mL/min: monitor closely under specialist oversight.'] : [],
        rule: findRule('IN_HYB_API_VTE_INIT_03'),
        productSelection: product,
      });
    }

    if (phase === 'CONTINUATION') {
      return buildOutcome({
        ingredient: 'Apixaban',
        status: HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
        dose: '5 mg',
        frequency: 'Twice daily',
        administrationInstructions: admin,
        clinicalReasoning: [`${ctx.indication} continuation phase (after day 7); CrCl ${crcl.toFixed(1)} mL/min.`],
        doseAdjustmentCriteria: ['Re-assess after 6 months for extended prevention (2.5 mg twice daily).'],
        rule: findRule('IN_HYB_API_VTE_CONT_04'),
        productSelection: product,
      });
    }

    return buildOutcome({
      ingredient: 'Apixaban',
      status: HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
      dose: '2.5 mg',
      frequency: 'Twice daily',
      administrationInstructions: admin,
      clinicalReasoning: ['Extended recurrent VTE prevention after >=6 completed months of prior therapy.'],
      doseAdjustmentCriteria: ['Standard 2.5 mg BID extended VTE dose (Pfizer India §4.2).'],
      rule: findRule('IN_HYB_API_VTE_EXT_05'),
      productSelection: product,
    });
  }

  return buildOutcome({
    ingredient: 'Apixaban',
    status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
    administrationInstructions: admin,
    clinicalReasoning: ['Indication requires verified adult pathway (NVAF, DVT, PE, or Extended VTE).'],
    productSelection: product,
  });
}

export function evaluateRivaroxabanIndiaHybrid(ctx) {
  const product = ctx.products.rivaroxaban;
  const admin = ['15 mg and 20 mg tablets MUST be taken with food. Never double a once-daily dose.'];

  if (!product.resolved) {
    return buildOutcome({
      ingredient: 'Rivaroxaban',
      status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
      holdCategory: HOLD_TAXONOMY.BRAND_VERIFICATION_ISSUE,
      administrationInstructions: admin,
      clinicalReasoning: product.productRestrictions,
      alerts: ['Unrecognized brand/product identity; clinician ingredient confirmation required.'],
      productSelection: product,
    });
  }

  const crcl = ctx.crcl;
  if (ctx.dialysis === true || (crcl !== null && crcl < 15)) {
    return buildOutcome({
      ingredient: 'Rivaroxaban',
      status: HYBRID_RESULT_STATES.CONTRAINDICATED_OR_NOT_RECOMMENDED,
      holdCategory: HOLD_TAXONOMY.CONTRAINDICATION,
      administrationInstructions: admin,
      clinicalReasoning: ['Bayer India Xarelto and Abbott Rivaxa both do not recommend use when CrCl <15 mL/min.'],
      alerts: ['Renal exclusion: CrCl <15 mL/min is not recommended for rivaroxaban in Indian prescribing information.'],
      rule: findRule('IN_HYB_RIV_NVAF_STD_06'),
      productSelection: product,
    });
  }

  if (ctx.indication === 'PE' || product.overrideMode === 'RIVAXA_ACUTE_PE_HOLD') {
    if (ctx.indication === 'PE') {
      return buildOutcome({
        ingredient: 'Rivaroxaban',
        status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
        holdCategory: HOLD_TAXONOMY.CONFLICTING_PRESCRIBING_INFORMATION,
        administrationInstructions: admin,
        clinicalReasoning: [
          'Acute PE authorization gap: Bayer Xarelto 15/20 mg Indian insert §4.1 names DVT treatment and recurrence prevention without verified acute PE authorization, and Abbott Rivaxa has CDSCO acute PE hold (INDIA109_RIVAXA_PE_INDICATION_HOLD).',
        ],
        alerts: ['Acute PE regimen suppressed under Indian product scope controls; requires clinician review of controlled label authorization.'],
        rule: findRule('IN_HYB_RIV_PE_HOLD_10'),
        productSelection: product,
        verificationOverride: EVIDENCE_VERIFICATION_STATUS.CONFLICT_REQUIRES_REVIEW,
      });
    }
  }

  if (ctx.indication === 'NVAF') {
    if (crcl === null) {
      return buildOutcome({
        ingredient: 'Rivaroxaban',
        status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
        administrationInstructions: admin,
        clinicalReasoning: ['Cockcroft-Gault CrCl is required to select 20 mg OD (>=50 mL/min) vs 15 mg OD (30-49 mL/min).'],
        doseAdjustmentCriteria: ['CrCl >=50 mL/min -> 20 mg OD with food; CrCl 30-49 mL/min -> 15 mg OD with food; CrCl 15-29 requires specialist caution; CrCl <15 contraindicated/not recommended.'],
        missingInformation: ['Cockcroft-Gault CrCl (age, actual body weight, sex, serum creatinine)'],
        conditionalRegimens: [
          { dose: '20 mg', frequency: 'Once daily with food', condition: 'If CrCl >=50 mL/min.' },
          { dose: '15 mg', frequency: 'Once daily with food', condition: 'If CrCl 30-49 mL/min (or 15-29 under specialist caution).' },
        ],
        rule: findRule('IN_HYB_RIV_NVAF_STD_06'),
        productSelection: product,
      });
    }

    if (crcl >= 50) {
      return buildOutcome({
        ingredient: 'Rivaroxaban',
        status: HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
        dose: '20 mg',
        frequency: 'Once daily with food',
        administrationInstructions: admin,
        clinicalReasoning: [`NVAF with CrCl ${crcl.toFixed(1)} mL/min (>=50 mL/min) supports Bayer India Xarelto 20 mg OD.`],
        doseAdjustmentCriteria: ['Take 20 mg with food; reduce to 15 mg OD if CrCl declines to 30-49 mL/min.'],
        rule: findRule('IN_HYB_RIV_NVAF_STD_06'),
        productSelection: product,
      });
    }

    if (crcl >= 30) {
      return buildOutcome({
        ingredient: 'Rivaroxaban',
        status: HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
        dose: '15 mg',
        frequency: 'Once daily with food',
        administrationInstructions: admin,
        clinicalReasoning: [`NVAF with moderate renal impairment (CrCl ${crcl.toFixed(1)} mL/min in 30-49 range) triggers 15 mg OD.`],
        doseAdjustmentCriteria: ['Bayer India §4.2 & Rivaxa PI v5.0 renal adjustment for CrCl 30-49 mL/min.'],
        rule: findRule('IN_HYB_RIV_NVAF_RED_07'),
        productSelection: product,
      });
    }

    return buildOutcome({
      ingredient: 'Rivaroxaban',
      status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
      administrationInstructions: admin,
      clinicalReasoning: [`CrCl ${crcl.toFixed(1)} mL/min (15-29 range): limited clinical data; Bayer India and Rivaxa require specialist caution.`],
      doseAdjustmentCriteria: ['CrCl 15-29 mL/min is not routinely standardized in Indian PI NVAF dosing; consider 15 mg OD only after specialist bleeding-risk adjudication.'],
      missingInformation: ['Specialist severe-renal clinical review confirmation for CrCl 15-29 mL/min'],
      conditionalRegimens: [{ dose: '15 mg', frequency: 'Once daily with food', condition: 'Only after specialist bleeding vs stroke risk approval (CrCl 15-29 caution).' }],
      alerts: ['Severe renal impairment (CrCl 15-29 mL/min): use with caution; specialist review required.'],
      rule: findRule('IN_HYB_RIV_NVAF_RED_07'),
      productSelection: product,
    });
  }

  if (ctx.indication === 'DVT' || ctx.indication === 'EXTENDED_VTE') {
    const resolvedPhase = resolveVtePhase(ctx.clinicalInfo, 'rivaroxaban');
    const priorDone = explicitBool(ctx.clinicalInfo?.priorVteTreatmentCompleted);
    const completedMonths = num(ctx.clinicalInfo?.completedTreatmentMonths);
    const extPrereqUnmet =
      resolvedPhase === 'EXTENDED_PREREQUISITE_UNMET' ||
      (ctx.indication === 'EXTENDED_VTE' && (priorDone !== true || completedMonths === null || completedMonths < 6));
    const phase = ctx.indication === 'EXTENDED_VTE'
      ? (extPrereqUnmet ? 'EXTENDED_PREREQUISITE_UNMET' : 'EXTENDED')
      : resolvedPhase;
    if (phase === 'EXTENDED' || phase === 'EXTENDED_PREREQUISITE_UNMET') {
      const extRisk = upper(ctx.clinicalInfo?.extendedVteRecurrenceRisk);
      if (
        phase === 'EXTENDED' &&
        crcl !== null &&
        crcl >= 50 &&
        priorDone === true &&
        completedMonths !== null && completedMonths >= 6 &&
        ['LOW', 'STANDARD', 'HIGH'].includes(extRisk)
      ) {
        const isHigh = extRisk === 'HIGH';
        return buildOutcome({
          ingredient: 'Rivaroxaban',
          status: HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
          dose: isHigh ? '20 mg' : '10 mg',
          frequency: isHigh ? 'Once daily with food' : 'Once daily (with or without food)',
          administrationInstructions: [isHigh ? '20 mg tablet MUST be taken with food.' : '10 mg may be taken with or without food; reconcile 10 mg pack scope with current insert.'],
          clinicalReasoning: [
            `Extended DVT/PE recurrence prevention after >=6 months therapy (${isHigh ? 'high recurrence risk -> 20 mg OD' : 'standard recurrence risk -> 10 mg OD'}) with CrCl ${crcl.toFixed(1)} mL/min.`,
          ],
          doseAdjustmentCriteria: ['Standard recurrence risk: 10 mg OD; high recurrence risk: 20 mg OD.'],
          alerts: ['Verify exact Indian 10 mg / 20 mg presentation scope against Bayer 10 mg vs 15/20 mg inserts.'],
          rule: findRule('IN_HYB_RIV_VTE_EXT_11'),
          productSelection: product,
        });
      }
      return buildOutcome({
        ingredient: 'Rivaroxaban',
        status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
        holdCategory: crcl !== null && crcl < 50 ? HOLD_TAXONOMY.CONFLICTING_PRESCRIBING_INFORMATION : HOLD_TAXONOMY.MISSING_PATIENT_INFORMATION,
        administrationInstructions: ['10 mg may be taken with or without food; 20 mg must be taken with food.'],
        clinicalReasoning: [
          'Extended recurrent DVT/PE prevention after >=6 months depends on individual recurrence risk (10 mg OD vs 20 mg OD) and CrCl >=50 mL/min (CrCl 15-49 requires Rivaxa vs Bayer reconciliation).',
        ],
        doseAdjustmentCriteria: ['Standard extended prevention: 10 mg OD; high recurrence risk: 20 mg OD.'],
        missingInformation: [
          ...(crcl === null || crcl < 50 ? ['CrCl >=50 mL/min confirmation (CrCl 15-49 requires PK risk adjudication)'] : []),
          ...(priorDone !== true || completedMonths === null || completedMonths < 6 ? ['Confirmation of completed prior VTE treatment and at least 6 months of therapy'] : []),
          ...(!['LOW', 'STANDARD', 'HIGH'].includes(extRisk) ? ['Individualized VTE recurrence risk level (STANDARD/LOW -> 10 mg OD vs HIGH -> 20 mg OD)'] : []),
        ],
        conditionalRegimens: [
          { dose: '10 mg', frequency: 'Once daily', condition: 'Routine extended prevention after >=6 months (confirm 10 mg pack scope).' },
          { dose: '20 mg', frequency: 'Once daily with food', condition: 'Patients at high risk for recurrent DVT/PE after individualized assessment.' },
        ],
        rule: findRule('IN_HYB_RIV_VTE_EXT_11'),
        productSelection: product,
        verificationOverride: EVIDENCE_VERIFICATION_STATUS.CONFLICT_REQUIRES_REVIEW,
      });
    }

    if (crcl === null) {
      return buildOutcome({
        ingredient: 'Rivaroxaban',
        status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
        administrationInstructions: admin,
        clinicalReasoning: ['DVT phase and CrCl are required to determine 15 mg BID (days 1-21) vs 20 mg OD (day 22+).'],
        missingInformation: ['Cockcroft-Gault CrCl >=15 mL/min and DVT treatment day (1-21 vs >=22)'],
        conditionalRegimens: [
          { dose: '15 mg', frequency: 'Twice daily with food', condition: 'Acute DVT days 1-21 (CrCl >=30; caution 15-29).' },
          { dose: '20 mg', frequency: 'Once daily with food', condition: 'Acute DVT day >=22 with CrCl >=50.' },
        ],
        rule: findRule('IN_HYB_RIV_DVT_INIT_08'),
        productSelection: product,
      });
    }

    if (phase === 'UNSPECIFIED') {
      return buildOutcome({
        ingredient: 'Rivaroxaban',
        status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
        administrationInstructions: admin,
        clinicalReasoning: ['DVT treatment day is missing (days 1-21 initial phase vs day >=22 continuation).'],
        missingInformation: ['DVT treatment day (days 1-21 vs >=22)'],
        conditionalRegimens: [
          { dose: '15 mg', frequency: 'Twice daily with food', condition: 'Days 1-21.' },
          { dose: '20 mg', frequency: 'Once daily with food', condition: 'From day 22 (CrCl >=50; CrCl 15-49 requires label reconciliation).' },
        ],
        rule: findRule('IN_HYB_RIV_DVT_INIT_08'),
        productSelection: product,
      });
    }

    if (phase === 'INITIAL') {
      if (crcl < 30) {
        return buildOutcome({
          ingredient: 'Rivaroxaban',
          status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
          administrationInstructions: admin,
          clinicalReasoning: [`CrCl ${crcl.toFixed(1)} mL/min (15-29): initial 15 mg BID requires specialist caution in Indian inserts.`],
          missingInformation: ['Specialist severe-renal clinical approval for CrCl 15-29 mL/min'],
          conditionalRegimens: [{ dose: '15 mg', frequency: 'Twice daily with food (days 1-21)', condition: 'With specialist severe-renal surveillance.' }],
          rule: findRule('IN_HYB_RIV_DVT_INIT_08'),
          productSelection: product,
        });
      }
      return buildOutcome({
        ingredient: 'Rivaroxaban',
        status: HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
        dose: '15 mg',
        frequency: 'Twice daily with food (days 1-21)',
        administrationInstructions: admin,
        clinicalReasoning: [`Acute DVT initial phase (days 1-21) with CrCl ${crcl.toFixed(1)} mL/min.`],
        doseAdjustmentCriteria: ['Switch to once-daily continuation dosing on day 22.'],
        rule: findRule('IN_HYB_RIV_DVT_INIT_08'),
        productSelection: product,
      });
    }

    // CONTINUATION / MAINTENANCE
    const isBayerExact = product.productProfile === 'BAYER_XARELTO_INDIA' && !product.isGenericInherited;
    if (crcl < 30 || (crcl < 50 && !isBayerExact)) {
      return buildOutcome({
        ingredient: 'Rivaroxaban',
        status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
        holdCategory: crcl < 30 ? HOLD_TAXONOMY.CLINICALLY_NECESSARY_SPECIALIST_REVIEW : HOLD_TAXONOMY.CONFLICTING_PRESCRIBING_INFORMATION,
        administrationInstructions: admin,
        clinicalReasoning: [
          crcl < 30
            ? `Severe renal impairment (CrCl ${crcl.toFixed(1)} mL/min in 15-29 range): requires specialist review.`
            : `Product-specific CrCl ${crcl.toFixed(1)} mL/min (30-49 range) discrepancy: Abbott Rivaxa §4.2 includes optional PK-modelled 15 mg OD reduction, whereas Bayer India Xarelto maintains 20 mg OD.`,
        ],
        doseAdjustmentCriteria: ['Reconcile exact marketed brand insert (Bayer 20 mg OD vs Rivaxa optional PK 15 mg OD).'],
        missingInformation: ['Brand-specific DVT maintenance CrCl 15-49 reconciliation (Bayer 20 mg OD vs Rivaxa 15 mg OD)'],
        conditionalRegimens: [
          { dose: '20 mg', frequency: 'Once daily with food', condition: 'Bayer India Xarelto continuation (or Rivaxa if recurrence risk outweighs bleeding risk).' },
          { dose: '15 mg', frequency: 'Once daily with food', condition: 'Abbott Rivaxa PK-modelled alternative when bleeding risk outweighs recurrence risk.' },
        ],
        alerts: ['Verify exact brand insert (Bayer Xarelto vs Rivaxa) in moderate-to-severe renal impairment.'],
        rule: findRule('IN_HYB_RIV_DVT_CONT_09'),
        productSelection: product,
        verificationOverride: EVIDENCE_VERIFICATION_STATUS.CONFLICT_REQUIRES_REVIEW,
      });
    }

    return buildOutcome({
      ingredient: 'Rivaroxaban',
      status: HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
      dose: '20 mg',
      frequency: 'Once daily with food (from day 22)',
      administrationInstructions: admin,
      clinicalReasoning: [
        `DVT maintenance (day >=22) with CrCl ${crcl.toFixed(1)} mL/min supports Bayer India Xarelto 20 mg OD.`,
      ],
      doseAdjustmentCriteria: ['Confirm ongoing VTE duration; review at >=6 months for extended prevention.'],
      alerts: crcl < 50 ? ['Bayer 15/20 mg insert specifies 20 mg OD at CrCl 30-49; note Abbott Rivaxa allows PK 15 mg OD if bleeding risk exceeds recurrence risk.'] : [],
      rule: findRule('IN_HYB_RIV_DVT_CONT_09'),
      productSelection: product,
    });
  }

  return buildOutcome({
    ingredient: 'Rivaroxaban',
    status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
    administrationInstructions: admin,
    clinicalReasoning: ['Outside India NVAF / DVT executable pathways.'],
    productSelection: product,
  });
}

export function evaluateDabigatranIndiaHybrid(ctx) {
  const product = ctx.products.dabigatran;
  const admin = ['Swallow hard capsules whole with a full glass of water. NEVER open, chew, or crush capsules (increases bioavailability ~75%).'];

  if (product.overrideMode === 'HOLD_PRODUCT_CONFLICT' || !product.resolved) {
    return buildOutcome({
      ingredient: 'Dabigatran',
      status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
      holdCategory: product.resolved ? HOLD_TAXONOMY.CONFLICTING_PRESCRIBING_INFORMATION : HOLD_TAXONOMY.BRAND_VERIFICATION_ISSUE,
      administrationInstructions: admin,
      clinicalReasoning: product.productRestrictions,
      alerts: ['Dablexa label conflicts (§§4.2 vs 4.3) require reconciliation before conditional or patient-specific dosing.'],
      productSelection: product,
      verificationOverride: EVIDENCE_VERIFICATION_STATUS.CONFLICT_REQUIRES_REVIEW,
    });
  }

  const crcl = ctx.crcl;
  if (ctx.dialysis === true || (crcl !== null && crcl < 30)) {
    return buildOutcome({
      ingredient: 'Dabigatran',
      status: HYBRID_RESULT_STATES.CONTRAINDICATED_OR_NOT_RECOMMENDED,
      holdCategory: HOLD_TAXONOMY.CONTRAINDICATION,
      administrationInstructions: admin,
      clinicalReasoning: [
        'Indian Pradaxa PI §4.3 strictly contraindicates dabigatran when CrCl <30 mL/min. US FDA 75 mg BID (CrCl 15-30) is NOT authorized for automatic Indian use.',
      ],
      alerts: ['Contraindicated in India: CrCl <30 mL/min or dialysis (India Pradaxa §4.3).'],
      rule: findRule('IN_HYB_DAB_NVAF_RED_13'),
      productSelection: product,
    });
  }

  if (product.overrideMode === 'AFOGATRAN_VTE_HOLD_NVAF_CONDITIONAL') {
    if (ctx.indication !== 'NVAF') {
      return buildOutcome({
        ingredient: 'Dabigatran',
        status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
        holdCategory: HOLD_TAXONOMY.CONFLICTING_PRESCRIBING_INFORMATION,
        administrationInstructions: admin,
        clinicalReasoning: ['Torrent Afogatran §4.1 names adult AF without resolving VTE/pediatric posology discrepancy in §4.2 (IN_AFOGATRAN_INDICATION_SCOPE).'],
        alerts: ['Afogatran VTE held under rule-level conflict isolation.'],
        productSelection: product,
        verificationOverride: EVIDENCE_VERIFICATION_STATUS.CONFLICT_REQUIRES_REVIEW,
      });
    }
    return buildOutcome({
      ingredient: 'Dabigatran',
      status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
      holdCategory: HOLD_TAXONOMY.BRAND_VERIFICATION_ISSUE,
      administrationInstructions: admin,
      clinicalReasoning: ['Torrent Afogatran §4.1 identifies adult AF; separated from VTE conflict as conditional pending controlled pack permission verification.'],
      missingInformation: ['Controlled Afogatran product permission verification (separate from VTE scope hold)'],
      conditionalRegimens: [
        { dose: '150 mg', frequency: 'Twice daily (capsule)', condition: 'Adult AF (<75 yr, CrCl >50, no verapamil) once product permission verified.' },
        { dose: '110 mg', frequency: 'Twice daily (capsule)', condition: 'Adult AF >=80 yr, verapamil, or individualized CrCl 30-50 / age 75-79.' },
      ],
      productSelection: product,
    });
  }

  if (!['NVAF', 'DVT', 'PE', 'EXTENDED_VTE'].includes(ctx.indication)) {
    return buildOutcome({
      ingredient: 'Dabigatran',
      status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
      holdCategory: HOLD_TAXONOMY.UNSUPPORTED_INDICATION,
      administrationInstructions: admin,
      clinicalReasoning: ['Select an adult NVAF, DVT, PE, or Extended VTE pathway.'],
      productSelection: product,
    });
  }

  const missing = [];
  if (crcl === null) missing.push('Cockcroft-Gault CrCl >=30 mL/min verification');
  if (ctx.age === null) missing.push('Patient age (checks >=80 mandatory reduction & 75-79 bleeding assessment)');

  const isAcuteVte = ['DVT', 'PE'].includes(ctx.indication);
  const leadDays = num(ctx.clinicalInfo?.initialParenteralDays);
  if ((ctx.indication === 'EXTENDED_VTE' || (isAcuteVte && upper(ctx.clinicalInfo?.treatmentPhase) === 'EXTENDED')) && explicitBool(ctx.clinicalInfo?.priorVteTreatmentCompleted) !== true) {
    missing.push('Explicit confirmation of prior VTE treatment completion for recurrence prevention');
  }
  if (isAcuteVte && (leadDays === null || leadDays < 5)) {
    missing.push('Completion of >=5 days initial parenteral anticoagulation (Pradaxa India VTE requirement)');
  }

  const hasVerapamil = ctx.medNames.some((n) => n.includes('verapamil'));
  const isVte = ['DVT', 'PE', 'EXTENDED_VTE'].includes(ctx.indication);
  const rule = findRule(
    isVte
      ? 'IN_HYB_DAB_VTE_STD_14'
      : (ctx.age >= 80 || hasVerapamil)
        ? 'IN_HYB_DAB_NVAF_RED_13'
        : 'IN_HYB_DAB_NVAF_STD_12'
  );

  const hasExplicitBleedRisk = Boolean(
    ctx.additionalSafety?.euPradaxaGiCondition ||
    ctx.clinicalInfo?.hasbledBleeding === 'Yes' ||
    ctx.priorBleedingHistory
  );
  // Mandatory 110 mg BID triggers (Pradaxa India PI §4.2: age >=80 or concomitant verapamil)
  // take precedence over discretionary dose selection when moderate renal impairment
  // (CrCl 30-50) or age 75-79 / GI risk overlaps.
  const mandatoryReduced =
    (ctx.age !== null && ctx.age >= 80) ||
    hasVerapamil;
  const needsIndividualChoice =
    !mandatoryReduced && (
      (crcl !== null && crcl >= 30 && crcl <= 50) ||
      (ctx.age !== null && ctx.age >= 75 && ctx.age < 80) ||
      hasExplicitBleedRisk
    );

  const bleedSelection = upper(ctx.clinicalInfo?.dabigatranBleedSelection);
  // Clinician preference cannot override mandatory 110 mg safety triggers (age >=80, verapamil)
  // or explicit high bleeding/GI risk when attempting PREFER_150.
  const preferenceConflictsSafety =
    bleedSelection === 'PREFER_150' &&
    (mandatoryReduced || hasExplicitBleedRisk);
  const explicitSelectionResolved =
    missing.length === 0 &&
    needsIndividualChoice &&
    ['PREFER_110', 'PREFER_150'].includes(bleedSelection) &&
    !preferenceConflictsSafety;

  const sourceNotice = 'Guided by authenticated Boehringer Ingelheim Pradaxa India PI (revision 03-Jan-2020); confirm current marketed pack currency before dispensing.';
  const preferenceAlerts = preferenceConflictsSafety
    ? ['Clinician PREFER_150 preference rejected: cannot override mandatory 110 mg safety criteria (age >=80, verapamil) or documented GI/bleeding risk.']
    : [];

  if (missing.length === 0 && (mandatoryReduced || !needsIndividualChoice || explicitSelectionResolved) && crcl >= 30) {
    const isReduced =
      mandatoryReduced ||
      (explicitSelectionResolved && bleedSelection === 'PREFER_110');
    const resolvedRule = findRule(
      isVte
        ? 'IN_HYB_DAB_VTE_STD_14'
        : isReduced
          ? 'IN_HYB_DAB_NVAF_RED_13'
          : 'IN_HYB_DAB_NVAF_STD_12'
    );
    return buildOutcome({
      ingredient: 'Dabigatran',
      status: HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED,
      dose: isReduced ? '110 mg' : '150 mg',
      frequency: 'Twice daily (swallow capsule whole)',
      administrationInstructions: admin,
      clinicalReasoning: [
        isReduced
          ? `Pradaxa India PI §4.2 110 mg BID supported (${ctx.age >= 80 ? 'age >=80 years' : hasVerapamil ? 'concomitant verapamil' : 'clinician individualized high-bleed/GI selection at CrCl ' + crcl.toFixed(1) + ' mL/min'}; CrCl ${crcl.toFixed(1)} mL/min).`
          : `Pradaxa India PI §4.2 standard 150 mg BID supported (${explicitSelectionResolved ? 'clinician individualized low-bleed confirmation, ' : `age ${ctx.age} <75, `}CrCl ${crcl.toFixed(1)} mL/min${isAcuteVte ? `, ${leadDays}-day parenteral lead-in verified` : ''}).`,
        sourceNotice,
      ],
      doseAdjustmentCriteria: [
        '150 mg BID: adult <75 yr, CrCl >50, no verapamil.',
        '110 mg BID: age >=80 yr or verapamil (or individualized CrCl 30-50 / age 75-79 bleeding selection).',
        'Contraindicated if CrCl <30 mL/min.',
      ],
      alerts: [sourceNotice, ...preferenceAlerts],
      rule: resolvedRule,
      productSelection: product,
      crcl,
      indication: ctx.indication,
    });
  }

  const allow150Option = !mandatoryReduced && !hasExplicitBleedRisk;
  const vteLeadInClause = isAcuteVte ? ', and >=5d parenteral lead-in complete' : '';
  const compatibleRegimens = [
    ...(allow150Option ? [{
      dose: '150 mg',
      frequency: 'Twice daily (capsule)',
      condition: `If CrCl >50, age <75 (or low bleeding risk in 75-79 / CrCl 30-50), no verapamil${vteLeadInClause}.`,
    }] : []),
    {
      dose: '110 mg',
      frequency: 'Twice daily (capsule)',
      condition: mandatoryReduced
        ? `Mandatory 110 mg BID (${ctx.age >= 80 ? 'age >=80' : 'concomitant verapamil'})${isAcuteVte ? ' once >=5d parenteral lead-in is verified' : ''}.`
        : hasExplicitBleedRisk
          ? `110 mg BID required/preferred due to documented GI or bleeding risk${isAcuteVte ? ' once >=5d parenteral lead-in is verified' : ''}.`
          : `If age >=80, concomitant verapamil, or elevated bleeding/GI risk in age 75-79 / CrCl 30-50${vteLeadInClause}.`,
    },
  ];

  return buildOutcome({
    ingredient: 'Dabigatran',
    status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
    holdCategory: needsIndividualChoice ? HOLD_TAXONOMY.CLINICALLY_NECESSARY_SPECIALIST_REVIEW : HOLD_TAXONOMY.MISSING_PATIENT_INFORMATION,
    administrationInstructions: admin,
    clinicalReasoning: [
      ...(preferenceAlerts),
      mandatoryReduced
        ? `Mandatory 110 mg BID criteria (${ctx.age >= 80 ? 'age >=80' : 'concomitant verapamil'}) apply; missing prerequisite prevents unique regimen release.`
        : hasExplicitBleedRisk
          ? 'Documented GI or bleeding risk precludes offering standard 150 mg BID; confirm 110 mg BID after individualized bleeding-risk review (India Pradaxa §4.2).'
          : needsIndividualChoice
            ? 'Moderate renal impairment (CrCl 30-50 mL/min), age 75-79 years, or GI/bleeding risk requires individualized thromboembolic vs bleeding choice between 150 mg BID and 110 mg BID (India Pradaxa §4.2).'
            : isAcuteVte
              ? 'Missing acute VTE clinical prerequisite (CrCl >=30, age, or >=5-day parenteral lead-in) prevents unique regimen selection.'
              : 'Missing clinical prerequisite (CrCl >=30 or age) prevents unique regimen selection.',
    ],
    doseAdjustmentCriteria: [
      '150 mg BID: standard adult (<75 yr, CrCl >50, no verapamil).',
      '110 mg BID: age >=80 or verapamil; consider 110 mg BID if age 75-79, CrCl 30-50, gastritis/esophagitis/GERD, or high bleeding risk.',
    ],
    missingInformation: [
      ...missing,
      ...(needsIndividualChoice ? [allow150Option ? 'Clinician individualized bleeding-risk selection (150 mg BID vs 110 mg BID)' : 'Clinician confirmation of 110 mg BID (high bleeding/GI risk precludes 150 mg BID)'] : []),
    ],
    conditionalRegimens: compatibleRegimens,
    alerts: [sourceNotice, ...preferenceAlerts],
    rule,
    productSelection: product,
    crcl,
    indication: ctx.indication,
  });
}

export function evaluateEdoxabanIndiaHybrid(ctx) {
  const product = ctx.products.edoxaban;
  const admin = ['Oral film-coated tablet (Supexa OD 15/30/60 mg / CDSCO 2025 reference). Controlled Indian PI PDF confirmation required before prescribing.'];
  const crcl = ctx.crcl;

  if (ctx.dialysis === true || (crcl !== null && crclLessThan15(crcl))) {
    return buildOutcome({
      ingredient: 'Edoxaban',
      status: HYBRID_RESULT_STATES.CONTRAINDICATED_OR_NOT_RECOMMENDED,
      holdCategory: HOLD_TAXONOMY.CONTRAINDICATION,
      administrationInstructions: admin,
      clinicalReasoning: ['CrCl <15 mL/min or dialysis is not recommended in CDSCO / Supexa OD / international edoxaban references.'],
      alerts: ['Renal exclusion: CrCl <15 mL/min or dialysis.'],
      rule: findRule('IN_HYB_EDO_REF_15B'),
      productSelection: product,
    });
  }

  const hasHivPi = ctx.medNames.some((n) => ['ritonavir', 'cobicistat', 'lopinavir', 'atazanavir'].some((h) => n.includes(h)));
  const isElderlyConflict = ctx.age !== null && ctx.age >= 80;
  const isHighCrclNvaf = ctx.indication === 'NVAF' && crcl !== null && crcl > 95;
  const isVte = ['DVT', 'PE', 'EXTENDED_VTE'].includes(ctx.indication);
  const parenteralDays = num(ctx.clinicalInfo?.initialParenteralDays);
  const missingVteLeadIn = ['DVT', 'PE'].includes(ctx.indication) && (parenteralDays === null || parenteralDays < 5);
  const isPack15Conflict = product.availableStrengthsMg?.length === 1 && product.availableStrengthsMg[0] === 15;

  if (
    !product.resolved ||
    ctx.age === null ||
    crcl === null ||
    ctx.weightKg === null ||
    isElderlyConflict ||
    hasHivPi ||
    isHighCrclNvaf ||
    missingVteLeadIn ||
    isPack15Conflict ||
    !['NVAF', 'DVT', 'PE', 'EXTENDED_VTE'].includes(ctx.indication)
  ) {
    const reasons = [];
    let cat = HOLD_TAXONOMY.MISSING_EVIDENCE;
    if (isElderlyConflict) {
      reasons.push('Age >=80 years: Zuventus Supexa OD §4.2 contains conflicting elderly reduction vs no-elderly-reduction wording (IN_SUPEXA_ELDERLY_CONFLICT).');
      cat = HOLD_TAXONOMY.CONFLICTING_PRESCRIBING_INFORMATION;
    }
    if (hasHivPi) {
      reasons.push('Concomitant HIV protease inhibitor: Supexa OD §§4.2-4.5 vs PIL §3 wording conflicts (IN_SUPEXA_PGP_CONFLICT).');
      cat = HOLD_TAXONOMY.CONFLICTING_PRESCRIBING_INFORMATION;
    }
    if (isHighCrclNvaf) {
      reasons.push('NVAF with CrCl >95 mL/min: requires high-CrCl efficacy/benefit-risk adjudication.');
      cat = HOLD_TAXONOMY.CLINICALLY_NECESSARY_SPECIALIST_REVIEW;
    }
    if (missingVteLeadIn) {
      reasons.push('Edoxaban acute VTE requires >=5 days of initial parenteral anticoagulation prior to starting.');
    }
    if (ctx.age === null || crcl === null || ctx.weightKg === null) {
      reasons.push('Missing adult age, Cockcroft-Gault CrCl, or weight alongside unverified controlled Indian PI.');
    }
    reasons.push('Controlled Indian Edoxaban PI PDF is absent locally (EDOXABAN-IN-GAP); reference-only output (no patient-specific dose issued).');

    return buildOutcome({
      ingredient: 'Edoxaban',
      status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
      holdCategory: cat,
      administrationInstructions: admin,
      clinicalReasoning: reasons,
      doseAdjustmentCriteria: [
        'Documentary reference only: 60 mg OD standard; 30 mg OD documented for CrCl 15-50 mL/min, weight <=60 kg, or specified P-gp inhibitors (requires controlled PI).',
      ],
      alerts: ['Reference-only output: controlled Indian Edoxaban PI and conflicted rules require independent adjudication.'],
      rule: findRule('IN_HYB_EDO_REF_15B'),
      productSelection: product,
      verificationOverride: EVIDENCE_VERIFICATION_STATUS.EVIDENCE_GAP_MANUAL_REVIEW_ONLY,
    });
  }

  const edoxPgp = ctx.medNames.some((n) => ['ciclosporin', 'cyclosporine', 'dronedarone', 'erythromycin', 'ketoconazole'].some((p) => n.includes(p)));
  const isReducedBand = (crcl >= 15 && crcl <= 50) || ctx.weightKg <= 60 || edoxPgp;
  return buildOutcome({
    ingredient: 'Edoxaban',
    status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
    subtype: HYBRID_RESULT_SUBTYPES.CONDITIONAL_ELIGIBILITY_WITHOUT_NUMERICAL_DOSE,
    holdCategory: HOLD_TAXONOMY.MISSING_EVIDENCE,
    administrationInstructions: admin,
    clinicalReasoning: [
      `Isolated non-conflicted adult CDSCO Feb 2025 pathway (age ${ctx.age} <80, CrCl ${crcl.toFixed(1)} mL/min, weight ${ctx.weightKg.toFixed(1)} kg, no HIV PI${isVte && !['EXTENDED_VTE'].includes(ctx.indication) ? `, ${parenteralDays}d parenteral lead-in verified` : ''}).`,
      `Patient eligibility falls in the ${isReducedBand ? '30 mg OD documentary band (CrCl 15-50, weight <=60 kg, or specified P-gp inhibitor)' : '60 mg OD documentary band'}, kept strictly without autonomous or conditional numerical recommendation until controlled Supexa OD PI PDF verification is completed.`,
    ],
    doseAdjustmentCriteria: [
      'Documentary Indian monograph note (NOT executable numerical recommendation until controlled PI verified): 60 mg OD baseline; 30 mg OD documented for CrCl 15-50 mL/min, weight <=60 kg, or ciclosporin/dronedarone/erythromycin/ketoconazole.',
    ],
    missingInformation: ['Controlled Indian Supexa OD manufacturer PI PDF verification (CDSCO Feb 2025 approval recorded)'],
    conditionalRegimens: [],
    alerts: ['Controlled Indian manufacturer PI verification pending; verify eligibility against approved Supexa OD insert before prescribing (no numerical dose issued).'],
    rule: findRule('IN_HYB_EDO_CD_15A'),
    productSelection: product,
    verificationOverride: EVIDENCE_VERIFICATION_STATUS.CDSCO_APPROVED_CONTROLLED_PI_VERIFICATION_PENDING,
    crcl,
    indication: ctx.indication,
  });
}

function crclLessThan15(crcl) {
  return crcl !== null && crcl < 15;
}
