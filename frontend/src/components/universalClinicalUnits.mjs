/**
 * NOACare — Universal Centralized Clinical Unit Conversion & Calculator Engine
 *
 * Single authoritative source of truth for weight, height, serum creatinine,
 * BMI, and Cockcroft-Gault CrCl across frontend UI, clinical engines, and
 * backend validation. Preserves full unrounded intermediate precision for
 * clinical thresholds and traces original + normalized values & units.
 */

const POSITIVE_DECIMAL_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/;
const NON_NEGATIVE_DECIMAL_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

export const DEFAULT_CLINICAL_UNIT_PREFERENCES = Object.freeze({
  weightUnit: 'kg',
  heightUnit: 'cm',
  creatinineUnit: 'mg/dL',
});

export const SUPPORTED_WEIGHT_UNITS = Object.freeze([
  { value: 'kg', label: 'kg (kilograms)' },
  { value: 'lb', label: 'lb (pounds)' },
  { value: 'g', label: 'g (grams)' },
  { value: 'stone', label: 'stone' },
]);

export const SUPPORTED_HEIGHT_UNITS = Object.freeze([
  { value: 'cm', label: 'cm (centimetres)' },
  { value: 'm', label: 'm (metres)' },
  { value: 'in', label: 'inches' },
  { value: 'ft', label: 'feet' },
  { value: 'ft_in', label: 'feet + inches' },
]);

export const SUPPORTED_CREATININE_UNITS = Object.freeze([
  { value: 'mg/dL', label: 'mg/dL' },
  { value: 'µmol/L', label: 'µmol/L' },
  { value: 'mg/L', label: 'mg/L' },
  { value: 'mmol/L', label: 'mmol/L' },
]);

const WEIGHT_ALIAS_MAP = Object.freeze({
  kg: 'kg',
  kgs: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  kilogramme: 'kg',
  kilogrammes: 'kg',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
  g: 'g',
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  gramme: 'g',
  grammes: 'g',
  st: 'stone',
  stone: 'stone',
  stones: 'stone',
});

const HEIGHT_ALIAS_MAP = Object.freeze({
  cm: 'cm',
  centimeter: 'cm',
  centimeters: 'cm',
  centimetre: 'cm',
  centimetres: 'cm',
  m: 'm',
  meter: 'm',
  meters: 'm',
  metre: 'm',
  metres: 'm',
  in: 'in',
  inch: 'in',
  inches: 'in',
  ft: 'ft',
  foot: 'ft',
  feet: 'ft',
  ft_in: 'ft_in',
  'ft+in': 'ft_in',
  'ft/in': 'ft_in',
  feet_inches: 'ft_in',
  feet_plus_inches: 'ft_in',
  'feet + inches': 'ft_in',
  'feet plus inches': 'ft_in',
});

const CREATININE_ALIAS_MAP = Object.freeze({
  'mg/dl': 'mg/dL',
  'mg%': 'mg/dL',
  'µmol/l': 'µmol/L',
  'μmol/l': 'µmol/L',
  'umol/l': 'µmol/L',
  'micromol/l': 'µmol/L',
  'micromole/l': 'µmol/L',
  'micromoles/l': 'µmol/L',
  'mg/l': 'mg/L',
  'mmol/l': 'mmol/L',
  'millimol/l': 'mmol/L',
  'millimole/l': 'mmol/L',
  'millimoles/l': 'mmol/L',
});

// Authoritative conversion constants
export const LB_TO_KG = 0.45359237;
export const STONE_TO_KG = 6.35029318;
export const G_TO_KG = 0.001;
export const INCH_TO_CM = 2.54;
export const FOOT_TO_CM = 30.48;
export const UMOL_PER_MG_DL = 88.4;

function parseDecimal(raw, { allowZero = false } = {}) {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    if (allowZero ? raw < 0 : raw <= 0) return null;
    return { numeric: raw, text: String(raw) };
  }
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text || !(allowZero ? NON_NEGATIVE_DECIMAL_RE : POSITIVE_DECIMAL_RE).test(text)) return null;
  const numeric = Number(text);
  if (!Number.isFinite(numeric) || (allowZero ? numeric < 0 : numeric <= 0)) return null;
  return { numeric, text };
}

