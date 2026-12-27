import { hepaticAssessmentIssue } from './childPughCalculator.mjs';
import { renalMeasurementAgrees } from './renalMeasurement.mjs';
import { buildAdvancedRenalFlag } from '../clinicalRules/advancedRenalReview.js';
import { isAspirinIngredient, isVascularXareltoRule, verifyAcsDualAntiplatelets, verifyVascularAspirin } from '../clinicalRules/xareltoVascularPlan.js';
/**
 * NOACare shared clinical-rule adapter — safety-gate consolidation.
 * Adult-only decision support. This module does not autonomously prescribe,
 * stop, start, switch, bridge, or modify anticoagulant treatment.
 * Unknown information is never silently converted to a negative finding.
 */
import { evaluateApixaban } from '../clinicalRules/apixabanRules.js';
import { evaluateDabigatranRules } from '../clinicalRules/dabigatranRules.js';
import { evaluateEdoxabanRules } from '../clinicalRules/edoxabanRules.js';
import { evaluateRivaroxabanRules } from '../clinicalRules/rivaroxabanRules.js';
import { eligibleInteractionModifier } from './interactionAdjustmentPolicy.js';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';

const text = (value) => String(value ?? '').trim();
const norm = (value) => text(value).toLowerCase();
// Clinical identity and attestations must be actual strings, not coercible arrays/objects.
const clinicalText = value => typeof value === 'string' ? value.trim() : '';
const recordedSex = patient => clinicalText(patient?.sex || patient?.gender).toLowerCase();
export const isKnownYesNo = (value) => {
  if (typeof value === 'boolean') return true;
  return typeof value === 'string' && ['yes', 'no', 'true', 'false', '1', '0'].includes(norm(value));
};
export const yes = (value) => value === true ||
  (typeof value === 'string' && ['yes', 'true', '1'].includes(norm(value)));
export const no = (value) => value === false ||
  (typeof value === 'string' && ['no', 'false', '0'].includes(norm(value)));

// Canonical India clinical finding; explicit legacy auxiliary reports may only
// strengthen a hold. Absent legacy fields are not manufactured as negative.
export function resolveMajorBleedingLesion(clinicalInfo = {}, additionalSafety = {}) {
  const reports = [clinicalInfo, additionalSafety].filter(source => Object.hasOwn(source ?? {}, 'majorBleedingLesion')).map(source => source.majorBleedingLesion);
  if (!reports.length) return undefined;
  if (reports.some(value => value === 'Yes' || value === true)) return 'Yes';
  return reports.every(value => value === 'No' || value === false) ? 'No' : 'Unknown';
}

/** Positive from either source wins; negative is confirmed only when both
 * independent form sources explicitly say No. */
export function resolveActiveBleeding(values = []) {
  const answers = Array.isArray(values) ? values : [];
  // A positive answer from either source takes priority. A negative result is
  // confirmed only when BOTH independent form fields explicitly say No.
  // Missing, unknown, malformed, or partial input remains unknown.
  const active = answers.some(yes);
  const known = active || (
    answers.length === 2 &&
    answers.every(no)
  );
  return { active, known };
}

const ingredientText = value => typeof value === 'string' ? value.trim() : '';

