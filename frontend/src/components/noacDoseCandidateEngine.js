import { indiaAuthorizationHold109 } from './indiaAuthorization109.mjs';
import { indiaAnticoagulantHistoryConflict } from './indiaCrossClinical104.mjs';
import { indiaTreatmentWindow } from './indiaTreatmentWindow91.mjs';
import { indiaCardioversionReview } from './indiaCardioversionReview.mjs';
import { getDisplayableDoseCandidate } from './doseCandidateDisplayGuard.js';
import { gateRegionalCandidate } from '../clinicalRules/clinicalEvidenceRegistry.js';
/**
 * NOACare unified dose-candidate orchestration.
 *
 * This module is the single candidate interface for the four adult NOACs.
 * It never ranks drugs, selects therapy, issues orders, or performs switching.
 * Existing apixaban/rivaroxaban rule output is retained; dedicated US/EU dabigatran
 * and US/EU edoxaban candidate modules are invoked only after shared screening.
 */
import { evaluateNoacClinicalRules, countUnresolvedMedicationEntries } from './noacClinicalRuleAdapter.js';
import { evaluateDabigatranDoseCandidate } from '../clinicalRules/dabigatranDoseCandidateEngine.js';
import { generateEdoxabanDoseCandidate } from '../clinicalRules/edoxabanDoseCandidateEngine.js';

const clean = (value) => String(value ?? '').trim();
const upper = (value) => clean(value).toUpperCase();
const hasText = (value) => clean(value).length > 0;
const isKnownYesNo = (value) => typeof value === 'boolean' ||
  (typeof value === 'string' && ['YES', 'NO', 'TRUE', 'FALSE', '1', '0'].includes(upper(value)));
const toBoolean = (value) => {
  if (!isKnownYesNo(value)) return undefined;
  return value === true || ['YES', 'TRUE', '1'].includes(upper(value));
};
const normalizeRegion = (value) => {
  const v = typeof value === 'string' ? upper(value) : '';
  if (['US', 'USA', 'UNITED STATES'].includes(v)) return 'USA';
  if (['EU', 'EEA', 'EUROPE', 'EUROPEAN UNION'].includes(v)) return 'EU';
  if (['IN', 'INDIA'].includes(v)) return 'INDIA';
  return '';
};
const normalizeIndication = (value) => {
  const v = (typeof value === 'string' ? upper(value) : '').replace(/[\s-]+/g, '_');
  if (['DVT', 'PE', 'VTE', 'DVT_PE'].includes(v)) return v === 'DVT' || v === 'PE' ? v : 'DVT_PE';
  if (['NVAF', 'AF', 'ATRIAL_FIBRILLATION', 'NON_VALVULAR_AF'].includes(v)) return 'NVAF';
  if (['LVT', 'LV_THROMBUS', 'LEFT_VENTRICULAR_THROMBUS'].includes(v)) return 'LVT';
  return v;
};
const getMedicationNames = (medications) => {
  if (!Array.isArray(medications)) return [];
  return medications.flatMap((medicine) => {
    if (typeof medicine === 'string') return [medicine];
    if (!medicine || typeof medicine !== 'object') return [];
    if ((medicine.source === 'RxNorm' || medicine.rxnormId) &&
        medicine.ingredientResolutionStatus !== 'resolved') return [];
    const ingredients = Array.isArray(medicine.ingredients)
      ? medicine.ingredients.map((item) => typeof item === 'string'
        ? item : item?.name || item?.genericName || item?.ingredient).filter(Boolean)
      : [];
    return ingredients.length ? ingredients : [
      medicine.genericName || medicine.active_ingredient || medicine.activeIngredient ||
      medicine.ingredient || medicine.name || medicine.displayName
    ].filter(Boolean);
  });
};
const informationalScalar = (value) => typeof value === 'string' &&
  ['INFO', 'INFORMATIONAL'].includes(value.trim().toUpperCase());
