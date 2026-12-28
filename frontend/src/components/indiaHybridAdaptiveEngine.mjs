/**
 * NOACare India — Hybrid Adaptive Clinical Engine Orchestrator
 *
 * Evaluates all four NOACs (Apixaban, Rivaroxaban, Dabigatran, Edoxaban) using
 * existing hard safety gates (`evaluateNoacClinicalRules`, `analyzeNoacInteractions`,
 * `buildAdvancedRenalFlag`, unit-normalized measurements, and explicit bleeding/age stops)
 * plus centralized ingredient-level evidence classification.
 */

import {
  evaluateNoacClinicalRules,
  resolveActiveBleeding,
  resolveMajorBleedingLesion,
  countUnresolvedMedicationEntries,
  getMedicationNames,
} from './noacClinicalRuleAdapter.js';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';
import { hepaticAssessmentIssue } from './childPughCalculator.mjs';
import { classifyRenalContext } from '../clinicalRules/advancedRenalReview.js';
import { renalMeasurementAgrees } from './renalMeasurement.mjs';
import {
  HYBRID_RESULT_STATES,
  CONDITIONAL_ALERT_TEXT,
  UNIVERSAL_CDSS_DISCLAIMER,
  resolveIndiaProductSelection,
  evaluateApixabanIndiaHybrid,
  evaluateRivaroxabanIndiaHybrid,
  evaluateDabigatranIndiaHybrid,
  evaluateEdoxabanIndiaHybrid,
} from '../clinicalRules/indiaIngredientEngines.mjs';
import {
  HOLD_TAXONOMY,
  MISSING_INFO_IMPACT,
  HYBRID_ENGINE_VERSION,
  HYBRID_RESULT_SUBTYPES,
} from '../clinicalRules/indiaHybridEvidenceRegistry.mjs';
import { normalizeIndiaHybridDdi, normalizeMedicationBrandName } from './indiaHybridDdiRegistry.mjs';
import { evaluateIndiaHybridSwitching } from './indiaHybridSwitching.mjs';
import { normalizeWeightToKg, normalizeHeightToCm } from './clinicalUnits.mjs';
import { normalizeSerumCreatinine } from './universalClinicalUnits.mjs';
import { calculateCockcroftGault } from './cockcroftGault.mjs';
import { validateIndiaHybridConsistency, buildCardOutputFlags, computeHybridInputDigest } from './indiaClinicalConsistencyValidator.mjs';
import { compareAuditedIndiaAbbottDabigatran } from './indiaAbbottDabigatranAuditedComparison.mjs';
import { buildIndiaAdaptiveQuestionnaire } from './indiaAdaptiveQuestionnaire.mjs';
import { buildTreatmentDurationAndAdminGuidance, buildSpecialPopulationProfile } from './indiaTreatmentDurationAndAdmin.mjs';

const clean = (v) => String(v ?? '').trim();
const upper = (v) => clean(v).toUpperCase();

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = clean(v);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function explicitBool(v) {
  if (v === true || v === 1) return true;
  if (v === false || v === 0) return false;
  const u = upper(v);
  if (['YES', 'TRUE', '1'].includes(u)) return true;
  if (['NO', 'FALSE', '0'].includes(u)) return false;
  return null;
}

function normalizeIndication(raw) {
  const u = upper(raw).replace(/[\s-]+/g, '_');
  if (['NVAF', 'AF', 'ATRIAL_FIBRILLATION', 'NON_VALVULAR_AF'].includes(u)) return 'NVAF';
  if (u === 'DVT') return 'DVT';
  if (u === 'PE') return 'PE';
  if (['EXTENDED_VTE', 'VTE_EXTENDED'].includes(u)) return 'EXTENDED_VTE';
  if (['DVT_PE', 'VTE'].includes(u)) return 'DVT';
  if (['LVT', 'LV_THROMBUS', 'LEFT_VENTRICULAR_THROMBUS'].includes(u)) return 'LVT';
  return u || '';
}

function normalizeChildPugh(lab = {}, safety = {}) {
  const cp = clean(lab?.childPugh?.category || lab?.childPughCategory || lab?.childPugh || safety?.childPughCategory).toUpperCase();
  return cp;
}

