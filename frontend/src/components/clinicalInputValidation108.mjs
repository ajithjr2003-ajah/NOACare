/**
 * NOACare 1.08 — Unified Clinical Input Validation, Risk Hardening &
 * Conditional Workflow Helpers (Successor Module).
 *
 * Preserves frozen `master30` files (including `clinicalRiskScores.js`)
 * byte-exact by applying validated application-level bounds and
 * cross-field consistency checks through this versioned successor module.
 *
 * NOTE: APP_INPUT_BOUNDS are application data-entry plausibility checks,
 * NOT clinical dosing thresholds or disease definitions.
 */

import {
  calculateCha2ds2vasc,
  calculateCha2ds2va,
  calculateHasBled,
  calculateVteBleed,
} from './clinicalRiskScores.js';

export const CLINICAL_VALIDATION_VERSION = '1.08.0';

export const APP_INPUT_BOUNDS = Object.freeze({
  age: Object.freeze({ min: 18, max: 120, integer: true, unit: 'years', stepNumber: 1, stepName: 'Patient Details' }),
  weightKg: Object.freeze({ min: 10, max: 500, exclusiveMin: false, unit: 'kg', stepNumber: 1, stepName: 'Patient Details' }),
  heightCm: Object.freeze({ min: 50, max: 300, unit: 'cm', stepNumber: 1, stepName: 'Patient Details' }),
  sbp: Object.freeze({ min: 50, max: 300, unit: 'mmHg', stepNumber: 1, stepName: 'Patient Details' }),
  dbp: Object.freeze({ min: 20, max: 200, unit: 'mmHg', stepNumber: 1, stepName: 'Patient Details' }),
  heartRate: Object.freeze({ min: 20, max: 300, unit: 'bpm', stepNumber: 3, stepName: 'Laboratory Results' }),
  serumCreatinineMgDl: Object.freeze({ min: 0.1, max: 30, unit: 'mg/dL', stepNumber: 3, stepName: 'Laboratory Results' }),
  crclMlMin: Object.freeze({ min: 1, max: 300, unit: 'mL/min', stepNumber: 3, stepName: 'Laboratory Results' }),
  inr: Object.freeze({ min: 0.5, max: 20, unit: 'ratio', stepNumber: 4, stepName: 'Medication Details' }),
  hemoglobin: Object.freeze({ min: 1, max: 30, unit: 'g/dL', stepNumber: 3, stepName: 'Laboratory Results' }),
  platelets: Object.freeze({ min: 0, max: 5000000, unit: '/µL', stepNumber: 3, stepName: 'Laboratory Results' }),
});

function parseStrictFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean' || typeof value === 'symbol' || Array.isArray(value)) return NaN;
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return NaN;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

function checkBound(issues, fieldPath, label, rawValue, spec) {
  const n = parseStrictFiniteNumber(rawValue);
  if (n === null) return null;
  if (!Number.isFinite(n)) {
    issues.push({
      code: 'MALFORMED_NUMBER',
      fieldPath,
      label,
      stepNumber: spec.stepNumber,
      stepName: spec.stepName,
      severity: 'ERROR',
      message: `${label} must be a valid number (${spec.unit}).`,
    });
    return NaN;
  }
  if (spec.integer && !Number.isInteger(n)) {
    issues.push({
      code: 'INTEGER_REQUIRED',
      fieldPath,
      label,
      stepNumber: spec.stepNumber,
      stepName: spec.stepName,
      severity: 'ERROR',
      message: `${label} must be a whole number (${spec.unit}).`,
    });
    return NaN;
  }
  if (n < spec.min || n > spec.max) {
    issues.push({
      code: 'OUT_OF_APP_BOUNDS',
      fieldPath,
      label,
      stepNumber: spec.stepNumber,
      stepName: spec.stepName,
      severity: 'ERROR',
      message: `${label} (${n} ${spec.unit}) is outside accepted application range ${spec.min}–${spec.max} ${spec.unit}.`,
    });
    return NaN;
  }
  return n;
}

/**
 * Validates clinical numeric and cross-field inputs consistently across UI,
 * calculators, and backend parity checks. Never fabricates missing data.
 */