function extractResolvedMedicationIngredients(medicine) {
  if (!medicine || typeof medicine !== 'object') return [];
  const structuredIngredients = Array.isArray(medicine.ingredients)
    ? medicine.ingredients.map((item) => ingredientText(typeof item === 'string' ? item : item?.name || item?.genericName || item?.ingredient)).filter(Boolean)
    : [];
  const primaryIngredient = ingredientText(
    medicine.genericName || medicine.active_ingredient || medicine.activeIngredient ||
    medicine.ingredient || medicine.name || medicine.displayName
  );
  // Prefer resolved ingredient lists for combination products. For ordinary
  // records, retain a single normalized ingredient/name for legacy callers.
  const values = Object.hasOwn(medicine, 'ingredients') ? structuredIngredients : [primaryIngredient];
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

export function getMedicationNames(medications = []) {
  if (!Array.isArray(medications)) return [];
  return medications.flatMap((medicine) => {
    if (typeof medicine === 'string') return [text(medicine)].filter(Boolean);
    const isRxNorm = medicine?.source === 'RxNorm' || Boolean(medicine?.rxnormId);
    if (isRxNorm && medicine?.ingredientResolutionStatus !== 'resolved') return [];
    return extractResolvedMedicationIngredients(medicine);
  });
}

export function countUnresolvedMedicationEntries(medications = []) {
  if (!Array.isArray(medications)) return 1;
  return medications.filter((medicine) => {
    if (typeof medicine === 'string') return !text(medicine);
    const isRxNorm = medicine?.source === 'RxNorm' || Boolean(medicine?.rxnormId);
    if (isRxNorm && (medicine?.ingredientResolutionStatus !== 'resolved' || !Array.isArray(medicine.ingredients) || !medicine.ingredients.length)) return true;
    if (medicine && Object.hasOwn(medicine, 'ingredients') && (!Array.isArray(medicine.ingredients) || !medicine.ingredients.length || medicine.ingredients.some(item => !ingredientText(typeof item === 'string' ? item : item?.name || item?.genericName || item?.ingredient)))) return true;
    return extractResolvedMedicationIngredients(medicine).length === 0;
  }).length;
}

export const CLINICAL_STATUS = Object.freeze({
  BLOCK: 'BLOCK',
  REVIEW: 'REVIEW',
  INFO: 'INFO'
});

function normalizeFlagSeverity(value) {
  const original = text(value).toUpperCase();
  if (['BLOCK', 'CONTRAINDICATED', 'CONTRAINDICATION', 'HARD_STOP'].includes(original)) {
    return { severity: 'BLOCK', sourceSeverity: original || null };
  }
  if (['HIGH', 'CRITICAL', 'SEVERE'].includes(original)) {
    // High-priority alerts are not automatically equivalent to a
    // contraindication. They require clinician review and suppress doses.
    return { severity: 'HIGH', sourceSeverity: original };
  }
  if (['REVIEW', 'WARNING', 'CAUTION', 'MODERATE', 'LOW'].includes(original)) {
    return { severity: 'REVIEW', sourceSeverity: original };
  }
  if (original === 'INFO' || original === 'INFORMATION' || original === 'INFORMATIONAL') {
    return { severity: 'INFO', sourceSeverity: original };
  }
  // Unknown and missing severities fail closed; never treat them as INFO.
  return { severity: 'REVIEW', sourceSeverity: original || null, severityWasUnrecognized: true };
}

function normalizeFlags(flags = []) {
  return flags.map((flag, index) => {
    if (!flag || typeof flag !== 'object') {
      return {
        severity: 'REVIEW',
        sourceSeverity: null,
        severityWasUnrecognized: true,
        code: `UNSTRUCTURED_FLAG_${index + 1}`,
        message: text(flag) || 'An unstructured clinical alert was returned. Manual review is required.'
      };
    }
    const mapped = normalizeFlagSeverity(flag.severity);
    return { ...flag, ...mapped };
  });
}

/**
 * Public status normalizer used by contract tests and downstream UI adapters.
 * Unknown statuses deliberately fail closed to clinician review.
 */
export function normalizeClinicalStatus(sourceStatus, flags = []) {
  const normalizedFlags = normalizeFlags(Array.isArray(flags) ? flags : []);
  const normalizedStatus = text(sourceStatus).toUpperCase();
  const derived = deriveClinicalStatus(normalizedFlags, normalizedStatus);
  if (derived !== CLINICAL_STATUS.INFO) return derived;

  // Only explicitly recognized non-blocking source states may remain INFO.
  // Unknown legacy values fail closed to clinician review.
  const recognizedInformationalStates = new Set([
    'INFO', 'INFORMATION', 'INFORMATIONAL',
    'DOSE_SUGGESTION_AVAILABLE', 'ASSESSMENT_ALLOWED',
    'ALLOWED', 'SUCCESS', 'OK'
  ]);
  return recognizedInformationalStates.has(normalizedStatus)
    ? CLINICAL_STATUS.INFO
    : CLINICAL_STATUS.REVIEW;
}

function deriveClinicalStatus(flags = [], sourceStatus = '') {
  const status = text(sourceStatus).toUpperCase();
  if (isBlockingStatus(status) || flags.some((flag) => flag.severity === 'BLOCK')) {
    return CLINICAL_STATUS.BLOCK;
  }
  if (/REVIEW|MANUAL|HIGH_PRIORITY|INCOMPLETE|UNKNOWN|REQUIRED|ERROR|UNAVAILABLE/.test(status) ||
      flags.some((flag) => flag.severity !== 'INFO')) {
    return CLINICAL_STATUS.REVIEW;
  }
  return CLINICAL_STATUS.INFO;
}

function normalizeResult(drug, raw, prefix = 'CLINICAL_RULE') {
  if (!raw || typeof raw !== 'object') {
    return {
      drug,
      status: 'MANUAL_REVIEW_REQUIRED',
      flags: [{ severity: 'BLOCK', code: 'RULE_RESULT_UNAVAILABLE', message: 'The selected clinical rule engine did not return a usable result. Do not rely on this assessment; obtain manual clinician review.' }],
      raw: null,
      ddiScreeningStatus: 'NOT_RUN',
      ddiScreeningCompleted: false,
      disclaimer: 'No result is not evidence of safety. Verify the exact current local product information.'
    };
  }
  const rawFlags = Array.isArray(raw.flags) ? raw.flags : [];
  const warnings = Array.isArray(raw.warnings) ? raw.warnings : [];
  const flags = normalizeFlags([
    ...rawFlags,
    ...warnings.map((message, index) => ({ severity: 'REVIEW', code: `${prefix}_WARNING_${index + 1}`, message: String(message) }))
  ]);
  return {
    drug,
    status: raw.status || 'MANUAL_REVIEW_REQUIRED',
    sourceStatus: raw.status || null,
    flags,
    dose: raw.dose ?? null,
    frequency: raw.frequency ?? null,
    doseGenerated: raw.doseGenerated === true,
    route: raw.route || 'Oral',
    instructions: Array.isArray(raw.instructions) ? raw.instructions : [],
    doseCandidate: raw.doseCandidate || null,
    ddiAlerts: Array.isArray(raw.ddiAlerts) ? raw.ddiAlerts : [],
    ddiScreeningStatus: ['NOT_RUN', 'INCOMPLETE', 'COMPLETED'].includes(raw.ddiScreeningStatus)
      ? raw.ddiScreeningStatus
      : 'NOT_RUN',
    ddiScreeningCompleted: raw.ddiScreeningStatus === 'COMPLETED',
    ruleVersion: raw.ruleVersion || null,
    sourceSet: raw.sourceSet || raw.source || null,
    sourceProfile: raw.sourceProfile ?? null,
    disclaimer: raw.disclaimer || 'Decision support only. Verify the current local product information and complete clinician review.',
    raw
  };
}

function appendFlag(flags, code, message, severity = 'REVIEW') {
  if (!flags.some((flag) => flag?.code === code)) flags.push({ severity, code, message });
}

// Drug engines may communicate a contraindication/block in status rather than
// a severity flag. Treat either representation as a hard stop.
function isBlockingStatus(value) {
  return /BLOCK|CONTRAINDICAT/i.test(text(value));
}

/** Shared gates apply after the drug engine. They can only increase caution.
 * Dose suggestions are suppressed whenever a shared gate is triggered. */
export function applyUniversalReviewGates(result, context = {}) {
  if (!result || typeof result !== 'object') return result;
  const flags = Array.isArray(result.flags) ? [...result.flags] : [];
  const {
    medications,
    medicationReconciliationStatus,
    unresolvedMedicationCount = 0,
    activeBleedingKnown = false,
    activeBleeding = false,
    clinicalInfo = {},
    additionalSafety = {},
    patient = {},
    region = '',
    crcl = null
  } = context;
  let suppressDose = false;
  const engineStatus = result.status ?? result.raw?.status;
  if (isBlockingStatus(result.status) || isBlockingStatus(result.raw?.status)) {
    appendFlag(
      flags,
      'DRUG_ENGINE_BLOCKING_STATUS',
      `The drug-specific rule engine returned a blocking status (${text(engineStatus)}). Dose and frequency suggestions are suppressed; obtain clinician review.`,
      'BLOCK'
    );
    suppressDose = true;
  }
  const gate = (code, message, severity = 'REVIEW') => {
    appendFlag(flags, code, message, severity);
    suppressDose = true;
  };

  const scalar = value => typeof value === 'number' ? Number.isFinite(value)
    : typeof value === 'string' && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim());
  if ([patient.age, patient.weight, crcl, context.laboratoryVitals?.serumCreatinine]
    .some(value => value != null && value !== '' && !scalar(value))) {
    gate('INVALID_MEASUREMENT_FORMAT', 'Confirm the age, weight, creatinine and clearance as single decimal values.', 'BLOCK');
  }
  const hepaticIssue = hepaticAssessmentIssue(context.laboratoryVitals);
  if (hepaticIssue) gate(hepaticIssue.code, hepaticIssue.message);
  if (!renalMeasurementAgrees(patient, context.laboratoryVitals)) {
    gate('RENAL_MEASUREMENT_CONFLICT', 'Re-enter the creatinine result and unit in Laboratory & Vitals. The recorded value or Cockcroft–Gault estimate is inconsistent.', 'BLOCK');
  }
  const ageText = text(patient?.age);
  const age = ageText === '' ? null : Number(ageText);
  if (age === null) gate('AGE_MISSING', 'Patient age is missing. This adult-only NOACare assessment cannot generate a dose until age is confirmed.');
  else if (!Number.isInteger(age) || age < 0 || age > 120) gate('AGE_INVALID', 'Patient age is invalid. Enter completed years from 0 to 120; no dose suggestion is permitted.', 'BLOCK');
  else if (age < 18) gate('PAEDIATRIC_PATIENT_NOT_SUPPORTED', 'Patient is under 18 years. Adult NOACare rules are stopped; obtain specialist paediatric anticoagulation review.', 'BLOCK');

  const crclText = crcl === null || crcl === undefined ? '' : String(crcl).trim();
  const numericCrcl = crclText === '' ? null : Number(crclText);
  if (numericCrcl === null) gate('CRCL_MISSING', 'Cockcroft–Gault CrCl is missing. Renal assessment is essential before interpreting NOAC suitability or dose.');
  else if (!Number.isFinite(numericCrcl) || numericCrcl <= 0) gate('CRCL_INVALID', 'Cockcroft–Gault CrCl must be a finite value greater than zero. Check age, weight, serum creatinine and units.', 'BLOCK');

  const regionCode = norm(region);
  if (!['india', 'in', 'usa', 'us', 'united states', 'eu', 'eea', 'europe', 'european union'].includes(regionCode)) {
    gate('REGION_NOT_CONFIGURED', 'Select a supported prescribing reference region (India, USA or EU). No regional NOAC rules can be applied.');
  }

  const medsProvided = Array.isArray(medications);
  const recon = clinicalText(medicationReconciliationStatus).toUpperCase();
  const reconComplete = recon === 'COMPLETE';
  const emptyConfirmed = recon === 'EMPTY_CONFIRMED';

  if (!medsProvided) {
    gate('MEDICATION_RECONCILIATION_REQUIRED', 'A valid medication list is not available. Complete medication reconciliation, including prescription, OTC, herbal and supplement products.');
  } else {
    if (unresolvedMedicationCount > 0) {
      gate('UNRESOLVED_MEDICATIONS', `${unresolvedMedicationCount} medication item(s) have unresolved ingredients. Resolve the ingredients or document a separate pharmacist interaction review before relying on DDI screening.`);
    }
    if (!reconComplete && !emptyConfirmed) {
      gate('MEDICATION_RECONCILIATION_INCOMPLETE', 'Medication reconciliation is not confirmed complete. Review prescription medicines, OTC products, herbal products and supplements.');
    }
    if (reconComplete && medications.length === 0) {
      gate('EMPTY_LIST_NOT_CONFIRMED', 'The medicine list is empty but the status is COMPLETE. Use EMPTY_CONFIRMED only after explicitly confirming that the patient takes no concomitant medicines.');
    }
    if (emptyConfirmed && medications.length > 0) {
      gate('EMPTY_CONFIRMATION_CONFLICT', 'EMPTY_CONFIRMED conflicts with recorded medicines. Reconcile the list and select the correct status.');
    }
  }

  if (activeBleeding && activeBleedingKnown) {
    gate('ACTIVE_BLEEDING_SHARED_GATE', 'Active pathological/clinically significant bleeding is reported. Routine NOAC assessment is stopped; urgent clinician assessment is required.', 'BLOCK');
  } else if (!activeBleedingKnown) {
    gate('SAFETY_STATUS_UNKNOWN_ACTIVE_BLEEDING', 'Active bleeding status is not confirmed negative across the available assessment fields. Confirm before interpreting NOAC suitability.');
  }

  const safetyChecks = [
    [clinicalInfo?.mechanicalValve, 'SAFETY_STATUS_UNKNOWN_MECHANICAL_VALVE', 'Mechanical/prosthetic heart-valve status is unknown; confirm it.'],
    [clinicalInfo?.rheumaticMitralStenosis, 'SAFETY_STATUS_UNKNOWN_MITRAL_STENOSIS', 'Moderate/severe mitral-stenosis status is unknown; confirm it.'],
    [additionalSafety?.triplePositiveAPS, 'SAFETY_STATUS_UNKNOWN_TRIPLE_POSITIVE_APS', 'Triple-positive antiphospholipid syndrome status is unknown; confirm the antibody profile.'],
    [additionalSafety?.hepaticCoagulopathy, 'SAFETY_STATUS_UNKNOWN_HEPATIC_COAGULOPATHY', 'Hepatic coagulopathy with clinically relevant bleeding risk is unknown; confirm hepatic status.'],
    [additionalSafety?.severeHypersensitivity, 'SAFETY_STATUS_UNKNOWN_SEVERE_HYPERSENSITIVITY', 'Severe hypersensitivity to the selected anticoagulant or excipients is unknown; confirm it.']
  ];
  for (const [value, code, message] of safetyChecks) if (!isKnownYesNo(value)) gate(code, message);

  if (yes(clinicalInfo?.mechanicalValve)) gate('MECHANICAL_VALVE_SHARED_GATE', 'A mechanical/prosthetic heart valve is reported. Routine DOAC pathways are not appropriate; specialist anticoagulation review is required.', 'BLOCK');
  if (yes(clinicalInfo?.rheumaticMitralStenosis)) gate('MITRAL_STENOSIS_SHARED_GATE', 'Moderate/severe rheumatic mitral stenosis is reported. Routine DOAC pathways are not appropriate; specialist review is required.', 'BLOCK');
  if (yes(additionalSafety?.triplePositiveAPS)) gate('TRIPLE_POSITIVE_APS_SHARED_GATE', 'Triple-positive antiphospholipid syndrome is reported. Do not use a routine DOAC pathway; specialist anticoagulation review is required.', 'BLOCK');
  if (yes(additionalSafety?.hepaticCoagulopathy)) gate('HEPATIC_COAGULOPATHY_SHARED_GATE', 'Hepatic disease with coagulopathy and clinically relevant bleeding risk is reported. Stop routine NOAC assessment and obtain clinician review.', 'BLOCK');
  if (yes(additionalSafety?.severeHypersensitivity)) gate('SEVERE_HYPERSENSITIVITY_SHARED_GATE', 'Severe hypersensitivity to the selected anticoagulant/excipients is reported. Do not proceed with routine assessment.', 'BLOCK');

  const sex = recordedSex(patient);
  const maleRecorded = ['male', 'm'].includes(sex);
  const femaleRecorded = ['female', 'f'].includes(sex);
  if (!maleRecorded && !femaleRecorded) {
    gate('SAFETY_STATUS_UNKNOWN_REPRODUCTIVE_APPLICABILITY', 'Patient sex/reproductive applicability is not recorded. Confirm whether pregnancy and breastfeeding assessment applies.');
  }
  // The current UI records male/female sex. For male-recorded patients these
  // two fields are not assessed; for female/unknown sex they must be explicit.
  const pregnancyApplies = !maleRecorded;
  if (pregnancyApplies && !isKnownYesNo(clinicalInfo?.pregnancy)) gate('SAFETY_STATUS_UNKNOWN_PREGNANCY', 'Pregnancy status is unknown; confirm rather than assuming No.');
  if (pregnancyApplies && yes(clinicalInfo?.pregnancy)) gate('PREGNANCY_SHARED_GATE', 'Pregnancy is reported. Routine NOAC selection/dose assessment is stopped; obtain specialist anticoagulation review.', 'BLOCK');
  if (pregnancyApplies && !isKnownYesNo(additionalSafety?.breastfeeding)) gate('SAFETY_STATUS_UNKNOWN_BREASTFEEDING', 'Breastfeeding status is unknown; confirm rather than assuming No.');
  if (pregnancyApplies && yes(additionalSafety?.breastfeeding)) gate('BREASTFEEDING_SHARED_GATE', 'Breastfeeding is reported. Routine NOAC selection/dose assessment is stopped; obtain specialist review.', 'BLOCK');

  // A candidate dose must never remain visible when any non-informational
  // warning/review/block flag exists. Drug engines commonly return a dose
  // alongside warnings; normalizing those warnings to REVIEW must therefore
  // suppress the candidate just as a shared gate does.
  const normalizedFlags = normalizeFlags(flags);
  flags.splice(0, flags.length, ...normalizedFlags);
  const hasNonInformationalFlag = flags.some((flag) => flag.severity !== 'INFO');
  if (hasNonInformationalFlag) suppressDose = true;

  // A review-required status without a structured flag is also not an
  // authorization to display a dose candidate.
  const normalizedEngineStatus = text(engineStatus).toUpperCase();
  if (/^(MANUAL_REVIEW_REQUIRED|REVIEW_REQUIRED|BLOCK|BLOCK_AND_CLINICIAN_REVIEW|HIGH_PRIORITY_CLINICIAN_REVIEW|CONTRAINDICATED|ADULT_ASSESSMENT_BLOCKED_SPECIALIST_REVIEW|INCOMPLETE|ERROR|UNAVAILABLE)$/.test(normalizedEngineStatus)) {
    suppressDose = true;
  }

  if (suppressDose) {
    result.dose = null;
    result.frequency = null;
    result.doseGenerated = false;
    if (result.raw && typeof result.raw === 'object') {
      result.raw.dose = null;
      result.raw.frequency = null;
      result.raw.doseGenerated = false;
      if (Array.isArray(result.raw.instructions)) result.raw.instructions = [];
      if (Array.isArray(result.raw.warnings) && !result.raw.warnings.includes('A safety/data-quality gate suppressed the dose suggestion.')) result.raw.warnings.push('A safety/data-quality gate suppressed the dose suggestion.');
    }
  }

  result.flags = flags;
  const hasBlock = flags.some((flag) => flag.severity === 'BLOCK');
  const hasHigh = flags.some((flag) => flag.severity === 'HIGH');
  const hasReview = flags.some((flag) => flag.severity === 'REVIEW');
  if (hasBlock) result.status = 'BLOCK_AND_CLINICIAN_REVIEW';
  else if (hasHigh) result.status = 'HIGH_PRIORITY_CLINICIAN_REVIEW';
  else if (hasReview) result.status = 'MANUAL_REVIEW_REQUIRED';

  const sourceStatus = result.sourceStatus || engineStatus || result.status;
  result.clinicalStatus = deriveClinicalStatus(flags, sourceStatus);
  result.statusContractVersion = '1.0.0';
  result.statusContract = {
    level: result.clinicalStatus,
    sourceStatus: sourceStatus || null,
    requiresClinicianReview: true,
    automatedPrescribing: false
  };
  result.requiresClinicianReview = true;
  result.automatedPrescribing = false;
  return result;
}

