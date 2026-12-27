'use strict';
/**
 * NOACare 1.08 — Backend Parity Mirror for Unified Clinical Input Validation.
 * Keeps application input bounds and cross-field validation identical to
 * `frontend/src/components/clinicalInputValidation108.mjs`.
 */

const CLINICAL_VALIDATION_VERSION = '1.08.0';

const APP_INPUT_BOUNDS = Object.freeze({
  age: Object.freeze({ min: 18, max: 120, integer: true, unit: 'years' }),
  weightKg: Object.freeze({ min: 10, max: 500, unit: 'kg' }),
  heightCm: Object.freeze({ min: 50, max: 300, unit: 'cm' }),
  sbp: Object.freeze({ min: 50, max: 300, unit: 'mmHg' }),
  dbp: Object.freeze({ min: 20, max: 200, unit: 'mmHg' }),
  heartRate: Object.freeze({ min: 20, max: 300, unit: 'bpm' }),
  serumCreatinineMgDl: Object.freeze({ min: 0.1, max: 30, unit: 'mg/dL' }),
  crclMlMin: Object.freeze({ min: 1, max: 300, unit: 'mL/min' }),
  inr: Object.freeze({ min: 0.5, max: 20, unit: 'ratio' }),
  hemoglobin: Object.freeze({ min: 1, max: 30, unit: 'g/dL' }),
  platelets: Object.freeze({ min: 0, max: 5000000, unit: '/µL' }),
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
    issues.push({ code: 'MALFORMED_NUMBER', fieldPath, label, severity: 'ERROR' });
    return NaN;
  }
  if (spec.integer && !Number.isInteger(n)) {
    issues.push({ code: 'INTEGER_REQUIRED', fieldPath, label, severity: 'ERROR' });
    return NaN;
  }
  if (n < spec.min || n > spec.max) {
    issues.push({ code: 'OUT_OF_APP_BOUNDS', fieldPath, label, severity: 'ERROR' });
    return NaN;
  }
  return n;
}

function validateClinicalInputSnapshot(snapshot = {}) {
  const patient = snapshot?.patient || {};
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
  const scrMgDl = checkBound(issues, 'laboratoryVitals.serumCreatinine', 'Serum creatinine', labs.serumCreatinine ?? patient.creatinine, APP_INPUT_BOUNDS.serumCreatinineMgDl);
  const crcl = checkBound(issues, 'laboratoryVitals.crcl', 'Creatinine clearance (CrCl)', labs.crcl ?? patient.crcl, APP_INPUT_BOUNDS.crclMlMin);
  const inr = checkBound(issues, 'inr', 'INR', snapshot.inr ?? medDetails.inr ?? labs.inr, APP_INPUT_BOUNDS.inr);
  const hemoglobin = checkBound(issues, 'laboratoryVitals.hemoglobin', 'Haemoglobin', labs.hemoglobin, APP_INPUT_BOUNDS.hemoglobin);
  const platelets = checkBound(issues, 'laboratoryVitals.platelets', 'Platelet count', labs.platelets, APP_INPUT_BOUNDS.platelets);

  if (Number.isFinite(sbp) && Number.isFinite(dbp) && dbp >= sbp) {
    issues.push({ code: 'CONTRADICTORY_BP', fieldPath: 'laboratoryVitals.systolic', label: 'Blood pressure', severity: 'ERROR' });
  }

  return {
    version: CLINICAL_VALIDATION_VERSION,
    valid: issues.length === 0,
    errorCount: issues.filter((i) => i.severity === 'ERROR').length,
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

module.exports = {
  CLINICAL_VALIDATION_VERSION,
  APP_INPUT_BOUNDS,
  parseStrictFiniteNumber,
  validateClinicalInputSnapshot,
};