function buildNormalizedPatientContext(input = {}) {
  const patient = input.patient || {};
  const clinicalInfo = input.clinicalInfo || {};
  const labs = input.laboratoryVitals || {};
  const safety = input.additionalSafety || {};
  const medDetails = input.medicationDetails || {};

  const age = num(patient.age);
  const weightKg = normalizeWeightToKg(
    patient.weightRaw ?? patient.weight,
    patient.weightUnit || 'kg'
  )?.kg ?? num(patient.weight);

  const heightCm = normalizeHeightToCm(
    patient.heightRaw ?? patient.height,
    patient.heightUnit || 'cm',
    patient.heightInches
  )?.cm ?? num(patient.height);

  const scrRaw = labs.serumCreatinineRaw ?? labs.serumCreatinine ?? patient.creatinineRaw ?? patient.creatinine;
  const scrUnit = labs.serumCreatinineUnit ?? patient.creatinineUnit ?? 'mg/dL';
  const normalizedScr = normalizeSerumCreatinine(scrRaw, scrUnit);
  const creatinineMgDl = normalizedScr.ok ? normalizedScr.valueMgDl : num(labs.serumCreatinine ?? patient.creatinine);

  const computedCrCl = calculateCockcroftGault({
    ageYears: age,
    weightKg,
    sex: patient.sex,
    creatinineMgDl,
  });

  // Never silently substitute eGFR for Cockcroft-Gault CrCl when dosing evidence requires CrCl.
  const reportedCrCl = num(labs.crcl ?? patient.crcl);
  const crcl = computedCrCl ?? reportedCrCl;

  const crclBand = (v) => {
    if (v === null) return null;
    if (v < 15) return 'LT15';
    if (v < 30) return '15_29';
    if (v < 50) return '30_49';
    return 'GE50';
  };
  const crclDiff = computedCrCl !== null && reportedCrCl !== null ? Math.abs(computedCrCl - reportedCrCl) : 0;
  const crclLabConflict = {
    conflictDetected: Boolean(
      computedCrCl !== null &&
      reportedCrCl !== null &&
      crclBand(computedCrCl) !== crclBand(reportedCrCl) &&
      crclDiff >= 2
    ),
    sameBandDivergenceDetected: Boolean(
      computedCrCl !== null &&
      reportedCrCl !== null &&
      crclBand(computedCrCl) === crclBand(reportedCrCl) &&
      crclDiff >= 15
    ),
    computedCrCl,
    reportedCrCl,
    computedBand: crclBand(computedCrCl),
    reportedBand: crclBand(reportedCrCl),
  };

  let idealBodyWeightKg = null;
  let adjustedBodyWeightKg = null;
  let crclAdjustedWeightMlMin = null;
  if (heightCm !== null && heightCm >= 152.4 && ['male', 'female', 'm', 'f'].includes(clean(patient.sex).toLowerCase())) {
    const isFemale = clean(patient.sex).toLowerCase().startsWith('f');
    idealBodyWeightKg = (isFemale ? 45.5 : 50) + 0.9 * (heightCm - 152.4);
    if (weightKg !== null && weightKg > idealBodyWeightKg) {
      adjustedBodyWeightKg = idealBodyWeightKg + 0.4 * (weightKg - idealBodyWeightKg);
      crclAdjustedWeightMlMin = calculateCockcroftGault({
        ageYears: age,
        weightKg: adjustedBodyWeightKg,
        sex: patient.sex,
        creatinineMgDl,
      });
    }
  }

  const indication = normalizeIndication(
    clinicalInfo.indication || clinicalInfo.primaryIndication || clinicalInfo.condition
  );
  const activeBleedingResolution = resolveActiveBleeding([
    clinicalInfo.activeMajorBleeding,
    labs.activeBleeding,
  ]);
  const activeBleeding = activeBleedingResolution.active
    ? true
    : activeBleedingResolution.known
      ? false
      : null;
  const majorBleedingLesion = resolveMajorBleedingLesion(clinicalInfo, safety);
  const medications = Array.isArray(input.medications)
    ? input.medications
    : Array.isArray(medDetails.medications)
      ? medDetails.medications
      : [];

  const medicationListMalformed = (Object.hasOwn(input,'medications') && !Array.isArray(input.medications)) ||
    (!Object.hasOwn(input,'medications') && Object.hasOwn(medDetails,'medications') && !Array.isArray(medDetails.medications));
  const medsReconStatus = upper(
    input.medicationReconciliationStatus || medDetails.medicationReconciliationStatus || ''
  );

  const renalContext = classifyRenalContext(labs);
  const dialysis = renalContext.dialysis;

  const childPugh = normalizeChildPugh(labs, safety);
  const akiOrUnstableRenal = renalContext.unstable;
  const hepaticSevere = childPugh === 'C' ||
    childPugh === 'B' ||
    explicitBool(labs.cirrhosis) === true ||
    explicitBool(safety.hepaticCoagulopathy) === true ||
    upper(patient.liverStatus) === 'SEVERE' ||
    upper(patient.liverStatus) === 'MODERATE';

  const bmi = (heightCm && weightKg) ? weightKg / ((heightCm / 100) ** 2) : null;
  const polypharmacy = medications.length >= 5;
  const cancerAssociatedThrombosis = explicitBool(clinicalInfo.activeCancer) === true;
  const priorBleedingHistory = explicitBool(clinicalInfo.bleedingHistory) === true || explicitBool(clinicalInfo.hasbledBleeding) === true;
  const recurrentVte = explicitBool(clinicalInfo.previousVTE) === true;
  const normalizedMedNames = getMedicationNames(medications).map((m) => normalizeMedicationBrandName(m));
  const onAntiplatelet = normalizedMedNames.some((nm) =>
    ['aspirin', 'clopidogrel', 'prasugrel', 'ticagrelor', 'aspirin_clopidogrel_combo'].some((a) => nm.includes(a))
  );

  const productSelections = {
    apixaban: resolveIndiaProductSelection({ ingredient: 'apixaban', ...(input.productSelections?.apixaban || { selectionMode: 'primary', productProfile: medDetails.apixabanProfile || 'PFIZER_INDIA_PI' }) }),
    rivaroxaban: resolveIndiaProductSelection({ ingredient: 'rivaroxaban', ...(input.productSelections?.rivaroxaban || { selectionMode: 'primary', productProfile: input.rivaroxabanProfile || 'BAYER_XARELTO_INDIA' }) }),
    dabigatran: resolveIndiaProductSelection({ ingredient: 'dabigatran', ...(input.productSelections?.dabigatran || { selectionMode: 'primary', productProfile: 'PRADAXA_INDIA_PI' }) }),
    edoxaban: resolveIndiaProductSelection({ ingredient: 'edoxaban', ...(input.productSelections?.edoxaban || { selectionMode: 'primary', productProfile: 'SUPEXA_OD_INDIA_PI' }) }),
  };

  return {
    age,
    sex: clean(patient.sex).toLowerCase(),
    weightKg,
    heightCm,
    creatinineMgDl,
    crcl,
    crclMethod: computedCrCl !== null ? 'Cockcroft-Gault' : (labs.egfr && crcl === null ? 'EGFR_UNSUBSTITUTED' : null),
    crclLabConflict,
    renalWeightMetrics: {
      idealBodyWeightKg,
      adjustedBodyWeightKg,
      crclActualWeightMlMin: crcl,
      crclAdjustedWeightMlMin,
      methodology: 'Cockcroft-Gault actual body weight per Indian DOAC PI; AdjBW sensitivity reported for extreme obesity',
    },
    egfr: num(labs.egfr),
    egfrSubstituted: false,
    indication,
    activeBleeding,
    majorBleedingLesion,
    dialysis,
    akiOrUnstableRenal,
    hepaticSevere,
    childPugh,
    bmi,
    polypharmacy,
    cancerAssociatedThrombosis,
    priorBleedingHistory,
    recurrentVte,
    onAntiplatelet,
    priorAnticoagulant: clean(clinicalInfo.currentAnticoagulant),
    mechanicalValve: explicitBool(clinicalInfo.mechanicalValve),
    rheumaticMitralStenosis: explicitBool(clinicalInfo.rheumaticMitralStenosis),
    triplePositiveAPS: explicitBool(safety.triplePositiveAPS) ?? explicitBool(clinicalInfo.antiphospholipidSyndrome),
    pregnancy: explicitBool(clinicalInfo.pregnancy),
    breastfeeding: explicitBool(safety.breastfeeding),
    severeHypersensitivity: explicitBool(safety.severeHypersensitivity),
    renalCautionConfirmed: explicitBool(input.renalCautionConfirmed ?? input.hybridFollowUpOverrides?.topLevel?.renalCautionConfirmed) === true,
    medications,
    medicationListMalformed,
    medNames: normalizedMedNames,
    medicationReconciliationStatus: medsReconStatus,
    unresolvedMedCount: countUnresolvedMedicationEntries(medications),
    products: productSelections,
    clinicalInfo,
    patient,
    laboratoryVitals: labs,
    additionalSafety: safety,
    medicationDetails: medDetails,
  };
}