function parseScaledRationalRatio(text, mulNum, mulDen) {
  const normalizedText = String(text).trim();
  const [whole, fraction = ''] = normalizedText.split('.');
  const digits = `${whole}${fraction}`.replace(/^0+/, '') || '0';
  const denomScale = BigInt(10) ** BigInt(fraction.length);
  const bigNum = BigInt(digits) * BigInt(mulNum);
  const bigDen = denomScale * BigInt(mulDen);
  // Perform BigInt exact decimal division up to 15 fractional digits, then convert to Number when representable cleanly
  const intPart = bigNum / bigDen;
  const rem = bigNum % bigDen;
  if (rem === 0n) return { value: Number(intPart), text: String(intPart) };
  const precision = 12n;
  const scaledFrac = (rem * (10n ** precision)) / bigDen;
  const fracStr = scaledFrac.toString().padStart(Number(precision), '0').replace(/0+$/, '');
  const exactStr = fracStr ? `${intPart}.${fracStr}` : `${intPart}`;
  const exactNum = Number(exactStr);
  const floatApprox = Number(bigNum) / Number(bigDen);
  return {
    value: Number.isFinite(exactNum) ? exactNum : floatApprox,
    text: exactStr,
  };
}

export function resolveUnitAlias(quantity, rawUnit) {
  if (typeof rawUnit !== 'string') return null;
  const key = rawUnit.trim().toLowerCase();
  if (!key) return null;
  if (quantity === 'weight') return Object.hasOwn(WEIGHT_ALIAS_MAP, key) ? WEIGHT_ALIAS_MAP[key] : null;
  if (quantity === 'height') return Object.hasOwn(HEIGHT_ALIAS_MAP, key) ? HEIGHT_ALIAS_MAP[key] : null;
  if (quantity === 'creatinine') return Object.hasOwn(CREATININE_ALIAS_MAP, key) ? CREATININE_ALIAS_MAP[key] : null;
  return null;
}

export function normalizeWeight(rawValue, rawUnit = 'kg') {
  const canonicalUnit = resolveUnitAlias('weight', rawUnit);
  if (!canonicalUnit) {
    return { ok: false, valueKg: null, normalizedValue: null, normalizedUnit: 'kg', originalValue: rawValue ?? null, originalUnit: rawUnit ?? null, canonicalUnit: null, error: 'Unsupported weight unit.' };
  }
  const parsed = parseDecimal(rawValue);
  if (!parsed) {
    return { ok: false, valueKg: null, normalizedValue: null, normalizedUnit: 'kg', originalValue: rawValue ?? null, originalUnit: rawUnit, canonicalUnit, error: 'Weight must be a positive finite number.' };
  }
  let valueKg;
  if (canonicalUnit === 'kg') valueKg = parsed.numeric;
  else if (canonicalUnit === 'lb') valueKg = parsed.numeric * LB_TO_KG;
  else if (canonicalUnit === 'stone') valueKg = parsed.numeric * STONE_TO_KG;
  else valueKg = parseScaledRationalRatio(parsed.text, 1, 1000).value;

  if (!Number.isFinite(valueKg) || valueKg <= 0) {
    return { ok: false, valueKg: null, normalizedValue: null, normalizedUnit: 'kg', originalValue: parsed.text, originalUnit: rawUnit, canonicalUnit, error: 'Invalid weight measurement.' };
  }
  return {
    ok: true,
    valueKg,
    normalizedValue: valueKg,
    normalizedUnit: 'kg',
    originalValue: parsed.text,
    originalUnit: canonicalUnit,
    canonicalUnit,
    kg: valueKg,
    unit: canonicalUnit,
    raw: rawValue,
    error: null,
  };
}