export function validateClinicalInputSnapshot(snapshot = {}) {
  const patient = snapshot?.patient || {};
  const clinicalInfo = snapshot?.clinicalInfo || {};
  const labs = snapshot?.laboratoryVitals || {};
  const medDetails = snapshot?.medicationDetails || {};
  const issues = [];

  const age = checkBound(issues, 'patient.age', 'Age', patient.age, APP_INPUT_BOUNDS.age);
  const weightKg = checkBound(issues, 'patient.weight', 'Weight', patient.weight, APP_INPUT_BOUNDS.weightKg);
  const heightCm = checkBound(issues, 'patient.height', 'Height', patient.height, APP_INPUT_BOUNDS.heightCm);
  const sbp = checkBound(
    issues,
    labs.systolic !== undefined && labs.systolic !== '' ? 'laboratoryVitals.systolic' : 'patient.sbp',
    'Systolic BP',
    labs.systolic !== undefined && labs.systolic !== '' ? labs.systolic : patient.sbp,
    APP_INPUT_BOUNDS.sbp
  );
  const dbp = checkBound(
    issues,
    labs.diastolic !== undefined && labs.diastolic !== '' ? 'laboratoryVitals.diastolic' : 'patient.dbp',
    'Diastolic BP',
    labs.diastolic !== undefined && labs.diastolic !== '' ? labs.diastolic : patient.dbp,
    APP_INPUT_BOUNDS.dbp
  );
  const heartRate = checkBound(issues, 'laboratoryVitals.heartRate', 'Heart rate', labs.heartRate ?? patient.heartRate, APP_INPUT_BOUNDS.heartRate);
  const scrMgDl = checkBound(
    issues,
    'laboratoryVitals.serumCreatinine',
    'Serum creatinine',
    labs.serumCreatinine ?? patient.creatinine,
    APP_INPUT_BOUNDS.serumCreatinineMgDl
  );
  const crcl = checkBound(issues, 'laboratoryVitals.crcl', 'Creatinine clearance (CrCl)', labs.crcl ?? patient.crcl, APP_INPUT_BOUNDS.crclMlMin);
  const inr = checkBound(issues, 'inr', 'INR', snapshot.inr ?? medDetails.inr ?? labs.inr, APP_INPUT_BOUNDS.inr);
  const hemoglobin = checkBound(issues, 'laboratoryVitals.hemoglobin', 'Haemoglobin', labs.hemoglobin, APP_INPUT_BOUNDS.hemoglobin);
  const platelets = checkBound(issues, 'laboratoryVitals.platelets', 'Platelet count', labs.platelets, APP_INPUT_BOUNDS.platelets);

  if (Number.isFinite(sbp) && Number.isFinite(dbp) && dbp >= sbp) {
    issues.push({
      code: 'CONTRADICTORY_BP',
      fieldPath: 'laboratoryVitals.systolic',
      label: 'Blood pressure',
      stepNumber: 1,
      stepName: 'Patient Details',
      severity: 'ERROR',
      message: `Systolic BP (${sbp} mmHg) must be strictly greater than diastolic BP (${dbp} mmHg).`,
    });
  }

  const rawAge = parseStrictFiniteNumber(patient.age);
  if (Number.isFinite(rawAge) && rawAge < 18 && rawAge >= 0) {
    issues.push({
      code: 'PEDIATRIC_OUT_OF_ADULT_SCOPE',
      fieldPath: 'patient.age',
      label: 'Age',
      stepNumber: 1,
      stepName: 'Patient Details',
      severity: 'HOLD',
      message: 'Adult NOACare clinical decision support requires age 18 years or older; pediatric patients require specialist management.',
    });
  }

  const isSwitching = String(snapshot.isSwitching ?? medDetails.isSwitching ?? '').trim().toLowerCase() === 'yes' ||
    clinicalInfo.treatmentStatus === 'Switching anticoagulant';
  const currentAc = String(snapshot.currentAnticoagulant ?? medDetails.currentAnticoagulant ?? clinicalInfo.currentAnticoagulant ?? '').trim();
  const recordedAc = String(clinicalInfo.currentAnticoagulant ?? '').trim();
  if (isSwitching && currentAc && recordedAc && currentAc.toLowerCase() !== recordedAc.toLowerCase()) {
    issues.push({
      code: 'CONTRADICTORY_SWITCH_SOURCE',
      fieldPath: 'currentAnticoagulant',
      label: 'Current anticoagulant',
      stepNumber: 4,
      stepName: 'Medication Details',
      severity: 'ERROR',
      message: `Current anticoagulant "${currentAc}" conflicts with Clinical Information history "${recordedAc}". Reconcile before evaluating transition timing.`,
    });
  }

  return {
    version: CLINICAL_VALIDATION_VERSION,
    valid: issues.length === 0,
    errorCount: issues.filter((i) => i.severity === 'ERROR').length,
    holdCount: issues.filter((i) => i.severity === 'HOLD').length,
    issues,
    normalized: {
      age: Number.isFinite(age) ? age : null,
      weightKg: Number.isFinite(weightKg) ? weightKg : null,
      heightCm: Number.isFinite(heightCm) ? heightCm : null,
      sbp: Number.isFinite(sbp) ? sbp : null,
      dbp: Number.isFinite(dbp) ? dbp : null,
      heartRate: Number.isFinite(heartRate) ? heartRate : null,
      serumCreatinineMgDl: Number.isFinite(scrMgDl) ? scrMgDl : null,
      crclMlMin: Number.isFinite(crcl) ? crcl : null,
      inr: Number.isFinite(inr) ? inr : null,
      hemoglobin: Number.isFinite(hemoglobin) ? hemoglobin : null,
      platelets: Number.isFinite(platelets) ? platelets : null,
    },
  };
}