function buildUniversalSafetyBlocks(ctx) {
  const blocks = [];
  if (ctx.age !== null && ctx.age < 18) {
    blocks.push({ code: 'PEDIATRIC_HOLD', message: 'Pediatric patient (<18 years): NOACare India adult CDSS suppresses dosing; manage under pediatric hematology/cardiology.' });
  }
  if (ctx.activeBleeding === true) {
    blocks.push({ code: 'ACTIVE_BLEEDING_CONTRAINDICATED', message: 'Active clinically significant bleeding recorded: all NOACs are contraindicated.' });
  }
  if (ctx.mechanicalValve === true) {
    blocks.push({ code: 'MECHANICAL_VALVE_CONTRAINDICATED', message: 'Mechanical heart valve: DOACs are contraindicated.' });
  }
  if (ctx.rheumaticMitralStenosis === true) {
    blocks.push({ code: 'MODERATE_SEVERE_MITRAL_STENOSIS', message: 'Rheumatic mitral stenosis: DOACs are contraindicated / outside NVAF indication.' });
  }
  if (ctx.triplePositiveAPS === true) {
    blocks.push({ code: 'TRIPLE_POSITIVE_APS_CONTRAINDICATED', message: 'Antiphospholipid syndrome / triple-positive APS: DOACs are not recommended.' });
  }
  if (ctx.pregnancy === true || ctx.breastfeeding === true) {
    blocks.push({ code: 'PREGNANCY_OR_LACTATION_HOLD', message: 'Pregnancy or breastfeeding recorded: DOACs are contraindicated / avoided.' });
  }
  if (ctx.akiOrUnstableRenal) {
    blocks.push({ code: 'AKI_OR_UNSTABLE_RENAL', message: 'Acute kidney injury or unstable renal function: Cockcroft-Gault CrCl is not steady-state; hold autonomous DOAC dosing for specialist nephrology/clinical management.' });
  }
  const renalContext = classifyRenalContext(ctx.laboratoryVitals);
  if (renalContext.conflict || renalContext.unverified) {
    blocks.push({ code: 'RENAL_CONTEXT_UNVERIFIED', reviewOnly: true, message: 'Reconcile conflicting or unverified renal replacement and stability information. No numerical regimen is selected while this record is unresolved.' });
  }
  const renalLab = ctx.laboratoryVitals;
  const hasRaw = Object.hasOwn(renalLab, 'serumCreatinineRaw');
  const hasUnit = Object.hasOwn(renalLab, 'serumCreatinineUnit');
  const hasRecordedContext = Object.hasOwn(renalLab, 'renalReplacementStatus') ||
    Object.hasOwn(renalLab, 'renalFunctionStability');
  // The legacy hybrid comparison API accepts raw-only measurements and approximate
  // reported CrCl. Saved assessment records with explicit renal context must
  // instead reproduce the canonical measurement and exact clearance.
  const invalidRaw = (hasRaw || hasUnit) && (!hasRaw || !hasUnit ||
    !normalizeSerumCreatinine(renalLab.serumCreatinineRaw, renalLab.serumCreatinineUnit).ok);
  if (invalidRaw || (hasRecordedContext && !renalMeasurementAgrees(ctx.patient, renalLab))) {
    blocks.push({code: 'RENAL_MEASUREMENT_CONFLICT', reviewOnly: true, message: 'Recorded creatinine, unit or unrounded Cockcroft–Gault clearance is inconsistent. Re-enter the actual measurements before interpreting dosing.'});
  }
  const hepaticIssue = hepaticAssessmentIssue(ctx.laboratoryVitals);
  if (hepaticIssue) blocks.push({ ...hepaticIssue, reviewOnly: true });
  if (ctx.hepaticSevere) {
    blocks.push({ code: 'HEPATIC_COAGULOPATHY_HOLD', message: 'Hepatic impairment with coagulopathy / Child-Pugh B-C: NOAC therapy is contraindicated or not recommended.' });
  }
  if (ctx.severeHypersensitivity === true) {
    blocks.push({ code: 'SEVERE_HYPERSENSITIVITY', message: 'Severe drug hypersensitivity recorded.' });
  }
  return blocks;
}