const isInfoOnly = (flags, allowedCodes = []) =>
  Array.isArray(flags) && flags.every((flag) => {
    if (!flag || typeof flag !== 'object' || Array.isArray(flag)) return false;
    const informational = informationalScalar(flag.severity) &&
      (flag.clinicalSeverity == null || informationalScalar(flag.clinicalSeverity));
    const specificallyResolved = typeof flag.code === 'string' && allowedCodes.includes(flag.code) &&
      typeof flag.severity === 'string' &&
      (flag.clinicalSeverity == null || typeof flag.clinicalSeverity === 'string');
    return informational || specificallyResolved;
  });

function manualFromBase(base, reason, extraFlags = []) {
  const flags = [...(base?.flags || []), ...extraFlags];
  return {
    status: base?.status || 'MANUAL_REVIEW_REQUIRED',
    candidate: null,
    reason,
    flags,
    sourceSet: base?.sourceSet || base?.raw?.source || null,
    ruleVersion: base?.ruleVersion || base?.raw?.ruleVersion || null,
    ddiScreeningStatus: base?.ddiScreeningStatus || 'NOT_RUN',
    requiresClinicianApproval: true,
    automatedPrescribing: false,
    actionable: false
  };
}

function toUnifiedSpecializedResult(result, drug, ddiScreeningStatus = 'NOT_RUN') {
  if (!result || typeof result !== 'object' || !result.candidate) {
    return {
      status: result?.status || 'MANUAL_REVIEW_REQUIRED',
      candidate: null,
      reason: result?.reason || 'No supported candidate was generated.',
      flags: Array.isArray(result?.flags) ? result.flags : [],
      sourceSet: result?.sourceSet || null,
      ruleVersion: result?.ruleVersion || null,
      ddiScreeningStatus,
      requiresClinicianApproval: true,
      automatedPrescribing: false,
      actionable: false
    };
  }
  if (ddiScreeningStatus !== 'COMPLETED') {
    return {
      status: 'MANUAL_REVIEW_REQUIRED',
      candidate: null,
      reason: 'DDI screening is not confirmed complete. The specialized dose candidate is suppressed.',
      flags: Array.isArray(result.flags) ? result.flags : [],
      sourceSet: result.sourceSet || null,
      ruleVersion: result.ruleVersion || null,
      ddiScreeningStatus: ddiScreeningStatus || 'NOT_RUN',
      requiresClinicianApproval: true,
      automatedPrescribing: false,
      actionable: false
    };
  }
  const c = result.candidate;
  return {
    status: result.status || 'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',
    candidate: {
      drug,
      indication: c.indication || null,
      region: c.region || null,
      dose: c.dose || (c.doseMg != null ? `${c.doseMg} mg` : null),
      frequency: c.frequency || null,
      route: c.route || 'Oral',
      instructions: Array.isArray(c.instructions) ? c.instructions : [],
      treatmentPhase: c.treatmentPhase || null,
      ...(c.ruleId ? { ruleId: c.ruleId, sourceReference: c.sourceReference || null } : {}),
      reductionReasons: c.reductionReasons || [],
      sourceProfile: c.sourceProfile || c.source?.document || result.sourceSet?.title || result.sourceSet?.documentTitle || null,
      sourceVersion: c.sourceVersion || c.source?.revision || result.sourceSet?.version || null,
      sourceSections: c.sourceSections || c.source?.sections || result.sourceSet?.sections || [],
      ruleVersion: result.ruleVersion || null,
      crclMlMin: c.crclMlMin ?? null,
      crclMethod: c.crclMethod || 'Cockcroft-Gault',
      requiresClinicianApproval: true,
      notAnOrder: true
    },
    reason: result.reason || 'Provisional candidate for clinician review only.',
    flags: Array.isArray(result.flags) ? result.flags : [],
    sourceSet: result.sourceSet || null,
    ruleVersion: result.ruleVersion || null,
    ddiScreeningStatus,
    requiresClinicianApproval: true,
    automatedPrescribing: false,
    actionable: false
  };
}