export function normalizeHeight(rawValue, rawUnit = 'cm', extraInches = null) {
  const canonicalUnit = resolveUnitAlias('height', rawUnit);
  if (!canonicalUnit) {
    return { ok: false, valueCm: null, valueMeters: null, normalizedValue: null, normalizedUnit: 'cm', originalValue: rawValue ?? null, originalUnit: rawUnit ?? null, canonicalUnit: null, error: 'Unsupported height unit.' };
  }
  if (canonicalUnit === 'ft_in') {
    const feet = parseDecimal(rawValue, { allowZero: true });
    const extraBlank = extraInches === null || extraInches === undefined || String(extraInches).trim() === '';
    const inches = extraBlank ? { numeric: 0, text: '0' } : parseDecimal(extraInches, { allowZero: true });
    if (!feet || !inches || inches.numeric >= 12) {
      return { ok: false, valueCm: null, valueMeters: null, normalizedValue: null, normalizedUnit: 'cm', originalValue: rawValue ?? null, originalExtraValue: extraInches ?? null, originalUnit: canonicalUnit, canonicalUnit, error: 'Enter valid feet and inches (0 to <12 inches).' };
    }
    const totalInches = feet.numeric * 12 + inches.numeric;
    if (!(totalInches > 0)) {
      return { ok: false, valueCm: null, valueMeters: null, normalizedValue: null, normalizedUnit: 'cm', originalValue: rawValue ?? null, originalExtraValue: extraInches ?? null, originalUnit: canonicalUnit, canonicalUnit, error: 'Total height must be greater than zero.' };
    }
    const valueCm = feet.numeric * FOOT_TO_CM + inches.numeric * INCH_TO_CM;
    return {
      ok: true,
      valueCm,
      valueMeters: valueCm / 100,
      normalizedValue: valueCm,
      normalizedUnit: 'cm',
      originalValue: feet.text,
      originalExtraValue: inches.text,
      originalUnit: 'ft_in',
      canonicalUnit: 'ft_in',
      cm: valueCm,
      unit: 'ft_in',
      feet: feet.numeric,
      inches: inches.numeric,
      error: null,
    };
  }

  const parsed = parseDecimal(rawValue);
  if (!parsed) {
    return { ok: false, valueCm: null, valueMeters: null, normalizedValue: null, normalizedUnit: 'cm', originalValue: rawValue ?? null, originalUnit: canonicalUnit, canonicalUnit, error: 'Height must be a positive finite number.' };
  }
  let valueCm;
  if (canonicalUnit === 'cm') valueCm = parsed.numeric;
  else if (canonicalUnit === 'm') valueCm = parsed.numeric * 100;
  else if (canonicalUnit === 'in') valueCm = parsed.numeric * INCH_TO_CM;
  else valueCm = parsed.numeric * FOOT_TO_CM;

  return {
    ok: true,
    valueCm,
    valueMeters: valueCm / 100,
    normalizedValue: valueCm,
    normalizedUnit: 'cm',
    originalValue: parsed.text,
    originalExtraValue: null,
    originalUnit: canonicalUnit,
    canonicalUnit,
    cm: valueCm,
    unit: canonicalUnit,
    raw: rawValue,
    error: null,
  };
}

export function normalizeSerumCreatinine(rawValue, rawUnit = 'mg/dL') {
  const canonicalUnit = resolveUnitAlias('creatinine', rawUnit);
  if (!canonicalUnit) {
    return { ok: false, valueMgDl: null, valueText: '', normalizedValue: null, normalizedUnit: 'mg/dL', originalValue: rawValue ?? null, originalUnit: rawUnit ?? null, canonicalUnit: null, error: 'Unsupported serum creatinine unit.' };
  }
  const parsed = parseDecimal(rawValue);
  if (!parsed) {
    return { ok: false, valueMgDl: null, valueText: '', normalizedValue: null, normalizedUnit: 'mg/dL', originalValue: rawValue ?? null, originalUnit: canonicalUnit, canonicalUnit, error: 'Serum creatinine must be a positive finite number.' };
  }

  let valueMgDl;
  let valueText;
  if (canonicalUnit === 'mg/dL') {
    valueMgDl = parsed.numeric;
    valueText = parsed.text;
  } else if (canonicalUnit === 'µmol/L') {
    const ratio = parseScaledRationalRatio(parsed.text, 10, 884);
    valueMgDl = ratio.value;
    valueText = String(valueMgDl);
  } else if (canonicalUnit === 'mg/L') {
    const ratio = parseScaledRationalRatio(parsed.text, 1, 10);
    valueMgDl = ratio.value;
    valueText = String(valueMgDl);
  } else {
    // mmol/L -> mg/dL = (mmol/L * 1000) / 88.4 = (mmol/L * 10000) / 884
    const ratio = parseScaledRationalRatio(parsed.text, 10000, 884);
    valueMgDl = ratio.value;
    valueText = String(valueMgDl);
  }

  if (!Number.isFinite(valueMgDl) || valueMgDl <= 0) {
    return { ok: false, valueMgDl: null, valueText: '', normalizedValue: null, normalizedUnit: 'mg/dL', originalValue: parsed.text, originalUnit: canonicalUnit, canonicalUnit, error: 'Invalid serum creatinine measurement.' };
  }

  return {
    ok: true,
    valueMgDl,
    valueText,
    normalizedValue: valueMgDl,
    normalizedUnit: 'mg/dL',
    originalValue: parsed.text,
    originalUnit: canonicalUnit,
    canonicalUnit,
    raw: rawValue,
    error: null,
  };
}

function formatConvertedNumber(value, maxDecimals = 4) {
  if (!Number.isFinite(value) || value <= 0) return '';
  const rounded = Number(value.toFixed(maxDecimals));
  return String(rounded);
}

/**
 * Converts a clinical value when the user changes input units,
 * preventing double conversion or silent relabeling.
 */