function classifyMissingParameters(ctx) {
  const essentialForEligibility = [];
  const essentialForDose = [];
  const essentialForSafety = [];
  const relevantNotDoseChanging = [];
  const optionalForPathway = [];

  if (!ctx.indication) essentialForEligibility.push('indication');
  if (ctx.age === null) essentialForEligibility.push('age');
  if (!['male', 'female'].includes(ctx.sex)) essentialForEligibility.push('sex');
  if (ctx.crcl === null) essentialForEligibility.push('crcl (Cockcroft-Gault)');

  if (ctx.indication === 'NVAF' && ctx.weightKg === null) essentialForDose.push('weightKg (<=60 kg NVAF check)');
  if (ctx.indication === 'NVAF' && ctx.creatinineMgDl === null) essentialForDose.push('creatinineMgDl (>=1.5 mg/dL NVAF check)');
  if (['DVT', 'PE'].includes(ctx.indication) && !ctx.clinicalInfo?.apixabanTreatmentDay && !ctx.clinicalInfo?.rivaroxabanTreatmentDay) {
    essentialForDose.push('treatmentDay / phase');
  }
  if (['DVT', 'PE'].includes(ctx.indication) && !ctx.clinicalInfo?.initialParenteralDays) {
    essentialForDose.push('initialParenteralDays (dabigatran/edoxaban)');
  }

  if (ctx.activeBleeding !== false) essentialForSafety.push('dual active bleeding confirmation');
  if (ctx.mechanicalValve !== false) essentialForSafety.push('mechanical heart valve check');
  if (ctx.pregnancy !== false && ctx.sex === 'female') essentialForSafety.push('pregnancy status');
  if (ctx.medicationReconciliationStatus !== 'COMPLETE' && ctx.medicationReconciliationStatus !== 'EMPTY_CONFIRMED') {
    essentialForSafety.push('medication reconciliation confirmation');
  }

  if (ctx.weightKg !== null && ctx.weightKg > 120) relevantNotDoseChanging.push('extreme obesity (>120 kg — anti-Xa/peak surveillance awareness; BMI alone never lowers dose)');
  else if (ctx.bmi !== null && ctx.bmi >= 30) relevantNotDoseChanging.push('obesity (BMI >=30 — monitor clinical response; BMI alone never changes dose)');
  if (ctx.weightKg !== null && ctx.weightKg < 45) relevantNotDoseChanging.push('extreme low weight (<45 kg — intensified bleeding surveillance)');
  if (ctx.polypharmacy) relevantNotDoseChanging.push('polypharmacy (>=5 medicines — structured medication reconciliation & adherence follow-up)');
  if (ctx.cancerAssociatedThrombosis) relevantNotDoseChanging.push('cancer-associated thrombosis (oncology-thrombosis specialist oversight advised)');
  if (ctx.priorBleedingHistory) relevantNotDoseChanging.push('previous bleeding history (modifiable bleeding risk optimization; bleeding score never auto-reduces dose)');
  if (ctx.onAntiplatelet) relevantNotDoseChanging.push('concomitant antiplatelet therapy (gastroprotection & duration review)');
  if (ctx.recurrentVte) relevantNotDoseChanging.push('recurrent VTE history (extended secondary prevention evaluation)');

  if (!ctx.heightCm && ctx.crcl !== null) optionalForPathway.push('height (not required for Cockcroft-Gault CrCl)');
  if (!ctx.patient?.sbp && ctx.crcl !== null) optionalForPathway.push('blood pressure');
  if (clean(ctx.clinicalInfo?.currentAnticoagulant) !== 'Warfarin') optionalForPathway.push('INR (not required outside warfarin transition)');

  return {
    taxonomy: MISSING_INFO_IMPACT,
    essentialForEligibility,
    essentialForDose,
    essentialForSafety,
    relevantNotDoseChanging,
    optionalForPathway,
  };
}

function formatConditionalOption(opt, card) {
  const m = String(opt?.dose || '').match(/(\d+(?:\.\d+)?)\s*mg/i);
  return {
    dose: opt?.dose || null,
    doseMg: m ? Number(m[1]) : null,
    unit: m ? 'mg' : null,
    frequency: opt?.frequency || null,
    indication: opt?.indication || card?.evidenceTraceability?.indication || 'UNSPECIFIED',
    treatmentPhase: opt?.treatmentPhase || card?.treatmentPhase || 'UNSPECIFIED',
    evidenceReference: opt?.evidenceReference || card?.evidenceTraceability?.sourceDocument || 'Indian prescribing evidence',
    condition: opt?.condition || '',
    eligibilityConditions: Array.isArray(opt?.eligibilityConditions)
      ? opt.eligibilityConditions
      : opt?.condition
        ? [opt.condition]
        : [],
  };
}

function buildIncompleteSafetyMissing(ctx) {
  const missing = [];
  // Unknown active bleeding MUST never be interpreted as absence of bleeding.
  if (ctx.activeBleeding !== false) {
    missing.push('Dual explicit negative active bleeding confirmation (Clinical Info & Laboratory Vitals)');
  }
  if (ctx.mechanicalValve !== false) missing.push('Mechanical heart valve status confirmed No');
  if (ctx.pregnancy !== false && ctx.sex === 'female') missing.push('Pregnancy status confirmed No');
  if (
    ctx.hepaticSevere === false &&
    ctx.laboratoryVitals?.cirrhosis == null &&
    ctx.additionalSafety?.hepaticCoagulopathy == null &&
    !ctx.childPugh &&
    (!upper(ctx.patient?.liverStatus) || upper(ctx.patient?.liverStatus) === 'UNKNOWN')
  ) {
    missing.push('Hepatic status / coagulopathy evaluation');
  }
  if (ctx.medicationReconciliationStatus !== 'COMPLETE' && ctx.medicationReconciliationStatus !== 'EMPTY_CONFIRMED') {
    missing.push('Explicit medication reconciliation confirmation');
  }
  if (ctx.unresolvedMedCount > 0) {
    missing.push(`Resolution of ${ctx.unresolvedMedCount} unrecognized or unconfirmed concomitant medication entry(ies)`);
  }
  if (ctx.egfr !== null && ctx.crcl === null) {
    missing.push('Cockcroft-Gault CrCl inputs (eGFR is never silently substituted for CrCl)');
  }
  return missing;
}