/** Convert an already-evaluated legacy rule result into a strictly gated candidate. */
export function createDoseCandidateFromRuleResult(ruleResult, context = {}) {
  if (!ruleResult || typeof ruleResult !== 'object') {
    return {
      status: 'MANUAL_REVIEW_REQUIRED', candidate: null,
      reason: 'The clinical rule engine returned no usable result.',
      requiresClinicianApproval: true, automatedPrescribing: false, actionable: false
    };
  }
  const flags = Array.isArray(ruleResult.flags) ? ruleResult.flags : [];
  const hasNonInformationalFlag = !Array.isArray(ruleResult.flags) || flags.some((flag) =>
    !flag || typeof flag !== 'object' || Array.isArray(flag) ||
    !informationalScalar(flag.severity) ||
    (flag.clinicalSeverity != null && !informationalScalar(flag.clinicalSeverity))
  );
  const explicitDose = ruleResult.doseGenerated === true &&
    typeof ruleResult.dose === 'string' && hasText(ruleResult.dose) &&
    typeof ruleResult.frequency === 'string' && hasText(ruleResult.frequency);
  const explicitlyClear = ruleResult.clinicalStatus === 'INFO' &&
    ruleResult.ddiScreeningStatus === 'COMPLETED' &&
    !hasNonInformationalFlag &&
    typeof ruleResult.status === 'string' && hasText(ruleResult.status) &&
    !/BLOCK|CONTRAINDICAT|REVIEW|MANUAL|INCOMPLETE|UNKNOWN|ERROR/i.test(ruleResult.status);
  if (!explicitDose || !explicitlyClear) {
    return {
      status: ruleResult.status || 'MANUAL_REVIEW_REQUIRED',
      candidate: null,
      reason: !explicitDose
        ? 'The selected drug rule did not explicitly generate both a dose and frequency. No candidate is available for this pathway.'
        : 'One or more clinical review/block conditions remain. The dose candidate is suppressed until clinician review is completed.',
      flags,
      sourceSet: ruleResult.sourceSet || ruleResult.raw?.source || null,
      ruleVersion: ruleResult.ruleVersion || ruleResult.raw?.ruleVersion || null,
      ddiScreeningStatus: ruleResult.ddiScreeningStatus || 'NOT_RUN',
      requiresClinicianApproval: true,
      automatedPrescribing: false,
      actionable: false
    };
  }
  const raw = ruleResult.raw || {};
  return {
    status: 'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',
    candidate: {
      drug: ruleResult.drug || raw.drug || null,
      indication: raw.indication || context.clinicalInfo?.indication || context.clinicalInfo?.primaryIndication || null,
      dose: ruleResult.dose,
      frequency: ruleResult.frequency,
      route: raw.route || 'Oral',
      instructions: Array.isArray(raw.instructions) ? [...raw.instructions] : [],
      sourceProfile: raw.sourceProfile || ruleResult.sourceSet || null,
      sourceReference: raw.doseSource || raw.source || null,
      sourceVersion: raw.doseSource?.version || null,
      sourceSections: raw.doseSource?.section ? [raw.doseSource.section] : [],
      ruleId: raw.doseRuleId || null,
      treatmentPhase: raw.treatmentPhase || null,
      ruleVersion: ruleResult.ruleVersion || raw.ruleVersion || null,
      region: context.region || null,
      requiresClinicianApproval: true,
      notAnOrder: true
    },
    reason: 'The configured rule engine generated a candidate and the shared safety gates returned no review/block flags. A qualified prescriber must independently verify the exact product label and patient record.',
    flags,
    ddiScreeningStatus: ruleResult.ddiScreeningStatus || 'NOT_RUN',
    requiresClinicianApproval: true,
    automatedPrescribing: false,
    actionable: false
  };
}