export function convertClinicalValueOnUnitChange({ quantity, rawValue, extraValue = '', fromUnit, toUnit }) {
  const targetUnit = resolveUnitAlias(quantity, toUnit);
  if (!targetUnit) return { ok: false, rawValue: '', extraValue: '', unit: toUnit, normalizedValue: null };

  const sourceUnit = resolveUnitAlias(quantity, fromUnit);
  if (!sourceUnit) return { ok: false, rawValue: '', extraValue: '', unit: targetUnit, normalizedValue: null };

  if (sourceUnit === targetUnit) {
    return { ok: true, rawValue: rawValue ?? '', extraValue: extraValue ?? '', unit: targetUnit };
  }

  if (quantity === 'weight') {
    const norm = normalizeWeight(rawValue, sourceUnit);
    if (!norm.ok) return { ok: true, rawValue: '', extraValue: '', unit: targetUnit, normalizedValue: null };
    const kg = norm.valueKg;
    let outVal;
    if (targetUnit === 'kg') outVal = kg;
    else if (targetUnit === 'lb') outVal = kg / LB_TO_KG;
    else if (targetUnit === 'stone') outVal = kg / STONE_TO_KG;
    else outVal = kg * 1000;
    return { ok: true, rawValue: formatConvertedNumber(outVal, targetUnit === 'g' ? 1 : 3), extraValue: '', unit: targetUnit, normalizedValue: kg };
  }

  if (quantity === 'height') {
    const norm = normalizeHeight(rawValue, sourceUnit, extraValue);
    if (!norm.ok) return { ok: true, rawValue: '', extraValue: '', unit: targetUnit, normalizedValue: null };
    const cm = norm.valueCm;
    if (targetUnit === 'ft_in') {
      const totalInches = cm / INCH_TO_CM;
      let feet = Math.floor(totalInches / 12);
      let inches = Number((totalInches - feet * 12).toFixed(2));
      if (inches >= 12) {
        feet += 1;
        inches = 0;
      }
      return { ok: true, rawValue: String(feet), extraValue: String(inches), unit: 'ft_in', normalizedValue: cm };
    }
    let outVal;
    if (targetUnit === 'cm') outVal = cm;
    else if (targetUnit === 'm') outVal = cm / 100;
    else if (targetUnit === 'in') outVal = cm / INCH_TO_CM;
    else outVal = cm / FOOT_TO_CM;
    return { ok: true, rawValue: formatConvertedNumber(outVal, targetUnit === 'm' ? 4 : 2), extraValue: '', unit: targetUnit, normalizedValue: cm };
  }

  if (quantity === 'creatinine') {
    const norm = normalizeSerumCreatinine(rawValue, sourceUnit);
    if (!norm.ok) return { ok: true, rawValue: '', extraValue: '', unit: targetUnit, normalizedValue: null };
    const mgDl = norm.valueMgDl;
    let outVal;
    if (targetUnit === 'mg/dL') outVal = mgDl;
    else if (targetUnit === 'µmol/L') outVal = mgDl * UMOL_PER_MG_DL;
    else if (targetUnit === 'mg/L') outVal = mgDl * 10;
    else outVal = (mgDl * UMOL_PER_MG_DL) / 1000;
    return { ok: true, rawValue: formatConvertedNumber(outVal, targetUnit === 'mmol/L' ? 4 : 2), extraValue: '', unit: targetUnit, normalizedValue: mgDl };
  }

  return { ok: false, rawValue: '', extraValue: '', unit: targetUnit, normalizedValue: null };
}

export function calculateClinicalBmi({
  weightRaw,
  weightUnit = 'kg',
  heightRaw,
  heightUnit = 'cm',
  heightInches = null,
}) {
  const wNorm = normalizeWeight(weightRaw, weightUnit);
  const hNorm = normalizeHeight(heightRaw, heightUnit, heightInches);
  if (!wNorm.ok || !hNorm.ok) {
    return {
      complete: false,
      bmi: null,
      displayBmi: '--',
      status: 'Not available',
      weightKg: wNorm.valueKg,
      heightCm: hNorm.valueCm,
      implausible: false,
      reason: wNorm.error || hNorm.error || 'Enter positive weight and height.',
    };
  }
  const weightKg = wNorm.valueKg;
  const heightCm = hNorm.valueCm;
  const heightMeters = heightCm / 100;
  const implausible = weightKg < 10 || weightKg > 500 || heightCm < 50 || heightCm > 275;
  if (implausible || !Number.isFinite(heightMeters) || heightMeters <= 0) {
    return {
      complete: false,
      bmi: null,
      displayBmi: '--',
      status: 'Check measurements',
      weightKg,
      heightCm,
      implausible: true,
      reason: 'Weight or height is outside plausible clinical bounds (height 50–275 cm, weight 10–500 kg).',
    };
  }

  const bmi = weightKg / (heightMeters * heightMeters);
  let status = 'Normal';
  if (bmi < 18.5) status = 'Underweight';
  else if (bmi < 25) status = 'Normal';
  else if (bmi < 30) status = 'Overweight';
  else status = 'Obesity';

  return {
    complete: true,
    bmi,
    displayBmi: bmi.toFixed(2),
    status,
    weightKg,
    heightCm,
    heightMeters,
    implausible: false,
    weightTrace: wNorm,
    heightTrace: hNorm,
    reason: null,
  };
}