const INCOMPLETE_SCORE = Object.freeze({
  score: null,
  status: 'Incomplete',
  complete: false,
  components: null,
});

function validateRiskSbp(patientSBP) {
  if (patientSBP === undefined || patientSBP === null || patientSBP === '') return { ok: true, value: undefined };
  const n = parseStrictFiniteNumber(patientSBP);
  if (!Number.isFinite(n) || n < APP_INPUT_BOUNDS.sbp.min || n > APP_INPUT_BOUNDS.sbp.max) {
    return { ok: false, value: NaN };
  }
  return { ok: true, value: n };
}

/**
 * Hardened HAS-BLED wrapper enforcing consistent [50, 300] mmHg SBP validation.
 */
export function calculateHasBledValidated(form, age, patientSBP) {
  const sbpCheck = validateRiskSbp(patientSBP);
  if (!sbpCheck.ok) return { ...INCOMPLETE_SCORE, reason: `Systolic BP must be between ${APP_INPUT_BOUNDS.sbp.min} and ${APP_INPUT_BOUNDS.sbp.max} mmHg.` };
  return calculateHasBled(form, age, sbpCheck.value);
}

/**
 * Hardened VTE-BLEED wrapper resolving the SBP validation inconsistency with HAS-BLED:
 * rejects implausible/malformed SBP values outside [50, 300] mmHg instead of
 * accepting any `patientSBP > 0`.
 */
export function calculateVteBleedValidated(form, age, sex, patientSBP) {
  const sbpCheck = validateRiskSbp(patientSBP);
  if (!sbpCheck.ok) return { ...INCOMPLETE_SCORE, reason: `Systolic BP must be between ${APP_INPUT_BOUNDS.sbp.min} and ${APP_INPUT_BOUNDS.sbp.max} mmHg.` };
  return calculateVteBleed(form, age, sex, sbpCheck.value);
}

export function calculateCha2ds2vascValidated(form, age, sex) {
  return calculateCha2ds2vasc(form, age, sex);
}

export function calculateCha2ds2vaValidated(form, age) {
  return calculateCha2ds2va(form, age);
}

/**
 * Determines which conditional questionnaire sections are clinically relevant
 * so the five-step workflow displays only needed fields without hiding safety checks.
 */