function evaluateSpecializedCandidate(drug, base, input) {
  const patient = input.patient || {};
  const clinical = input.clinicalInfo || {};
  const labs = input.laboratoryVitals || {};
  const safety = input.additionalSafety || {};
  const meds = Array.isArray(input.medications) ? input.medications : undefined;
  const names = getMedicationNames(meds || []);
  const unresolved = Number(countUnresolvedMedicationEntries(input.medications ?? null));
  const bleedingAnswers = [clinical.activeMajorBleeding, labs.activeBleeding];
  const bleedingKnownNegative = bleedingAnswers.length === 2 &&
    bleedingAnswers.every((v) => ['NO', 'FALSE', '0'].includes(upper(v)) || v === false);
  const bleedingPositive = bleedingAnswers.some((v) => v === true || (typeof v === 'string' && ['YES', 'TRUE', '1'].includes(upper(v))));
  const bleeding = bleedingKnownNegative ? false : bleedingPositive ? true : undefined;
  const region = normalizeRegion(input.region);
  const indication = normalizeIndication(clinical.indication || clinical.primaryIndication || clinical.condition);
  const medicationValue = input.medicationReconciliationStatus || safety.medicationReconciliationStatus || 'NOT_PERFORMED';
  const medicationStatus = typeof medicationValue === 'string' ? upper(medicationValue) : 'NOT_PERFORMED';
  const sexValue = patient.sex || patient.gender;
  const maleRecorded = typeof sexValue === 'string' && ['male', 'm'].includes(sexValue.trim().toLowerCase());
  const breastfeedingValue = safety.breastfeeding ?? (maleRecorded ? 'No' : undefined);
  const pregnancyValue = clinical.pregnancy ?? (maleRecorded ? 'No' : undefined);

  if (!base || !['INFO', 'REVIEW'].includes(upper(base.clinicalStatus))) {
    return manualFromBase(base, 'The shared clinical assessment did not return a reviewable result.');
  }

  if (drug === 'dabigatran') {
    const clinicalIndication = ['DVT', 'PE', 'DVT_PE'].includes(indication) && upper(clinical.treatmentPhase) === 'EXTENDED'
      ? 'EXTENDED_VTE' : indication;
    const allowed = indication === 'NVAF' && region === 'USA' ? ['US_NVAF_RENAL_DOSE_REVIEW'] : [];
    if (region === 'EU' && safety.euPradaxaIndividualizedReviewConfirmed === true) {
      allowed.push('EU_NVAF_AGE_75_TO_79_INDIVIDUAL_ASSESSMENT');
    }
    if (!isInfoOnly(base.flags, allowed)) {
      return manualFromBase(base, 'Shared safety or interaction alerts remain unresolved. The dabigatran candidate is suppressed.');
    }
    const result = evaluateDabigatranDoseCandidate({
      region, indication: clinicalIndication, age: patient.age,
      crcl: labs.crcl,
      crclMethod: 'COCKCROFT_GAULT',
      euPradaxaLabelVerified: ['110 mg', '150 mg'].includes(safety.euPradaxaCapsuleStrength),
      euPradaxaCapsuleStrength: safety.euPradaxaCapsuleStrength,
      euPradaxaVerapamilResolved: base.ddiAlerts?.some(alert => alert.labelDisposition === 'LABEL_DABIGATRAN_EU_VERAPAMIL') === true,
      usPradaxaRenalPgpResolved: base.ddiAlerts?.some(alert => alert.labelDisposition === 'LABEL_DABIGATRAN_RENAL_PGP_REDUCTION') === true,
      euPradaxaIndividualizedReviewConfirmed: safety.euPradaxaIndividualizedReviewConfirmed === true,
      euPradaxaGiCondition: safety.euPradaxaGiCondition,
      euPradaxaHighBleedingRiskConfirmed: safety.euPradaxaHighBleedingRiskConfirmed === true,
      euPradaxaClinicalReviewConfirmed: safety.euPradaxaClinicalReviewConfirmed === true,
      euPradaxaVtePgpReviewConfirmed: safety.euPradaxaVtePgpReviewConfirmed === true,
      euPradaxaOlderVteReviewConfirmed: safety.euPradaxaOlderVteReviewConfirmed === true,
      ddiScreeningCompleted: base.ddiScreeningStatus === 'COMPLETED',
      liverDisease: labs.liverDisease,
      cirrhosis: labs.cirrhosis,
      liverDiseaseExpectedImpactOnSurvival: safety.liverDiseaseExpectedImpactOnSurvival,
      alt: labs.alt ?? labs.ALT,
      ast: labs.ast ?? labs.AST,
      altUpperLimitNormal: labs.altUpperLimitNormal ?? labs.altULN ?? labs.ALT_ULN,
      astUpperLimitNormal: labs.astUpperLimitNormal ?? labs.astULN ?? labs.AST_ULN,
      weightKg: patient.weight,
      activeBleedingAnswers: bleedingAnswers,
      severeHypersensitivity: toBoolean(safety.severeHypersensitivity),
      mechanicalHeartValve: toBoolean(clinical.mechanicalValve),
      triplePositiveAPS: toBoolean(safety.triplePositiveAPS),
      pregnant: toBoolean(pregnancyValue),
      breastfeeding: toBoolean(breastfeedingValue),
      medications: names,
      medicationReconciliationStatus: medicationStatus,
      unresolvedMedicationCount: unresolved,
      orthopaedicPradaxaPgpResolved: base.ddiAlerts?.some(alert => alert.labelDisposition === 'LABEL_EMA_PRADAXA_ORTHO_PGP') === true,
      orthopaedicPradaxaVerapamilDailySelected: clinical.orthopaedicPradaxaVerapamilDailySelected === 'Yes',
      orthopaedicPradaxaCapsuleStrength: safety.orthopaedicPradaxaCapsuleStrength,
      orthopaedicPlan: {
        procedure: upper(clinical.orthopaedicProcedure), hoursAfterSurgery: clinical.orthopaedicHours,
        haemostasisConfirmed: toBoolean(clinical.orthopaedicHaemostasis),
        neuraxialSafetyVerified: toBoolean(clinical.orthopaedicNeuraxialSafety),
        initialDose: toBoolean(clinical.orthopaedicFirstDose),
        stage: clinical.orthopaedicPradaxaStage, confirmed: safety.orthopaedicPradaxaPlanConfirmed === true
      },
      parenteralLeadInDays: clinical.initialParenteralDays,
      priorVteTreatmentCompleted: clinical.priorVteTreatmentCompleted === true ||
        (typeof clinical.priorVteTreatmentCompleted === 'string' && ['YES', 'TRUE', '1'].includes(upper(clinical.priorVteTreatmentCompleted)))
    });
    return toUnifiedSpecializedResult(result, 'Dabigatran', base.ddiScreeningStatus);
  }

  if (drug === 'edoxaban') {
    const clinicalIndication = ['DVT', 'PE', 'DVT_PE'].includes(indication) && upper(clinical.treatmentPhase) === 'EXTENDED'
      ? 'EXTENDED_VTE' : indication;
    if (base.ddiScreeningStatus !== 'COMPLETED') {
      return manualFromBase(base, 'DDI screening is not confirmed complete. The edoxaban dose candidate is suppressed.');
    }
    const resolvedReductionCodes = [
      'RENAL_DOSE_REDUCTION_CHECK',
      'LOW_BODY_WEIGHT_REDUCTION_CHECK'
    ];
    if (!isInfoOnly(base.flags, resolvedReductionCodes)) {
      return manualFromBase(base, 'Shared safety or interaction alerts remain unresolved. The edoxaban candidate is suppressed.');
    }
    const booleanOrUndefined = (value) => toBoolean(value);
    const clinicalCurrent = upper(clinical.currentAnticoagulant);
    const medicationCurrent = upper(input.currentAnticoagulant);
    const shortTermPgp = base.ddiAlerts?.find(alert => alert.labelDisposition === 'LABEL_SAVAYSA_SHORT_TERM_PGP');
    const result = generateEdoxabanDoseCandidate({
      usVteShortTermPgpExposure: shortTermPgp
        ? { ingredient: shortTermPgp.medicine, route: 'oral', shortTerm: true, confirmed: true }
        : undefined,
      alt: labs.alt, ast: labs.ast, bilirubin: labs.bilirubin,
      altUpperLimitNormal: labs.altUpperLimitNormal, astUpperLimitNormal: labs.astUpperLimitNormal,
      bilirubinUpperLimitNormal: labs.bilirubinUpperLimitNormal,
      region, indication: clinicalIndication, age: patient.age,
      currentAnticoagulant: clinicalCurrent === medicationCurrent ? medicationCurrent : '',
      priorVteTreatmentCompleted: toBoolean(clinical.priorVteTreatmentCompleted),
      crcl: labs.crcl, weight: patient.weight,
      verifiedNoExtraReduction: base.ddiAlerts?.some(alert => alert.labelDisposition === 'EDOXABAN_NO_EXTRA_REDUCTION') === true,
      euHighCrclAssessmentRequested: clinical.euLixianaHighCrcl === 'Yes',
      euHighCrclBalanceConfirmed: clinical.euLixianaHighCrclBalance === 'Yes',
      concomitantMedications: names,
      medicationReconciliationStatus: medicationStatus,
      ddiScreeningCompleted: base.ddiScreeningStatus === 'COMPLETED',
      unclassifiedPgpInhibitorPresent: unresolved > 0,
      activeBleeding: bleeding,
      mechanicalHeartValve: booleanOrUndefined(clinical.mechanicalValve),
      moderateSevereMitralStenosis: booleanOrUndefined(clinical.rheumaticMitralStenosis),
      triplePositiveAPS: booleanOrUndefined(safety.triplePositiveAPS),
      pregnant: booleanOrUndefined(pregnancyValue),
      breastfeeding: booleanOrUndefined(breastfeedingValue),
      hepaticCoagulopathy: booleanOrUndefined(safety.hepaticCoagulopathy),
      severeHypersensitivity: booleanOrUndefined(safety.severeHypersensitivity),
      liverDisease: booleanOrUndefined(labs.liverDisease),
      cirrhosis: booleanOrUndefined(labs.cirrhosis),
      parenteralLeadInCompleted: (typeof clinical.initialParenteralDays === 'number' || typeof clinical.initialParenteralDays === 'string') &&
        clinical.initialParenteralDays !== '' && Number.isFinite(Number(clinical.initialParenteralDays)) &&
        Number(clinical.initialParenteralDays) >= 5,
      parenteralLeadInDays: clinical.initialParenteralDays
    });
    return toUnifiedSpecializedResult(result, 'Edoxaban', base.ddiScreeningStatus);
  }
  return createDoseCandidateFromRuleResult(base, input);
}