export function calculateClinicalCrCl({
  ageYears,
  sex,
  weightRaw,
  weightUnit = 'kg',
  creatinineRaw,
  creatinineUnit = 'mg/dL',
  heightCm = null,
  renalFunctionStability = null,
  dialysis = false,
}) {
  const ageParsed = parseDecimal(ageYears);
  const age = ageParsed && Number.isInteger(ageParsed.numeric) ? ageParsed.numeric : null;
  const wNorm = normalizeWeight(weightRaw, weightUnit);
  const crNorm = normalizeSerumCreatinine(creatinineRaw, creatinineUnit);
  const sexStr = typeof sex === 'string' ? sex.trim().toLowerCase() : '';
  const validSex = ['male', 'm', 'female', 'f'].includes(sexStr);

  const reliabilityReasons = [];
  if (age !== null && age < 18) reliabilityReasons.push('Pediatric patient (<18 years): adult Cockcroft-Gault equation does not apply.');
  if (String(renalFunctionStability || '').toUpperCase() === 'UNSTABLE') reliabilityReasons.push('Unstable renal function / AKI: Cockcroft-Gault assumes steady-state serum creatinine.');
  if (dialysis) reliabilityReasons.push('Dialysis / RRT recorded: Cockcroft-Gault estimate does not reflect intrinsic clearance.');

  if (age === null || age < 18 || age > 120 || !validSex || !wNorm.ok || !crNorm.ok) {
    return {
      complete: false,
      crcl: null,
      displayCrCl: 'Not available',
      unreliable: reliabilityReasons.length > 0,
      reliabilityReasons,
      weightKg: wNorm.valueKg,
      creatinineMgDl: crNorm.valueMgDl,
      reason: 'Confirm adult age (18–120 years), recorded sex, positive body weight, and positive serum creatinine.',
    };
  }

  // Conventional Cockcroft-Gault formula using normalized unrounded inputs (never rounds low SCr upward).
  const sexFactor = sexStr.startsWith('f') ? 0.85 : 1;
  const crcl = ((140 - age) * wNorm.valueKg * sexFactor) / (72 * crNorm.valueMgDl);
  if (!Number.isFinite(crcl) || crcl <= 0) {
    return {
      complete: false,
      crcl: null,
      displayCrCl: 'Not available',
      unreliable: true,
      reliabilityReasons: [...reliabilityReasons, 'Calculated Cockcroft-Gault clearance was invalid.'],
      weightKg: wNorm.valueKg,
      creatinineMgDl: crNorm.valueMgDl,
      reason: 'Invalid Cockcroft-Gault inputs.',
    };
  }

  if (wNorm.valueKg < 40 || wNorm.valueKg > 120) {
    reliabilityReasons.push('Extreme body weight (<40 kg or >120 kg): review weight-selection sensitivity clinically without bypassing label rules.');
  } else if (Number.isFinite(heightCm) && heightCm > 0) {
    const bmi = wNorm.valueKg / ((heightCm / 100) ** 2);
    if (bmi < 16 || bmi >= 40) {
      reliabilityReasons.push('Extreme BMI (<16 or >=40 kg/m²): verify Cockcroft-Gault weight applicability.');
    }
  }
  if (crNorm.valueMgDl < 0.6) {
    reliabilityReasons.push('Low serum creatinine (<0.6 mg/dL, used unrounded without artificial clamping): confirm muscle mass / sarcopenia clinically.');
  }

  return {
    complete: true,
    crcl,
    displayCrCl: crcl.toFixed(2),
    unreliable: reliabilityReasons.length > 0,
    reliabilityReasons,
    weightKg: wNorm.valueKg,
    creatinineMgDl: crNorm.valueMgDl,
    weightTrace: wNorm,
    creatinineTrace: crNorm,
    egfrSubstituted: false,
    reason: 'Cockcroft-Gault estimate using normalized actual body weight and unrounded serum creatinine.',
  };
}