export function buildConditionalQuestionVisibility(context = {}) {
  const indication = String(context.indication || '').trim().toUpperCase();
  const isAf = ['NVAF', 'AF', 'ATRIAL_FIBRILLATION', 'NON_VALVULAR_AF'].includes(indication);
  const isVte = ['DVT', 'PE', 'EXTENDED_VTE', 'VTE_EXTENDED', 'VTE'].includes(indication);
  const isSwitching = context.isSwitching === true || String(context.isSwitching || '').trim().toLowerCase() === 'yes';
  const sourceAc = String(context.currentAnticoagulant || '').trim().toLowerCase();
  const onVka = sourceAc === 'warfarin' || sourceAc === 'acenocoumarol' || sourceAc === 'acitrom';
  const sex = String(context.sex || '').trim().toLowerCase();
  const crcl = parseStrictFiniteNumber(context.crcl);

  return {
    showAfStrokeRisk: isAf,
    showVteBleedRisk: isVte,
    showHasBledRisk: isAf || isVte,
    showVtePhaseAndDay: isVte,
    showInitialParenteralDays: isVte,
    showExtendedVteRecurrenceRisk: indication === 'EXTENDED_VTE' || indication === 'VTE_EXTENDED',
    showSwitchingSection: isSwitching,
    showInrField: isSwitching && onVka,
    showLabileInrField: onVka,
    showLastDoseTiming: isSwitching,
    showPregnancyCheck: sex === 'female',
    showRenalCautionReview: Number.isFinite(crcl) && crcl >= 15 && crcl < 30,
    showActiveBleedingCheck: true, // Always mandatory across all contexts
    showMedicationReconciliation: true, // Always mandatory across all contexts
  };
}

const STEP_MAP = Object.freeze({
  'patient.age': { stepNumber: 1, stepName: 'Patient Details' },
  'patient.weight': { stepNumber: 1, stepName: 'Patient Details' },
  'patient.height': { stepNumber: 1, stepName: 'Patient Details' },
  'clinicalInfo.treatmentPhase': { stepNumber: 2, stepName: 'Clinical Information' },
  'clinicalInfo.initialParenteralDays': { stepNumber: 2, stepName: 'Clinical Information' },
  'clinicalInfo.dabigatranBleedSelection': { stepNumber: 2, stepName: 'Clinical Information' },
  'clinicalInfo.extendedVteRecurrenceRisk': { stepNumber: 2, stepName: 'Clinical Information' },
  'laboratoryVitals.activeBleeding': { stepNumber: 3, stepName: 'Laboratory Results' },
  'laboratoryVitals.renalFunctionStability': { stepNumber: 3, stepName: 'Laboratory Results' },
  'laboratoryVitals.serumCreatinine': { stepNumber: 3, stepName: 'Laboratory Results' },
  'laboratoryVitals.childPughCategory': { stepNumber: 3, stepName: 'Laboratory Results' },
  'renalCautionConfirmed': { stepNumber: 3, stepName: 'Laboratory Results' },
  'medicationReconciliationStatus': { stepNumber: 4, stepName: 'Medication Details' },
  'inr': { stepNumber: 4, stepName: 'Medication Details' },
  'lastDoseDate': { stepNumber: 4, stepName: 'Medication Details' },
});

/**
 * Unifies validation issues and adaptive follow-up checks into a single
 * deduplicated, prioritized single-click clinical correction queue.
 */
export function buildActionableCorrectionQueue(validationResult = null, evaluation = null) {
  const seen = new Set();
  const items = [];
  const push = (item) => {
    const key = `${item.fieldPath}|${item.code || item.label}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  for (const issue of Array.isArray(validationResult?.issues) ? validationResult.issues : []) {
    push({
      id: `val-${issue.code}-${issue.fieldPath}`,
      code: issue.code,
      fieldPath: issue.fieldPath,
      label: issue.label,
      stepNumber: issue.stepNumber,
      stepName: issue.stepName,
      severity: issue.severity || 'ERROR',
      reason: issue.message,
      source: 'INPUT_VALIDATION',
    });
  }

  for (const q of Array.isArray(evaluation?.adaptiveQuestionnaire?.questions) ? evaluation.adaptiveQuestionnaire.questions : []) {
    const loc = STEP_MAP[q.fieldPath] || { stepNumber: 3, stepName: 'Laboratory Results' };
    push({
      id: q.id,
      code: q.id,
      fieldPath: q.fieldPath,
      label: q.label,
      stepNumber: loc.stepNumber,
      stepName: loc.stepName,
      severity: q.priority === 'CRITICAL_SAFETY' ? 'HOLD' : 'REQUIRED',
      reason: q.clinicalRationale || q.prompt,
      source: 'ADAPTIVE_FOLLOW_UP',
      affectsDrugs: Array.isArray(q.affectsDrugs) ? q.affectsDrugs : [],
    });
  }

  const order = { ERROR: 0, HOLD: 1, REQUIRED: 2 };
  return items.sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3));
}
