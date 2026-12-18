// Adult AF assessment components. Missing inputs remain incomplete.
export function calculateCha2ds2vasc(form, age, sex) {
  return calculateAfRisk(form, age, sex, false);
}

export function calculateCha2ds2va(form, age) {
  return calculateAfRisk(form, age, undefined, true);
}

function calculateAfRisk(form, age, sex, excludeSex) {
  const fields = ['heartFailure', 'hypertension', 'diabetes', 'strokeHistory', 'vascularDisease'];
  const complete = fields.every(field => ['Yes', 'No'].includes(form?.[field]));

  if (!Number.isInteger(age) || age < 18 || age > 120 || !complete || (!excludeSex && !['male', 'female'].includes(sex))) {
    return { score: null, status: 'Incomplete', complete: false, components: null };
  }

  const components = {
    heartFailure: form.heartFailure === 'Yes' ? 1 : 0,
    hypertension: form.hypertension === 'Yes' ? 1 : 0,
    age75OrOlder: age >= 75 ? 2 : 0,
    diabetes: form.diabetes === 'Yes' ? 1 : 0,
    strokeTIAThromboembolism: form.strokeHistory === 'Yes' ? 2 : 0,
    vascularDisease: form.vascularDisease === 'Yes' ? 1 : 0,
    age65To74: age >= 65 && age < 75 ? 1 : 0,
    ...(!excludeSex && { femaleSex: sex === 'female' ? 1 : 0 })
  };
  const score = Object.values(components).reduce((sum, value) => sum + value, 0);
  // Sex-specific treatment thresholds: men 0/1/≥2; women 1/2/≥3.
  const nonSexScore = score - (components.femaleSex ?? 0);
  const status = nonSexScore >= 2 ? 'Recommended' : nonSexScore === 1 ? 'Consider' : 'Low';

  return { score, status, complete: true, components, nonSexScore, method: excludeSex ? 'CHA2DS2-VA' : 'CHA2DS2-VASc' };
}

export function calculateHasBled(form, age, patientSBP) {
  const incomplete = { score: null, status: 'Incomplete', complete: false, components: null };
  const supported = ['None', 'Apixaban', 'Rivaroxaban', 'Dabigatran', 'Edoxaban', 'Warfarin', 'Heparin', 'LMWH'];
  if (!form || typeof form !== 'object' || Array.isArray(form) || !supported.includes(form.currentAnticoagulant)) return incomplete;
  if (Number.isFinite(patientSBP) && (patientSBP < 50 || patientSBP > 300)) return incomplete;
  const onWarfarin = form.currentAnticoagulant === 'Warfarin';
  const fields = [
    'hasbledRenal', 'hasbledLiver', 'hasbledStroke',
    'hasbledBleeding', 'hasbledDrugs', 'hasbledAlcohol'
  ];
  // SBP >160 is derived from Patient Details when available; otherwise require the manual response.
  if (!Number.isFinite(patientSBP)) fields.push('hasbledHypertension');
  if (onWarfarin) fields.push('hasbledLabileINR');
  const complete = fields.every(field => ['Yes', 'No'].includes(form[field]));

  if (!Number.isInteger(age) || age < 18 || age > 120 || !complete || !form.currentAnticoagulant || form.currentAnticoagulant === 'Unknown') {
    return { score: null, status: 'Incomplete', complete: false, components: null };
  }

  // If a current SBP is supplied, use the validated >160 mmHg threshold;
  // otherwise use the explicitly recorded clinical response.
  const hypertensionPoint = Number.isFinite(patientSBP)
    ? (patientSBP > 160 ? 1 : 0)
    : (form.hasbledHypertension === 'Yes' ? 1 : 0);

  const components = {
    uncontrolledHypertension: hypertensionPoint,
    abnormalRenalFunction: form.hasbledRenal === 'Yes' ? 1 : 0,
    abnormalLiverFunction: form.hasbledLiver === 'Yes' ? 1 : 0,
    previousStroke: form.hasbledStroke === 'Yes' ? 1 : 0,
    bleedingHistoryOrPredisposition: form.hasbledBleeding === 'Yes' ? 1 : 0,
    labileINR: onWarfarin && form.hasbledLabileINR === 'Yes' ? 1 : 0,
   ageOver65: age > 65 ? 1 : 0,
    antiplateletOrNSAID: form.hasbledDrugs === 'Yes' ? 1 : 0,
    excessiveAlcohol: form.hasbledAlcohol === 'Yes' ? 1 : 0
  };
  const score = Object.values(components).reduce((sum, value) => sum + value, 0);
  const status = score >= 3 ? 'High' : score >= 1 ? 'Moderate' : 'Low';
  return { score, status, complete: true, components };
}

export function calculateBmi(heightCm, weightKg) {
  if (!Number.isFinite(heightCm) || !Number.isFinite(weightKg) || heightCm <= 0 || weightKg <= 0) return null;
  const bmi = weightKg / ((heightCm / 100) ** 2);
  return Number.isFinite(bmi) ? bmi : null;
}

/**
 * Deterministic VTE-BLEED risk score calculator.
 * Uses explicit renal dysfunction response (GFR <60 mL/min) without silently
 * substituting Cockcroft-Gault CrCl for GFR.
 */
export function calculateVteBleed(form = {}, age, sex, patientSBP) {
  const hasValidSBP = Number.isFinite(patientSBP) && patientSBP > 0;
  const sexNormalized = typeof sex === 'string' ? sex.trim().toLowerCase() : '';
  const sexComplete = ['male', 'female'].includes(sexNormalized);
  const maleHTNComplete =
    sexNormalized !== 'male' ||
    hasValidSBP ||
    ['Yes', 'No'].includes(form?.uncontrolledHypertension);
  const renalComplete = ['Yes', 'No'].includes(form?.renalDysfunction);
  const complete =
    ['Yes', 'No'].includes(form?.activeCancer) &&
    ['Yes', 'No'].includes(form?.anemia) &&
    ['Yes', 'No'].includes(form?.bleedingHistory) &&
    sexComplete &&
    maleHTNComplete &&
    renalComplete &&
    Number.isInteger(age) &&
    age >= 18 &&
    age <= 120;

  if (!complete) {
    return { score: null, status: 'Incomplete', complete: false, components: null };
  }

  const hypertensionPositive =
    sexNormalized === 'male' &&
    (hasValidSBP ? patientSBP >= 140 : form.uncontrolledHypertension === 'Yes');
  const components = {
    activeCancer: form.activeCancer === 'Yes' ? 2 : 0,
    maleWithUncontrolledHypertension: hypertensionPositive ? 1 : 0,
    anemia: form.anemia === 'Yes' ? 1.5 : 0,
    historyOfBleeding: form.bleedingHistory === 'Yes' ? 1.5 : 0,
    age60OrOlder: age >= 60 ? 1.5 : 0,
    renalDysfunction: form.renalDysfunction === 'Yes' ? 1.5 : 0,
  };
  const score = Number(Object.values(components).reduce((sum, v) => sum + v, 0).toFixed(1));
  return {
    score,
    status: score >= 2 ? 'High' : 'Low',
    complete: true,
    components,
  };
}