export function evaluateNoacClinicalRules({
  drug, currentAnticoagulant,
  patient = {},
  clinicalInfo = {},
  laboratoryVitals = {},
  medications,
  region = '',
  apixabanProfile = '',
  medicationReconciliationStatus = '',
  additionalSafety = {}
} = {}) {
  const selectedDrug = clinicalText(drug).toLowerCase();
  const indication = clinicalText(clinicalInfo.indication || clinicalInfo.primaryIndication || clinicalInfo.condition).toUpperCase();
  const medList = Array.isArray(medications) ? medications : undefined;
  const medNames = getMedicationNames(medList || []);
  const unresolvedMedicationCount = countUnresolvedMedicationEntries(medications ?? null);
  const reconStatus = clinicalText(medicationReconciliationStatus || additionalSafety.medicationReconciliationStatus || 'NOT_PERFORMED').toUpperCase() || 'NOT_PERFORMED';
  const oralExposureEntries = medList?.map(item => ({
    ingredients: getMedicationNames([item]),
    route: item?.route,
    routeConfirmed: item?.routeConfirmed
  }));
  const usApixabanAdjustmentConfirmed = selectedDrug === 'apixaban' && ['NVAF', 'DVT', 'PE'].includes(indication) &&
    ['usa', 'us', 'united states'].includes(norm(region)) &&
    additionalSafety.usApixabanUnadjustedRegimenConfirmed === true &&
    reconStatus === 'COMPLETE' && unresolvedMedicationCount === 0 &&
    Number(laboratoryVitals.crcl) >= 30 &&
    no(laboratoryVitals.liverDisease) && no(laboratoryVitals.cirrhosis) &&
    Boolean(eligibleInteractionModifier('US_ELIQUIS', oralExposureEntries));
  const usApixabanInteractionBaseDose = rawRuleId => ({
    APIXABAN_USA_NVAF_CONFIRMED_DUAL_INHIBITOR: '5 mg',
    APIXABAN_USA_VTE_INITIAL_CONFIRMED_DUAL_INHIBITOR: '10 mg',
    APIXABAN_USA_VTE_CONTINUATION_CONFIRMED_DUAL_INHIBITOR: '5 mg'
  })[rawRuleId];
  const usPradaxaPgpConfirmed = selectedDrug === 'dabigatran' && indication === 'NVAF' &&
    ['usa', 'us', 'united states'].includes(norm(region)) && additionalSafety.usPradaxaPgpProductConfirmed === true &&
    Number(laboratoryVitals.crcl) > 30 && Number(laboratoryVitals.crcl) <= 50 &&
    no(laboratoryVitals.liverDisease) && no(laboratoryVitals.cirrhosis) &&
    reconStatus === 'COMPLETE' && unresolvedMedicationCount === 0 &&
    Boolean(eligibleInteractionModifier('US_PRADAXA', oralExposureEntries));
  const euPradaxaVerapamilIndication = indication === 'NVAF' ||
    (['DVT', 'PE', 'VTE', 'DVT_PE', 'EXTENDED_VTE'].includes(indication) &&
      (Number(patient.age) < 75 || (Number(patient.age) >= 80 && additionalSafety.euPradaxaOlderVteReviewConfirmed === true)) &&
      additionalSafety.euPradaxaVtePgpReviewConfirmed === true);
  const euPradaxaVerapamilConfirmed = selectedDrug === 'dabigatran' && euPradaxaVerapamilIndication &&
    ['eu', 'eea', 'europe', 'european union'].includes(norm(region)) &&
    additionalSafety.euPradaxaClinicalReviewConfirmed === true &&
    additionalSafety.euPradaxaCapsuleStrength === '110 mg' && Number(laboratoryVitals.crcl) > 50 &&
    reconStatus === 'COMPLETE' && unresolvedMedicationCount === 0 &&
    Boolean(eligibleInteractionModifier('EU_PRADAXA', oralExposureEntries));
  const edoxabanNoExtraReduction = selectedDrug === 'edoxaban' &&
    additionalSafety.edoxabanPgpProductConfirmed === true && reconStatus === 'COMPLETE' &&
    unresolvedMedicationCount === 0 && oralExposureEntries?.length === 1 &&
    ((norm(region) === 'eu' && ['NVAF','DVT','PE','DVT_PE'].includes(indication) &&
      norm(clinicalInfo.treatmentPhase) !== 'extended') ||
     (norm(region) === 'usa' && indication === 'NVAF')) &&
    eligibleInteractionModifier('EDOXABAN_NO_EXTRA_REDUCTION', oralExposureEntries);
  const savaysaTemporaryInhibitor = selectedDrug === 'edoxaban' &&
    ['usa', 'us', 'united states'].includes(norm(region)) &&
    ['DVT', 'PE', 'VTE', 'DVT_PE', 'DVT/PE'].includes(indication) &&
    norm(clinicalInfo.treatmentPhase) === 'treatment' &&
    Number(laboratoryVitals.crcl) >= 30 &&
    additionalSafety.edoxabanPgpProductConfirmed === true &&
    additionalSafety.savaysaShortTermPgpConfirmed === true &&
    reconStatus === 'COMPLETE' && unresolvedMedicationCount === 0 &&
    eligibleInteractionModifier('US_SAVAYSA_SHORT_TERM', oralExposureEntries);
  const edoxabanRegionalInhibitor = selectedDrug === 'edoxaban' &&
    additionalSafety.edoxabanPgpProductConfirmed === true && reconStatus === 'COMPLETE' &&
    unresolvedMedicationCount === 0 && (
      (['eu', 'eea', 'europe', 'european union'].includes(norm(region)) &&
        ['NVAF', 'DVT', 'PE', 'VTE', 'DVT_PE', 'DVT/PE'].includes(indication) &&
        Boolean(eligibleInteractionModifier('EU_LIXIANA', oralExposureEntries))) ||
      (['usa', 'us', 'united states'].includes(norm(region)) &&
        ['DVT', 'PE', 'VTE', 'DVT_PE', 'DVT/PE'].includes(indication) &&
        Boolean(eligibleInteractionModifier('US_SAVAYSA', oralExposureEntries)))
    );
  const bleeding = resolveActiveBleeding([clinicalInfo.activeMajorBleeding, laboratoryVitals.activeBleeding]);
  const majorBleedingLesion = resolveMajorBleedingLesion(clinicalInfo, additionalSafety);
  const peFindings = [clinicalInfo.hestiaInstability, clinicalInfo.hestiaThrombolysis];
  const peSafetyConfirmed =
    peFindings.every(no) ||
    (peFindings.every(value => value == null) && no(clinicalInfo.hemodynamicallyUnstablePE));
  const hemodynamicallyUnstablePE = peFindings.some(yes) || yes(clinicalInfo.hemodynamicallyUnstablePE)
    ? true
    : peSafetyConfirmed ? false : undefined;
  const childPugh = laboratoryVitals?.childPugh?.category || laboratoryVitals?.childPughCategory || (typeof laboratoryVitals?.childPugh === 'string' ? laboratoryVitals.childPugh : '');
  const liverDisease = laboratoryVitals.liverDisease ?? 'Unknown';
  const cirrhosis = laboratoryVitals.cirrhosis ?? 'Unknown';
  const sex = recordedSex(patient);
  const maleRecorded = ['male', 'm'].includes(sex);
  const pregnancy = maleRecorded ? 'No' : (clinicalInfo.pregnancy ?? 'Unknown');
  const breastfeeding = maleRecorded ? 'No' : (additionalSafety.breastfeeding ?? 'Unknown');
  const context = {
    medications: medList,
    medicationReconciliationStatus: reconStatus,
    unresolvedMedicationCount,
    laboratoryVitals,
    activeBleedingKnown: bleeding.known,
    activeBleeding: bleeding.active,
    clinicalInfo,
    additionalSafety,
    patient,
    region,
    crcl: laboratoryVitals.crcl ?? null
  };

  const orthopaedicPlan = {
    procedure: clinicalInfo.orthopaedicProcedure,
    hoursAfterSurgery: clinicalInfo.orthopaedicHours,
    haemostasisConfirmed: yes(clinicalInfo.orthopaedicHaemostasis),
    neuraxialSafetyVerified: yes(clinicalInfo.orthopaedicNeuraxialSafety),
    initialDoseConfirmed: yes(clinicalInfo.orthopaedicFirstDose) &&
      [currentAnticoagulant, clinicalInfo.currentAnticoagulant].every(drug => ['', 'none'].includes(norm(drug)))
  };

  try {
    let raw;
    let name;
    if (selectedDrug === 'apixaban') {
      name = 'Apixaban';
      const regionCode = norm(region);
      const regionalApixabanProfile = ['usa', 'us', 'united states'].includes(regionCode)
        ? 'FDA_US_PI'
        : ['eu', 'eea', 'europe', 'european union'].includes(regionCode)
          ? 'EMA_EU_PI'
          : ['india', 'in'].includes(regionCode)
            // Only the supplied Pfizer India PI is currently attributed to an
            // India-specific product-information source in this build.
            // Other supplied profiles remain research references until their
            // product identity and Indian jurisdiction are independently verified.
            ? (apixabanProfile === 'PFIZER_INDIA_PI' ? 'PFIZER_INDIA_PI' : '')
            : '';
      if (!regionalApixabanProfile) {
        raw = {
          status: 'MANUAL_REVIEW_REQUIRED', dose: null, frequency: null, doseGenerated: false,
          warnings: ['No verified Apixaban product-information profile is mapped to this region. USA uses the FDA Eliquis PI; EU uses the EMA Eliquis SmPC. India currently requires the Pfizer India Eliquis PI profile. Dr. Reddy and APIGY supplied documents remain research references until product identity and Indian jurisdiction are independently verified.'],
          disclaimer: 'No verified regional Apixaban profile was selected.'
        };
      } else raw = evaluateApixaban({
        indication, age: patient.age, weightKg: patient.weight, crcl: laboratoryVitals.crcl ?? null,
        serumCreatinineMgDl: laboratoryVitals.serumCreatinine, childPughClass: childPugh,
        liverDisease, cirrhosis, liverStatus: patient.liverStatus,
        treatmentStatus: clinicalInfo.treatmentStatus,
        alt: laboratoryVitals.alt, ast: laboratoryVitals.ast, bilirubin: laboratoryVitals.bilirubin,
        altUpperLimitNormal: laboratoryVitals.altUpperLimitNormal,
        astUpperLimitNormal: laboratoryVitals.astUpperLimitNormal,
        bilirubinUpperLimitNormal: laboratoryVitals.bilirubinUpperLimitNormal,
        treatmentPhase: clinicalInfo.treatmentPhase,
        treatmentDay: clinicalInfo.apixabanTreatmentDay,
        cardioversion: clinicalInfo,
        severeRenalReviewConfirmed: additionalSafety.apixabanSevereRenalConfirmed,
        completedTreatmentMonths: clinicalInfo.completedTreatmentMonths,
        hemodynamicallyUnstablePE,
        orthopaedicPlan,
        medications: medNames,
        medicationReconciliationStatus: reconStatus,
        unresolvedMedicationCount,
        activePathologicalBleeding: bleeding.known ? bleeding.active : null,
        severeHypersensitivity: additionalSafety.severeHypersensitivity ?? 'Unknown',
        hepaticCoagulopathyWithBleedingRisk: additionalSafety.hepaticCoagulopathy ?? 'Unknown',
        mechanicalHeartValve: clinicalInfo.mechanicalValve ?? 'Unknown',
        triplePositiveAPS: additionalSafety.triplePositiveAPS ?? 'Unknown',
        ...(majorBleedingLesion !== undefined ? { majorBleedingLesion } : {}),
        pregnancy, breastfeeding
      }, { labelProfile: regionalApixabanProfile, region, usApixabanAdjustmentConfirmed,
        usApixabanContinuationFiveConfirmed: additionalSafety.usApixabanContinuationFiveConfirmed === true });
    } else if (selectedDrug === 'dabigatran') {
      name = 'Dabigatran';
      raw = evaluateDabigatranRules({
        age: patient.age, weightKg: patient.weight, region, indication, crcl: laboratoryVitals.crcl ?? null,
        initialParenteralDays: clinicalInfo.initialParenteralDays,
        medications: medNames, medicationReconciliationStatus: reconStatus, unresolvedMedicationCount,
        liverDisease, cirrhosis, liverDiseaseExpectedImpactOnSurvival: additionalSafety.liverDiseaseExpectedImpactOnSurvival ?? 'Unknown',
        euPradaxaLabelVerified: ['110 mg', '150 mg'].includes(additionalSafety.euPradaxaCapsuleStrength),
        alt: laboratoryVitals.alt ?? laboratoryVitals.ALT, ast: laboratoryVitals.ast ?? laboratoryVitals.AST,
        altUpperLimitNormal: laboratoryVitals.altUpperLimitNormal ?? laboratoryVitals.altULN ?? laboratoryVitals.ALT_ULN,
        astUpperLimitNormal: laboratoryVitals.astUpperLimitNormal ?? laboratoryVitals.astULN ?? laboratoryVitals.AST_ULN,
        hepaticAssessmentDate: laboratoryVitals.hepaticAssessmentDate ?? laboratoryVitals.liverTestDate,
        severeHypersensitivity: isKnownYesNo(additionalSafety.severeHypersensitivity) ? yes(additionalSafety.severeHypersensitivity) : undefined,
        activeBleeding: bleeding.known ? bleeding.active : undefined,
        mechanicalHeartValve: isKnownYesNo(clinicalInfo.mechanicalValve) ? yes(clinicalInfo.mechanicalValve) : undefined,
        triplePositiveAPS: isKnownYesNo(additionalSafety.triplePositiveAPS) ? yes(additionalSafety.triplePositiveAPS) : undefined,
        pregnant: maleRecorded ? false : (isKnownYesNo(clinicalInfo.pregnancy) ? yes(clinicalInfo.pregnancy) : undefined),
        breastfeeding: maleRecorded ? false : (isKnownYesNo(additionalSafety.breastfeeding) ? yes(additionalSafety.breastfeeding) : undefined)
      });
    } else if (selectedDrug === 'edoxaban') {
      name = 'Edoxaban';
      raw = evaluateEdoxabanRules({
        alt: laboratoryVitals.alt, ast: laboratoryVitals.ast, bilirubin: laboratoryVitals.bilirubin,
        altUpperLimitNormal: laboratoryVitals.altUpperLimitNormal,
        astUpperLimitNormal: laboratoryVitals.astUpperLimitNormal,
        bilirubinUpperLimitNormal: laboratoryVitals.bilirubinUpperLimitNormal,
        age: patient.age, region, indication, crcl: laboratoryVitals.crcl ?? null, weight: patient.weight,
        concomitantMedications: medNames,
        medicationReconciliationStatus: reconStatus,
        childPughClass: childPugh,
        liverDisease,
        cirrhosis,
        activeBleeding: bleeding.known ? bleeding.active : undefined,
        mechanicalHeartValve: isKnownYesNo(clinicalInfo.mechanicalValve) ? yes(clinicalInfo.mechanicalValve) : undefined,
        moderateSevereMitralStenosis: isKnownYesNo(clinicalInfo.rheumaticMitralStenosis) ? yes(clinicalInfo.rheumaticMitralStenosis) : undefined,
        triplePositiveAPS: isKnownYesNo(additionalSafety.triplePositiveAPS) ? yes(additionalSafety.triplePositiveAPS) : undefined,
        pregnant: isKnownYesNo(pregnancy) ? yes(pregnancy) : undefined,
        breastfeeding: isKnownYesNo(breastfeeding) ? yes(breastfeeding) : undefined,
        hepaticCoagulopathy: isKnownYesNo(additionalSafety.hepaticCoagulopathy) ? yes(additionalSafety.hepaticCoagulopathy) : undefined,
        severeHypersensitivity: isKnownYesNo(additionalSafety.severeHypersensitivity) ? yes(additionalSafety.severeHypersensitivity) : undefined
      });
    } else if (selectedDrug === 'rivaroxaban') {
      name = 'Rivaroxaban';
      const acsDualAspirin = ['eu', 'eea', 'europe', 'european union'].includes(norm(region)) && indication === 'ACS' &&
        reconStatus === 'COMPLETE' && clinicalInfo.acsDualAntiplateletVerified === 'Yes'
        ? verifyAcsDualAntiplatelets(medList, item => getMedicationNames([item])) : null;
      raw = evaluateRivaroxabanRules({
        age: patient.age, region, indication, crcl: laboratoryVitals.crcl ?? null,
        weight: patient.weight, concomitantMedications: medNames, orthopaedicPlan,
        medicalProphylaxis: clinicalInfo, vascularPlan: clinicalInfo,
        vascularAspirinDose: acsDualAspirin ?? (reconStatus === 'COMPLETE' ? verifyVascularAspirin(medList, medNames) : null),
        acsClopidogrel: acsDualAspirin !== null,
        childPugh, liverDisease, cirrhosis,
        pregnant: maleRecorded ? false : (isKnownYesNo(clinicalInfo.pregnancy) ? yes(clinicalInfo.pregnancy) : undefined),
        breastfeeding: maleRecorded ? false : (isKnownYesNo(additionalSafety.breastfeeding) ? yes(additionalSafety.breastfeeding) : undefined),
        activeBleeding: bleeding.known ? bleeding.active : undefined,
        hepaticCoagulopathy: isKnownYesNo(additionalSafety.hepaticCoagulopathy) ? yes(additionalSafety.hepaticCoagulopathy) : undefined,
        indiaProduct: additionalSafety.indiaProduct,
        renalContinuationConfirmed: additionalSafety.rivaroxabanRenalContinuationConfirmed,
        regionalSevereContinuationConfirmed: additionalSafety.rivaroxabanRegionalSevereContinuationConfirmed,
        regionalSevereInitialOrStandardExtended: additionalSafety.rivaroxabanRegionalSevereInitialOrStandardExtended === true &&
          laboratoryVitals.renalFunctionStability === 'STABLE' && laboratoryVitals.renalReplacementStatus === 'NONE',
        renalStandardConfirmed: additionalSafety.rivaroxabanRenalStandardConfirmed,
        usVteSevereRenalConfirmed: additionalSafety.usRivaroxabanVteSevereRenalConfirmed,
        usVascularOrOrthoSevereRenalConfirmed: additionalSafety.usRivaroxabanVascularOrOrthoSevereRenalConfirmed === true &&
          laboratoryVitals.renalFunctionStability === 'STABLE' && laboratoryVitals.renalReplacementStatus === 'NONE',
        regionalOrthoSevereRenalConfirmed: additionalSafety.rivaroxabanRegionalOrthoSevereRenalConfirmed === true &&
          laboratoryVitals.renalFunctionStability === 'STABLE' && laboratoryVitals.renalReplacementStatus === 'NONE',
        nvafSevereRenalConfirmed: additionalSafety.rivaroxabanNvafSevereRenalConfirmed === true &&
          laboratoryVitals.renalFunctionStability === 'STABLE' && laboratoryVitals.renalReplacementStatus === 'NONE',
        treatmentDay: clinicalInfo.rivaroxabanTreatmentDay ?? clinicalInfo.treatmentDay,
        completedTreatmentMonths: clinicalInfo.completedTreatmentMonths,
        treatmentPhase: clinicalInfo.treatmentPhase,
        extendedHighRiskSelected: additionalSafety.rivaroxabanExtendedHighRiskSelected,
        extendedModerateRiskBalanced: additionalSafety.rivaroxabanExtendedModerateRiskBalanced === true &&
          laboratoryVitals.renalFunctionStability === 'STABLE' && laboratoryVitals.renalReplacementStatus === 'NONE',
        extendedVteRecurrenceRisk: clinicalInfo.extendedVteRecurrenceRisk,
        hemodynamicallyUnstablePE
      });
    } else {
      return {
        drug: text(drug) || 'Unknown', status: 'MANUAL_REVIEW_REQUIRED', dose: null,
        doseGenerated: false, flags: [{ severity: 'BLOCK', code: 'NOAC_DRUG_NOT_SUPPORTED', message: 'Select Apixaban, Dabigatran, Edoxaban or Rivaroxaban. No rule engine was run.' }],
        disclaimer: 'No drug-specific assessment was performed.'
      };
    }
    // Run the curated DDI screen in the same assessment context. Any review/high
    // alert is carried into the shared safety contract and therefore suppresses
    // a dose candidate until the clinician resolves the interaction.
    const ddi = analyzeNoacInteractions({
      anticoagulant: name,
      medications: medList,
      medicationReconciliationStatus: reconStatus,
      crcl: laboratoryVitals.crcl ?? null,
      indication,
      treatmentPhase: clinicalInfo.treatmentPhase, priorVteTreatmentCompleted: clinicalInfo.priorVteTreatmentCompleted, completedTreatmentMonths: clinicalInfo.completedTreatmentMonths,
      regulatoryRegion: region,
      indiaProduct: additionalSafety.indiaProduct,
      anticoagulantDose: usApixabanInteractionBaseDose(raw.doseRuleId) || '',
      anticoagulantFrequency: usApixabanInteractionBaseDose(raw.doseRuleId) ? 'Twice daily' : ''
    });
    const orthoPgp = selectedDrug === 'dabigatran' && ['eu', 'eea', 'europe', 'european union'].includes(norm(region)) &&
      indication === 'ORTHO_VTEP' && additionalSafety.orthopaedicPradaxaPlanConfirmed === true &&
      clinicalInfo.orthopaedicPradaxaInhibitorVerified === 'Yes' && reconStatus === 'COMPLETE' &&
      unresolvedMedicationCount === 0 && medList?.length === 1 && medNames.length === 1 &&
      medList[0].routeConfirmed === true && norm(medList[0].route) === 'oral' &&
      ['amiodarone', 'quinidine', 'verapamil'].includes(norm(medNames[0])) &&
      ddi.screeningCompleted === true && ddi.alerts.length === 1 && ddi.alerts[0].code === 'DABIGATRAN_PGP_INHIBITOR';
    if (orthoPgp) raw.flags = (raw.flags || []).map(flag => flag.code === 'PGP_INHIBITOR'
      ? { ...flag, severity: 'INFO', message: 'Named inhibitor assessed within the EMA orthopedic protocol.' } : flag);
    const acsDualAlerts = raw.doseRuleId === 'RIVAROXABAN_EU_ACS_ASA_CLOPIDOGREL' &&
      ddi.screeningCompleted === true && ddi.alerts.length === 2 &&
      ddi.alerts.every(alert => alert.code === 'ANTIPLATELET_BLEEDING_RISK') &&
      ddi.alerts.some(alert => isAspirinIngredient(alert.medicine)) &&
      ddi.alerts.some(alert => norm(alert.medicine) === 'clopidogrel');
    raw.ddiAlerts = (Array.isArray(ddi.alerts) ? ddi.alerts : []).map(alert =>
      orthoPgp
        ? { ...alert, severity: 'info', clinicalSeverity: 'INFO', labelDisposition: 'LABEL_EMA_PRADAXA_ORTHO_PGP' }
        : acsDualAlerts
          ? { ...alert, severity: 'info', clinicalSeverity: 'INFO', labelDisposition: 'LABEL_EMA_ACS_DUAL_ANTIPLATELET_RISK_REVIEWED' }
          : isVascularXareltoRule(raw.doseRuleId) && ddi.screeningCompleted === true && ddi.alerts.length === 1 &&
        alert.code === 'ANTIPLATELET_BLEEDING_RISK' && isAspirinIngredient(alert.medicine)
        ? { ...alert, severity: 'info', clinicalSeverity: 'INFO', labelDisposition: 'REQUIRED_ASPIRIN_BLEEDING_RISK_REVIEWED' }
        : usApixabanInteractionBaseDose(raw.doseRuleId) &&
      alert.code === 'APIXABAN_STRONG_DUAL_INHIBITOR' && alert.labelDisposition === 'REVIEW_LABEL_DOSE_REDUCTION'
        ? { ...alert, severity: 'info', labelDisposition: 'LABEL_REDUCTION_REFLECTED_IN_CANDIDATE',
            explanation: 'The verified strong dual inhibitor increases apixaban exposure. The U.S. label specifies a 50% reduction from the confirmed unadjusted regimen.',
            action: 'The clinician-review candidate reflects the label reduction. Confirm the plan, reassessment and bleeding monitoring with the treating prescriber.' }
        : usPradaxaPgpConfirmed && ddi.screeningCompleted === true && ddi.alerts.length === 1 &&
          alert.code === 'DABIGATRAN_PGP_INHIBITOR' && norm(alert.medicine) === norm(medNames[0])
          ? { ...alert, severity: 'info', labelDisposition: 'LABEL_DABIGATRAN_RENAL_PGP_REDUCTION',
              explanation: 'The U.S. label specifies 75 mg twice daily for the verified inhibitor and renal function in NVAF.',
              action: 'Confirm current renal function, inhibitor exposure and bleeding risk with the treating prescriber.' }
        : euPradaxaVerapamilConfirmed && ddi.screeningCompleted === true && ddi.alerts.length === 1 &&
          alert.code === 'DABIGATRAN_PGP_INHIBITOR' && norm(alert.medicine) === 'verapamil'
          ? { ...alert, severity: 'info', labelDisposition: 'LABEL_DABIGATRAN_EU_VERAPAMIL',
              explanation: 'The EMA Pradaxa label specifies 110 mg twice daily with concomitant verapamil in this indication.',
              action: 'Confirm the oral formulation, administration and bleeding monitoring with the prescriber.' }
        : edoxabanNoExtraReduction && ddi.screeningCompleted === true && ddi.alerts.length === 1 &&
          alert.code === 'EDOXABAN_PGP_INHIBITOR' && alert.severity === 'warning' &&
          norm(alert.medicine) === edoxabanNoExtraReduction && !alert.clinicalSeverity
          ? { ...alert, severity: 'info', labelDisposition: 'EDOXABAN_NO_EXTRA_REDUCTION',
              explanation: 'P-gp inhibition can increase edoxaban exposure. This confirmed medicine alone does not require an additional dose reduction for this regional indication.',
              action: 'Review renal function, applicable weight criteria, bleeding, adherence and any medicine changes with the prescriber.' }
        : savaysaTemporaryInhibitor && ddi.screeningCompleted === true && ddi.alerts.length === 1 &&
          ['EDOXABAN_PGP_INHIBITOR', 'EDOXABAN_US_VTE_CLARITHROMYCIN_REVIEW'].includes(alert.code) &&
          norm(alert.medicine) === savaysaTemporaryInhibitor
          ? { ...alert, severity: 'info', clinicalSeverity: 'INFO', labelDisposition: 'LABEL_SAVAYSA_SHORT_TERM_PGP',
              explanation: 'Verified short-term oral P-gp inhibitor in the FDA Savaysa acute VTE study scope.',
              action: 'Review reduction and reassess when the temporary exposure ends.' }
        : edoxabanRegionalInhibitor && ddi.screeningCompleted === true && ddi.alerts.length === 1 &&
          alert.code === 'EDOXABAN_PGP_INHIBITOR' && norm(alert.medicine) === norm(medNames[0])
          ? { ...alert, severity: 'info', labelDisposition: 'LABEL_EDOXABAN_FIXED_REDUCTION',
              explanation: 'The applicable label includes this verified oral P-gp inhibitor as a dose-reduction criterion.',
              action: 'The label specifies a single 30 mg once-daily criterion. Verify renal function, weight, treatment phase and the entire plan with the prescriber.' }
          : alert);
    if (raw.ddiAlerts.some(alert => alert.labelDisposition === 'LABEL_DABIGATRAN_RENAL_PGP_REDUCTION')) {
      raw.flags = (raw.flags || []).map(flag => ['PGP_INHIBITOR', 'US_NVAF_SPECIFIC_PGP_PATHWAY'].includes(flag.code)
        ? { ...flag, severity: 'INFO', message: 'Verified U.S. NVAF P-gp adjustment branch. Review calculated candidate and monitoring.' }
        : flag);
    }
    if (raw.ddiAlerts.some(alert => alert.labelDisposition === 'LABEL_DABIGATRAN_EU_VERAPAMIL')) {
      raw.flags = (raw.flags || []).map(flag => ['PGP_INHIBITOR', 'EU_NVAF_VERAPAMIL_110MG_CONSIDERATION'].includes(flag.code)
        ? { ...flag, severity: 'INFO', message: 'Verified EMA Pradaxa verapamil branch. Review the candidate and monitoring.' }
        : flag);
    }
    if (usApixabanInteractionBaseDose(raw.doseRuleId) &&
        (!ddi.screeningCompleted ||
          raw.ddiAlerts.filter(alert => alert.labelDisposition === 'LABEL_REDUCTION_REFLECTED_IN_CANDIDATE').length !== 1 ||
          raw.ddiAlerts.some(alert => alert.labelDisposition !== 'LABEL_REDUCTION_REFLECTED_IN_CANDIDATE' &&
            !(alert.code === 'ELIQUIS_LABEL_STUDIED_CO_MEDICINE' && alert.severity === 'info')))) {
      raw.dose = null;
      raw.doseGenerated = false;
      raw.flags = [...(raw.flags || []), { severity: 'REVIEW', code: 'CONFIRMED_INHIBITOR_SCREEN_NOT_RESOLVED',
        message: 'Verify exactly one supported inhibitor and resolve every other medication classification.' }];
    }
    raw.ddiScreeningStatus = ['NOT_RUN', 'INCOMPLETE', 'COMPLETED'].includes(ddi.screeningStatus)
      ? ddi.screeningStatus
      : 'INCOMPLETE';
    raw.ddiScreeningCompleted = raw.ddiScreeningStatus === 'COMPLETED' && ddi.screeningCompleted === true;
    raw.flags = Array.isArray(raw.flags) ? raw.flags : [];
    const renalFlag = buildAdvancedRenalFlag({ drug: selectedDrug, region, profile: apixabanProfile, labs: laboratoryVitals });
    if (renalFlag) raw.flags.push(renalFlag);
    if (!raw.ddiScreeningCompleted) {
      raw.flags.push({
        severity: 'REVIEW',
        code: 'DDI_SCREENING_INCOMPLETE',
        message: `DDI screening status is ${raw.ddiScreeningStatus}. Resolve medication-list and ingredient-coverage gaps before relying on this assessment.`
      });
    }
    for (const alert of raw.ddiAlerts) {
      const severity = String(alert.clinicalSeverity || alert.severity || 'review').toUpperCase();

      // Preserve hard-stop semantics. BLOCK must never be downgraded to HIGH.
      let mappedSeverity = [
        'BLOCK', 'CONTRAINDICATED', 'CONTRAINDICATION', 'HARD_STOP'
      ].includes(severity)
        ? 'BLOCK'
        : ['HIGH', 'CRITICAL', 'SEVERE'].includes(severity)
          ? 'HIGH'
          : severity === 'INFO' ? 'INFO' : 'REVIEW';


      // Retain ingredient-level attribution and evidence for clinical review.
      const medicine = text(alert.medicine || alert.drug || alert.name);
      const title = alert.title || 'Drug interaction review';
      const explanation = alert.explanation || 'Review the concomitant medicine.';
      const action = alert.action || 'Verify the selected regional product information.';
      const evidenceRefs = Array.isArray(alert.evidenceRefs)
        ? alert.evidenceRefs
        : alert.evidence ? [alert.evidence] : [];

      raw.flags.push({
        severity: mappedSeverity,
        code: `DDI_${alert.code || 'UNSPECIFIED'}`,
        medicine: medicine || null,
        title,
        explanation,
        action,
        message: `${medicine ? `Medicine: ${medicine}. ` : ''}${title}: ${explanation} Action: ${action}`,
        evidence: alert.evidence || evidenceRefs[0] || null,
        evidenceRefs,
        sourceAttribution: 'shared_ddi_checker'
      });
    }

    return applyUniversalReviewGates(normalizeResult(name, raw, name.toUpperCase()), context);
  } catch (error) {
    return applyUniversalReviewGates(normalizeResult(text(drug) || 'Unknown', {
      status: 'MANUAL_REVIEW_REQUIRED',
      flags: [{ severity: 'BLOCK', code: 'RULE_ENGINE_ERROR', message: `Clinical rule evaluation failed: ${error?.message || 'Unknown error'}. Do not rely on this assessment; obtain manual review and inspect application logs.` }],
      dose: null, frequency: null, doseGenerated: false,
      disclaimer: 'Rule engine error. No assessment should be interpreted as complete.'
    }), context);
  }
}