function evaluateSingleNoacHybrid(ingredientKey, evaluator, ctx, rawInput, universalBlocks, safetyMissing) {
  const displayName = ingredientKey.charAt(0).toUpperCase() + ingredientKey.slice(1);

  // Retain existing validated adapter & DDI engine checks without weakening any rule.
  const productCtx = ctx.products[ingredientKey];
  const legacyRuleReview = evaluateNoacClinicalRules({
    ...rawInput,
    drug: displayName,
    region: 'India',
    apixabanProfile: ingredientKey === 'apixaban' ? (productCtx?.productProfile || 'PFIZER_INDIA_PI') : undefined,
    indiaProduct: productCtx?.resolved
      ? { profile: productCtx.productProfile, currentLabelAndAuthorizationConfirmed: true }
      : null,
    patient: {
      ...ctx.patient,
      weight: ctx.weightKg ?? ctx.patient?.weight,
      height: ctx.heightCm ?? ctx.patient?.height,
      creatinine: ctx.creatinineMgDl ?? ctx.patient?.creatinine,
    },
    laboratoryVitals: {
      ...ctx.laboratoryVitals,
      serumCreatinine: ctx.creatinineMgDl ?? ctx.laboratoryVitals?.serumCreatinine,
      crcl: ctx.crcl,
    },
  });

  const baseDdi = analyzeNoacInteractions({
    anticoagulant: displayName,
    medications: ctx.medications,
    medicationReconciliationStatus: ctx.medicationReconciliationStatus,
    crcl: ctx.crcl,
    indication: ctx.indication,
    treatmentPhase: ctx.clinicalInfo?.treatmentPhase,
    regulatoryRegion: 'India',
    indiaProduct: {
      profile: ctx.products[ingredientKey]?.productProfile || null,
      currentLabelAndAuthorizationConfirmed: true,
    },
  });

  const hybridDdi = normalizeIndiaHybridDdi({
    ingredient: displayName,
    medications: ctx.medications,
    medicationReconciliationStatus: ctx.medicationReconciliationStatus,
    crcl: ctx.crcl,
    indication: ctx.indication,
    baseDdiResult: baseDdi,
  });

  const switchingPlan = evaluateIndiaHybridSwitching({
    ingredient: displayName,
    currentAnticoagulant: rawInput.currentAnticoagulant ?? ctx.clinicalInfo?.currentAnticoagulant,
    recordedSourceAnticoagulant: ctx.clinicalInfo?.currentAnticoagulant,
    switchRequestedByHistory: ctx.clinicalInfo?.treatmentStatus === 'Switching anticoagulant',
    isSwitching: rawInput.isSwitching || (ctx.clinicalInfo?.treatmentStatus === 'Switching anticoagulant' ? 'Yes' : 'No'),
    crcl: ctx.crcl,
    indication: ctx.indication,
    treatmentPhase: ctx.clinicalInfo?.treatmentPhase,
    inr: rawInput.inr,
    lastDoseDate: rawInput.lastDoseDate,
    lastDoseTime: rawInput.lastDoseTime,
    initialParenteralDays: ctx.clinicalInfo?.initialParenteralDays,
    activeBleeding: ctx.activeBleeding,
  });

  // 1. Hard safety / universal blocks (pediatric, active bleeding, valve, pregnancy, liver B/C, APS, contraindicated DDI).
  const recordBlocks = [
    ...universalBlocks,
    ...(ctx.medicationListMalformed ? [{code:'MEDICATION_RECONCILIATION_CONFLICT',message:'Medication list is malformed. Re-enter and reconcile the medicines.',reviewOnly:true}] : []),
    ...hybridDdi.recordIntegrityIssues.map(message => ({code:'MEDICATION_RECONCILIATION_CONFLICT',message,reviewOnly:true})),
    ...(switchingPlan.status === 'SWITCH_SOURCE_REVIEW_REQUIRED' ? [{code:'SWITCH_SOURCE_REVIEW_REQUIRED',message:switchingPlan.timingRule,reviewOnly:true}] : []),
  ];
  const hardDdiBlock = hybridDdi.highestSeverity === 'CONTRAINDICATED' || hybridDdi.highestSeverity === 'AVOID_OR_NOT_RECOMMENDED';
  if (recordBlocks.length > 0 || hardDdiBlock) {
    const productCtx = ctx.products[ingredientKey];
    const recordReviewOnly = !hardDdiBlock && recordBlocks.every(block => block.reviewOnly === true);
    const heldStatus = recordReviewOnly ? HYBRID_RESULT_STATES.CONDITIONAL_DOSING : HYBRID_RESULT_STATES.CONTRAINDICATED_OR_NOT_RECOMMENDED;
    const reasons = [
      ...recordBlocks.map((b) => b.message),
      ...(hardDdiBlock ? hybridDdi.entries.filter((e) => ['CONTRAINDICATED', 'AVOID_OR_NOT_RECOMMENDED'].includes(e.classification)).map((e) => `${e.medicationName}: ${e.reason}`) : []),
    ];
    return {
      drug: displayName,
      activeIngredient: productCtx?.activeIngredient || displayName,
      clinicalRegion: 'INDIA',
      treatmentPhase: ctx.clinicalInfo?.treatmentPhase || ctx.indication || 'UNSPECIFIED',
      status: heldStatus,
      subtype: recordReviewOnly ? HYBRID_RESULT_SUBTYPES.MISSING_ESSENTIAL_CLINICAL_INFORMATION : HYBRID_RESULT_SUBTYPES.CONTRAINDICATED,
      holdCategory: recordReviewOnly ? HOLD_TAXONOMY.MISSING_PATIENT_INFORMATION : HOLD_TAXONOMY.CONTRAINDICATION,
      dose: null,
      frequency: null,
      administrationInstructions: [recordReviewOnly ? `Verify conflicting clinical records before any ${displayName} regimen is considered.` : `${displayName} blocked or not recommended under clinical safety / DDI safeguards.`],
      treatmentGuidance: buildTreatmentDurationAndAdminGuidance({ ingredient: displayName, indication: ctx.indication, treatmentPhase: ctx.clinicalInfo?.treatmentPhase, dose: null, crcl: ctx.crcl, ctx }),
      clinicalReasoning: reasons,
      doseAdjustmentCriteria: [],
      missingInformation: recordReviewOnly ? reasons : [],
      conditionalRegimens: [],
      alerts: [...reasons, ...(recordReviewOnly ? [CONDITIONAL_ALERT_TEXT] : []), UNIVERSAL_CDSS_DISCLAIMER],
      ddiSummary: hybridDdi,
      switchingSummary: switchingPlan,
      legacySafetyFlags: legacyRuleReview.flags,
      monitoringRecommendations: hybridDdi.monitoringRecommendations,
      productContext: {
        brandName: productCtx?.brandName || null,
        manufacturer: productCtx?.manufacturer || null,
        formulation: productCtx?.formulation || null,
        availableStrengthsMg: productCtx?.availableStrengthsMg || [],
        productProfile: productCtx?.productProfile || null,
        isGenericInherited: Boolean(productCtx?.isGenericInherited),
        restrictions: productCtx?.productRestrictions || [],
      },
      evidenceTraceability: {
        activeIngredient: productCtx?.activeIngredient || displayName,
        clinicalRegion: 'INDIA',
        applicableProductProfile: productCtx?.productProfile || null,
        sourceDocument: productCtx?.provenance?.sourceDocument || null,
        sourceRevisionDate: productCtx?.provenance?.sourceRevisionDate || null,
        evidenceVerificationStatus: productCtx?.provenance?.evidenceVerificationStatus || null,
        clinicalApprovalStatus: 'CLINICAL_RELEASE_REVIEW_PENDING',
        ruleVersion: HYBRID_ENGINE_VERSION,
        executable: false,
      },
      outputFlags: buildCardOutputFlags({ status: heldStatus, dose: null, frequency: null, conditionalRegimens: [], missingInformation: recordReviewOnly ? reasons : [] }),
      requiresClinicianApproval: true,
      automatedPrescribing: false,
      notAnOrder: true,
    };
  }

  // 2. Unsupported specialist indications (LVT, unknown indication) -> REFERENCE_ONLY (never invent a dose).
  if (ctx.indication === 'LVT' || !['NVAF', 'DVT', 'PE', 'EXTENDED_VTE'].includes(ctx.indication)) {
    const refMsg = ctx.indication === 'LVT'
      ? 'Left ventricular thrombus (LVT) is not a label-authorized routine India NOAC pathway; retain under specialist cardiology review.'
      : 'Indication is missing or outside supported adult NVAF / DVT / PE / Extended VTE pathways.';
    const evalOut = evaluator(ctx);
    return {
      ...evalOut,
      status: HYBRID_RESULT_STATES.REFERENCE_ONLY,
      subtype: HYBRID_RESULT_SUBTYPES.SPECIALIST_REVIEW_REQUIRED,
      holdCategory: HOLD_TAXONOMY.UNSUPPORTED_INDICATION,
      dose: null,
      frequency: null,
      conditionalRegimens: [],
      outputFlags: buildCardOutputFlags({ status: HYBRID_RESULT_STATES.REFERENCE_ONLY, dose: null, frequency: null, conditionalRegimens: [] }),
      clinicalReasoning: [refMsg, ...evalOut.clinicalReasoning],
      alerts: [refMsg, UNIVERSAL_CDSS_DISCLAIMER],
      ddiSummary: hybridDdi,
      switchingSummary: switchingPlan,
      legacySafetyFlags: legacyRuleReview.flags,
      monitoringRecommendations: hybridDdi.monitoringRecommendations,
    };
  }

  // 3. Evaluate ingredient dosing rules.
  const ingredientResult = evaluator(ctx);

  // If unknown active bleeding or missing safety gates or unresolved DDI adjustment holds,
  // suppress definitive dosing safely (never allow EVIDENCE_SUPPORTED when safety gates are incomplete).
  const legacyHasBlockingFlag = Array.isArray(legacyRuleReview?.flags) &&
    legacyRuleReview.flags.some((f) => ['BLOCK', 'HIGH', 'CRITICAL', 'CONTRAINDICATED'].includes(upper(f?.severity)));

  if (legacyHasBlockingFlag) {
    return {
      ...ingredientResult,
      status: HYBRID_RESULT_STATES.CONTRAINDICATED_OR_NOT_RECOMMENDED,
      subtype: HYBRID_RESULT_SUBTYPES.CONTRAINDICATED,
      holdCategory: HOLD_TAXONOMY.CONTRAINDICATION,
      dose: null,
      frequency: null,
      conditionalRegimens: [],
      outputFlags: buildCardOutputFlags({ status: HYBRID_RESULT_STATES.CONTRAINDICATED_OR_NOT_RECOMMENDED, dose: null, frequency: null, conditionalRegimens: [] }),
      clinicalReasoning: [
        ...legacyRuleReview.flags.filter((f) => ['BLOCK', 'HIGH', 'CRITICAL', 'CONTRAINDICATED'].includes(upper(f?.severity))).map((f) => f.message),
      ],
      alerts: [
        ...legacyRuleReview.flags.filter((f) => ['BLOCK', 'HIGH', 'CRITICAL', 'CONTRAINDICATED'].includes(upper(f?.severity))).map((f) => f.message),
        UNIVERSAL_CDSS_DISCLAIMER,
      ],
      ddiSummary: hybridDdi,
      switchingSummary: switchingPlan,
      legacySafetyFlags: legacyRuleReview.flags,
      monitoringRecommendations: hybridDdi.monitoringRecommendations,
    };
  }

  if (ctx.crclLabConflict?.conflictDetected && ingredientResult.status === HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED) {
    const labCondReg = [
      {
        dose: ingredientResult.dose,
        doseMg: Number(String(ingredientResult.dose || '').match(/(\d+(?:\.\d+)?)/)?.[1] || 0) || null,
        unit: 'mg',
        frequency: ingredientResult.frequency,
        indication: ctx.indication,
        treatmentPhase: ingredientResult.treatmentPhase,
        evidenceReference: ingredientResult.evidenceTraceability?.sourceDocument || 'Indian prescribing evidence',
        condition: `Calculated Cockcroft-Gault CrCl (${ctx.crclLabConflict.computedCrCl.toFixed(1)} mL/min) conflicts with reported CrCl (${ctx.crclLabConflict.reportedCrCl.toFixed(1)} mL/min) across dosing threshold.`,
        eligibilityConditions: ['Reconcile conflicting serum creatinine / CrCl measurements and confirm steady-state renal status.'],
      },
    ];
    return {
      ...ingredientResult,
      status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
      subtype: HYBRID_RESULT_SUBTYPES.CONDITIONAL_NUMERICAL_REGIMEN,
      holdCategory: HOLD_TAXONOMY.CLINICALLY_NECESSARY_SPECIALIST_REVIEW,
      dose: null,
      frequency: null,
      missingInformation: ['Reconcile conflicting calculated vs reported CrCl measurements'],
      followUpQuestions: ['Confirm steady-state renal labs (calculated vs reported CrCl differ across a dosing threshold).'],
      conditionalRegimens: labCondReg,
      outputFlags: buildCardOutputFlags({ status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING, dose: null, frequency: null, conditionalRegimens: labCondReg, missingInformation: ['CrCl conflict'] }),
      alerts: [
        CONDITIONAL_ALERT_TEXT,
        `Conflicting CrCl values (calculated ${ctx.crclLabConflict.computedCrCl.toFixed(1)} vs reported ${ctx.crclLabConflict.reportedCrCl.toFixed(1)} mL/min); verify labs before prescribing.`,
        UNIVERSAL_CDSS_DISCLAIMER,
      ],
      ddiSummary: hybridDdi,
      switchingSummary: switchingPlan,
      legacySafetyFlags: legacyRuleReview.flags,
      monitoringRecommendations: hybridDdi.monitoringRecommendations,
      evidenceTraceability: {
        ...ingredientResult.evidenceTraceability,
        executable: false,
      },
    };
  }

  if (ingredientResult.status === HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED && safetyMissing.length > 0) {
    const condReg = [
      formatConditionalOption(
        {
          dose: ingredientResult.dose,
          frequency: ingredientResult.frequency,
          condition: 'Provisional dose pending confirmation of missing safety/reconciliation criteria.',
        },
        ingredientResult
      ),
    ];
    return {
      ...ingredientResult,
      status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
      subtype: HYBRID_RESULT_SUBTYPES.MISSING_ESSENTIAL_CLINICAL_INFORMATION,
      holdCategory: HOLD_TAXONOMY.MISSING_PATIENT_INFORMATION,
      dose: null,
      frequency: null,
      missingInformation: [...ingredientResult.missingInformation, ...safetyMissing],
      followUpQuestions: [...ingredientResult.missingInformation, ...safetyMissing].map((m) => `Verify: ${m}`),
      conditionalRegimens: condReg,
      outputFlags: buildCardOutputFlags({ status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING, dose: null, frequency: null, conditionalRegimens: condReg, missingInformation: safetyMissing }),
      clinicalReasoning: [
        ...ingredientResult.clinicalReasoning,
        'Definitive patient-specific recommendation held because safety confirmations or medication reconciliation are incomplete (unknown bleeding is never assumed absent).',
      ],
      alerts: [CONDITIONAL_ALERT_TEXT, UNIVERSAL_CDSS_DISCLAIMER],
      ddiSummary: hybridDdi,
      switchingSummary: switchingPlan,
      legacySafetyFlags: legacyRuleReview.flags,
      monitoringRecommendations: hybridDdi.monitoringRecommendations,
      evidenceTraceability: {
        ...ingredientResult.evidenceTraceability,
        executable: false,
      },
    };
  }

  const hasUnaddressedDoseAdjDdi =
    hybridDdi.highestSeverity === 'DOSE_ADJUSTMENT_REQUIRED' &&
    hybridDdi.entries.some(
      (e) =>
        e.classification === 'DOSE_ADJUSTMENT_REQUIRED' &&
        !(ingredientKey === 'dabigatran' && e.medicationName.toLowerCase().includes('verapamil') && ctx.crcl > 50)
    );

  if (hasUnaddressedDoseAdjDdi && ingredientResult.status === HYBRID_RESULT_STATES.EVIDENCE_SUPPORTED) {
    const condDdiReg = [
      formatConditionalOption(
        {
          dose: ingredientResult.dose,
          frequency: ingredientResult.frequency,
          condition: 'Verify concomitant inhibitor/inducer dose-adjustment requirement before prescribing.',
        },
        ingredientResult
      ),
    ];
    return {
      ...ingredientResult,
      status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING,
      subtype: HYBRID_RESULT_SUBTYPES.CONDITIONAL_NUMERICAL_REGIMEN,
      holdCategory: HOLD_TAXONOMY.CLINICALLY_NECESSARY_SPECIALIST_REVIEW,
      dose: null,
      frequency: null,
      missingInformation: ['Clinician DDI dose-adjustment adjudication required'],
      followUpQuestions: ['Verify whether DDI dose reduction is indicated for the concomitant interacting drug.'],
      conditionalRegimens: condDdiReg,
      outputFlags: buildCardOutputFlags({ status: HYBRID_RESULT_STATES.CONDITIONAL_DOSING, dose: null, frequency: null, conditionalRegimens: condDdiReg, missingInformation: ['DDI'] }),
      alerts: [
        CONDITIONAL_ALERT_TEXT,
        ...hybridDdi.entries.filter((e) => e.classification === 'DOSE_ADJUSTMENT_REQUIRED').map((e) => `${e.medicationName}: ${e.reason}`),
        UNIVERSAL_CDSS_DISCLAIMER,
      ],
      ddiSummary: hybridDdi,
      switchingSummary: switchingPlan,
      legacySafetyFlags: legacyRuleReview.flags,
      monitoringRecommendations: hybridDdi.monitoringRecommendations,
      evidenceTraceability: {
        ...ingredientResult.evidenceTraceability,
        executable: false,
      },
    };
  }

  return {
    ...ingredientResult,
    ddiSummary: hybridDdi,
    switchingSummary: switchingPlan,
    legacySafetyFlags: legacyRuleReview.flags,
    monitoringRecommendations: [
      ...(hybridDdi.monitoringRecommendations || []),
      ...(ctx.crcl !== null && ctx.crcl < 50 ? ['Monitor renal function (Cockcroft-Gault CrCl) at least every 3-6 months.'] : []),
    ],
  };
}

