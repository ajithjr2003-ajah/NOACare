'use strict';
/**
 * Backend CommonJS bridge & independent validation wrapper around
 * `universalClinicalUnits.mjs` (single source of truth; zero duplicated math).
 */

const units = require('../../frontend/src/components/universalClinicalUnits.mjs');

function validateAndNormalizeClinicalInputs({ patient = {}, laboratoryVitals = {} } = {}) {
  const errors = [];
  const p = patient && typeof patient === 'object' ? patient : {};
  const lab = laboratoryVitals && typeof laboratoryVitals === 'object' ? laboratoryVitals : {};

  let weightResult = null;
  if (Object.hasOwn(p, 'weightUnit') || Object.hasOwn(p, 'weightRaw')) {
    const wRaw = p.weightRaw ?? p.weight;
    const wUnit = p.weightUnit ?? 'kg';
    weightResult = units.normalizeWeight(wRaw, wUnit);
    if (!weightResult.ok) {
      errors.push(weightResult.error || 'Invalid weight value or unsupported weight unit.');
    }
  } else if (p.weight !== undefined && p.weight !== null && String(p.weight).trim() !== '') {
    // Legacy weight without explicit unit retains kg interpretation when valid positive decimal,
    // without silently reinterpreting unlabelled values under another unit.
    weightResult = units.normalizeWeight(p.weight, 'kg');
    if (!weightResult.ok) errors.push(weightResult.error || 'Invalid legacy weight measurement.');
  }

  let heightResult = null;
  if (Object.hasOwn(p, 'heightUnit') || Object.hasOwn(p, 'heightRaw')) {
    const hRaw = p.heightRaw ?? p.height;
    const hUnit = p.heightUnit ?? 'cm';
    heightResult = units.normalizeHeight(hRaw, hUnit, p.heightInches);
    if (!heightResult.ok) {
      errors.push(heightResult.error || 'Invalid height value or unsupported height unit.');
    }
  } else if (p.height !== undefined && p.height !== null && String(p.height).trim() !== '') {
    heightResult = units.normalizeHeight(p.height, 'cm');
    if (!heightResult.ok) errors.push(heightResult.error || 'Invalid legacy height measurement.');
  }

  let patientCreatinineResult = null;
  if (Object.hasOwn(p, 'creatinineUnit') || Object.hasOwn(p, 'creatinineRaw')) {
    const cRaw = p.creatinineRaw ?? p.creatinine;
    const cUnit = p.creatinineUnit ?? 'mg/dL';
    patientCreatinineResult = units.normalizeSerumCreatinine(cRaw, cUnit);
    if (!patientCreatinineResult.ok) {
      errors.push(patientCreatinineResult.error || 'Invalid serum creatinine value or unsupported unit.');
    }
  } else if (p.creatinine !== undefined && p.creatinine !== null && String(p.creatinine).trim() !== '') {
    patientCreatinineResult = units.normalizeSerumCreatinine(p.creatinine, 'mg/dL');
    if (!patientCreatinineResult.ok) errors.push(patientCreatinineResult.error || 'Invalid serum creatinine measurement.');
  }

  let labCreatinineResult = null;
  if (Object.hasOwn(lab, 'serumCreatinineUnit') || Object.hasOwn(lab, 'serumCreatinineRaw')) {
    const lRaw = lab.serumCreatinineRaw ?? lab.serumCreatinine;
    const lUnit = lab.serumCreatinineUnit ?? 'mg/dL';
    labCreatinineResult = units.normalizeSerumCreatinine(lRaw, lUnit);
    if (!labCreatinineResult.ok) {
      errors.push(labCreatinineResult.error || 'Invalid laboratory serum creatinine value or unsupported unit.');
    }
  } else if (lab.serumCreatinine !== undefined && lab.serumCreatinine !== null && String(lab.serumCreatinine).trim() !== '') {
    labCreatinineResult = units.normalizeSerumCreatinine(lab.serumCreatinine, 'mg/dL');
    if (!labCreatinineResult.ok) errors.push(labCreatinineResult.error || 'Invalid laboratory serum creatinine measurement.');
  }

  return {
    valid: errors.length === 0,
    errors,
    weightResult,
    heightResult,
    patientCreatinineResult,
    labCreatinineResult,
  };
}

module.exports = {
  ...units,
  validateAndNormalizeClinicalInputs,
};