/** Compare all four configured drug pathways for clinician consideration.
 * This does not rank or select a single preferred anticoagulant. */
export function evaluateNoacDrugOptions(input = {}) {
  const drugs = ['apixaban', 'dabigatran', 'rivaroxaban', 'edoxaban'];
  const assessments = drugs.map((drug) => evaluateNoacClinicalRules({ ...input, drug }));
  const eligibleCandidates = assessments.filter((item) => item.doseGenerated === true && item.dose && item.frequency && item.ddiScreeningStatus === 'COMPLETED');
  const blockedOptions = assessments.filter((item) => item.status === 'BLOCK_AND_CLINICIAN_REVIEW');
  const reviewRequiredOptions = assessments.filter((item) => !eligibleCandidates.includes(item) && !blockedOptions.includes(item));
  return {
    status: eligibleCandidates.length ? 'CANDIDATE_OPTIONS_AVAILABLE' : 'MANUAL_REVIEW_REQUIRED',
    eligibleCandidates,
    reviewRequiredOptions,
    blockedOptions,
    preferredDrugSelected: false,
    requiresClinicianReview: true,
    automatedPrescribing: false,
    disclaimer: 'Options are regional label-aligned candidates for clinician comparison, not a ranked treatment choice or prescription. A clinician must consider indication, comorbidities, renal/hepatic function, bleeding risk, interactions, patient preference and the complete current product information.'
  };
}

export default evaluateNoacClinicalRules;