/**
 * Evaluate all four adult NOACs for an Indian clinical assessment.
 */
export function evaluateAllIndiaHybridNoacs(rawInput = {}) {
  const ctx = buildNormalizedPatientContext(rawInput);
  const universalBlocks = buildUniversalSafetyBlocks(ctx);
  const safetyMissing = buildIncompleteSafetyMissing(ctx);

  const missingInfoClassification = classifyMissingParameters(ctx);
  const attachMonitoring = (card) => ({
    ...card,
    parameterImpact: missingInfoClassification,
    monitoringRecommendations: [
      ...(card.monitoringRecommendations || []),
      ...missingInfoClassification.relevantNotDoseChanging,
    ],
  });

  const rawCards = [
    attachMonitoring(evaluateSingleNoacHybrid('apixaban', evaluateApixabanIndiaHybrid, ctx, rawInput, universalBlocks, safetyMissing)),
    attachMonitoring(evaluateSingleNoacHybrid('rivaroxaban', evaluateRivaroxabanIndiaHybrid, ctx, rawInput, universalBlocks, safetyMissing)),
    attachMonitoring(evaluateSingleNoacHybrid('dabigatran', evaluateDabigatranIndiaHybrid, ctx, rawInput, universalBlocks, safetyMissing)),
    attachMonitoring(evaluateSingleNoacHybrid('edoxaban', evaluateEdoxabanIndiaHybrid, ctx, rawInput, universalBlocks, safetyMissing)),
  ];

  const { auditedCards, consistencyValidation } = validateIndiaHybridConsistency(rawCards, ctx, universalBlocks);
  const adaptiveQuestionnaire = buildIndiaAdaptiveQuestionnaire(ctx, auditedCards);
  const specialPopulations = buildSpecialPopulationProfile(ctx);
  const normalizedUnits = {
    weightKg: ctx.weightKg,
    heightCm: ctx.heightCm,
    bmi: ctx.bmi,
    creatinineMgDl: ctx.creatinineMgDl,
    crclMlMin: ctx.crcl,
    crclMethod: ctx.crclMethod,
    renalWeightMetrics: ctx.renalWeightMetrics,
    crclLabConflict: ctx.crclLabConflict,
    egfrSubstituted: false,
  };
  const inputDigest = computeHybridInputDigest({
    region: 'INDIA',
    engineVersion: HYBRID_ENGINE_VERSION,
    age: ctx.age,
    sex: ctx.sex,
    normalizedUnits,
    indication: ctx.indication,
    activeBleeding: ctx.activeBleeding,
    hepaticSevere: ctx.hepaticSevere,
    akiOrUnstableRenal: ctx.akiOrUnstableRenal,
    dialysis: ctx.dialysis,
    mechanicalValve: ctx.mechanicalValve,
    pregnancy: ctx.pregnancy,
    medNames: ctx.medNames,
    medicationReconciliationStatus: ctx.medicationReconciliationStatus,
    clinicalInfo: {
      treatmentPhase: ctx.clinicalInfo?.treatmentPhase || null,
      apixabanTreatmentDay: ctx.clinicalInfo?.apixabanTreatmentDay || null,
      rivaroxabanTreatmentDay: ctx.clinicalInfo?.rivaroxabanTreatmentDay || null,
      initialParenteralDays: ctx.clinicalInfo?.initialParenteralDays || null,
      dabigatranBleedSelection: ctx.clinicalInfo?.dabigatranBleedSelection || null,
      extendedVteRecurrenceRisk: ctx.clinicalInfo?.extendedVteRecurrenceRisk || null,
      priorVteTreatmentCompleted: ctx.clinicalInfo?.priorVteTreatmentCompleted ?? null,
      completedTreatmentMonths: ctx.clinicalInfo?.completedTreatmentMonths ?? null,
      currentAnticoagulant: ctx.clinicalInfo?.currentAnticoagulant || null,
    },
    renalCautionConfirmed: ctx.renalCautionConfirmed,
    productSelections: rawInput.productSelections || {},
    followUpOverrides: rawInput.hybridFollowUpOverrides || null,
  });

  const result = {
    engineVersion: HYBRID_ENGINE_VERSION,
    region: 'INDIA',
    inputDigest,
    normalizedUnits,
    missingInfoClassification,
    universalBlocks,
    safetyMissing,
    adaptiveQuestionnaire,
    specialPopulations,
    consistencyValidation,
    appliedInputMeta: {
      productSelections: rawInput.productSelections || {},
      followUpOverrides: rawInput.hybridFollowUpOverrides || null,
    },
    cards: auditedCards,
    universalDisclaimer: UNIVERSAL_CDSS_DISCLAIMER,
    requiresClinicianApproval: true,
    automatedPrescribing: false,
  };
  // Documentary review is additive and post-audit. Do not accept product
  // applicability assertions from patient/form input or alter any dose card fields.
  const abbottReview = compareAuditedIndiaAbbottDabigatran(rawInput, result);
  return {
    ...result,
    cards: auditedCards.map((card) => card.drug === 'Dabigatran'
      ? { ...card, abbottDocumentaryReview: abbottReview } : card),
  };
}