/**
 * Evaluate one selected NOAC. Specialized candidate modules are now called
 * only after the shared adapter's safety/interaction review has completed.
 */
export function evaluateNoacDoseCandidate(input = {}) {
  const base = evaluateNoacClinicalRules(input);
  const drug = clean(input.drug).toLowerCase();
  const region = normalizeRegion(input.region);
  const gated = gateRegionalCandidate(evaluateSpecializedCandidate(drug, base, input), region, drug, input.additionalSafety?.indiaProduct);
  if (region === 'INDIA') {
    if (indiaAnticoagulantHistoryConflict(input.clinicalInfo,input.currentAnticoagulant)) {
      const reason = 'Current anticoagulant history conflicts between Clinical Information and Medication Details. Reconcile the actual current agent and transition before relying on a dose or switching candidate.';
      const flag = { severity:'REVIEW', code:'INDIA_CURRENT_AGENT_CONFLICT', message:reason };
      const blocked = /BLOCK|CONTRAINDICAT/i.test(String(base?.clinicalStatus || '') + ' ' + String(base?.status || ''));
      const ruleReview = { ...base, status:blocked?base.status:'MANUAL_REVIEW_REQUIRED', clinicalStatus:blocked?base.clinicalStatus:'REVIEW', flags:[...(base?.flags || []),flag], dose:null, frequency:null, doseGenerated:false, doseCandidate:null, instructions:[], raw:base?.raw?{...base.raw,dose:null,frequency:null,doseGenerated:false,instructions:[]}:base?.raw };
      return {...gated,status:gated.candidate?'MANUAL_REVIEW_REQUIRED':gated.status,candidate:null,reason,flags:[...(gated.flags||[]),flag],ruleReview};
    }
    const authorizationHold = indiaAuthorizationHold109({region,drug,profile:input.additionalSafety?.indiaProduct?.profile,indication:input.clinicalInfo?.indication,treatmentPhase:input.clinicalInfo?.treatmentPhase});
    if (authorizationHold) {
      const flag = { ...authorizationHold };
      const blocked = /BLOCK|CONTRAINDICAT/i.test(String(base?.clinicalStatus || '') + ' ' + String(base?.status || ''));
      const ruleReview = { ...base, status:blocked?base.status:'MANUAL_REVIEW_REQUIRED',clinicalStatus:blocked?base.clinicalStatus:'REVIEW',flags:[...(base?.flags||[]),flag],dose:null,frequency:null,doseGenerated:false,doseCandidate:null,instructions:[],raw:base?.raw?{...base.raw,dose:null,frequency:null,doseGenerated:false,instructions:[]}:base?.raw };
      return {...gated,status:gated.candidate?'MANUAL_REVIEW_REQUIRED':gated.status,candidate:null,reason:flag.message,flags:[...(gated.flags||[]),flag],ruleReview};
    }
    const review = indiaCardioversionReview(input.clinicalInfo, drug, input.medicationHistory);
    if (review.status !== 'NOT_REQUESTED' && (!review.allowExistingInitiationCandidate || gated.candidate?.ruleId !== 'APIXABAN_INDIA_NVAF_CARDIOVERSION_START' || !['', 'NONE'].includes(upper(input.currentAnticoagulant)) || !['', 'NONE'].includes(upper(input.clinicalInfo?.currentAnticoagulant)))) {
      const reason = 'Indian cardioversion held for specialist review. ' + review.issues.join(' ') + ' ' + (gated.candidate ? '' : gated.reason || '');
      const flag = { severity: 'REVIEW', code: 'INDIA_CARDIOVERSION_HELD', message: reason };
      const blocked = /BLOCK|CONTRAINDICAT/i.test(String(base?.clinicalStatus || '') + ' ' + String(base?.status || ''));
      const ruleReview = { ...base, status: blocked ? base.status : 'MANUAL_REVIEW_REQUIRED', clinicalStatus: blocked ? base.clinicalStatus : 'REVIEW', flags: [...(base?.flags || []), flag], dose: null, frequency: null, doseGenerated: false, doseCandidate: null, instructions: [], raw: base?.raw ? { ...base.raw, dose: null, frequency: null, doseGenerated: false, instructions: [] } : base?.raw };
      return { ...gated, status: gated.candidate ? 'MANUAL_REVIEW_REQUIRED' : gated.status, candidate: null, reason, flags: [...(gated.flags || []), flag], ruleReview };
    }
  }
  if (region === 'INDIA' && gated.candidate) {
    const window = indiaTreatmentWindow(gated.candidate,input.additionalSafety?.indiaProduct?.profile,input.clinicalInfo);
    if (window) return { ...gated, candidate: { ...gated.candidate, treatmentWindow: window }, ruleReview: base };
  }
  return { ...gated, ruleReview: base };
}

/** Evaluate several selected NOACs independently; never rank or auto-select. */
export function evaluateNoacDoseCandidates(input = {}) {
  const drugs = Array.isArray(input.drugs) ? input.drugs : [input.drug].filter(Boolean);
  if (!drugs.length) {
    return {
      status: 'MANUAL_REVIEW_REQUIRED', results: [],
      reason: 'Select at least one supported NOAC for assessment.',
      requiresClinicianApproval: true, automatedPrescribing: false, actionable: false
    };
  }
  const results = drugs.map((drug) => ({
    drug,
    ...evaluateNoacDoseCandidate({ ...input, drugs: undefined, drug })
  }));
  const available = results.filter((item) => getDisplayableDoseCandidate(item) !== null);
  return {
    status: available.length ? 'CANDIDATE_RESULTS_REQUIRE_CLINICIAN_APPROVAL' : 'MANUAL_REVIEW_REQUIRED',
    results,
    candidateCount: available.length,
    preferredDrugSelected: false,
    requiresClinicianApproval: true,
    automatedPrescribing: false,
    actionable: false
  };
}
export default evaluateNoacDoseCandidate;
