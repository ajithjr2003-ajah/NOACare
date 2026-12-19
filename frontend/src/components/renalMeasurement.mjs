import { calculateCockcroftGault } from './cockcroftGault.mjs';
import { normalizeSerumCreatinine, resolveUnitAlias } from './universalClinicalUnits.mjs';

// NIDDK serum creatinine unit conversion. Use an integer ratio so that
// 132.6 µmol/L reaches the exact 1.5 mg/dL boundary, without display rounding.
export function normalizeCreatinine(raw, unit) {
  if (!['string','number'].includes(typeof raw)) return '';
  const text = String(raw).trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) || !(Number(text) > 0) || !Number.isFinite(Number(text))) return '';
  if (unit === 'mg/dL') return text;
  if (unit !== 'µmol/L') return '';
  const [whole, fraction = ''] = text.split('.');
  const numerator = Number(whole + fraction) * 10;
  const denominator = 884 * 10 ** fraction.length;
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator)) return '';
  return String(numerator / denominator);
}

function normalizeAnySupportedCreatinine(raw, unit) {
  const canonical = resolveUnitAlias('creatinine', unit);
  if (!canonical) return '';
  if (canonical === 'mg/dL' || canonical === 'µmol/L') {
    const legacy = normalizeCreatinine(raw, canonical);
    if (legacy) return legacy;
  }
  const normalized = normalizeSerumCreatinine(raw, canonical);
  return normalized.ok ? normalized.valueText : '';
}

export function measurement(raw, unit, key) {
  const canonical = resolveUnitAlias('creatinine', unit) || unit;
  return { [key]: normalizeAnySupportedCreatinine(raw, canonical), [key+'Raw']: raw, [key+'Unit']: canonical };
}

export function restoreMeasurement(record, key, target = key) {
  const value = record?.[key] ?? '';
  const rawUnit = record?.[key+'Unit'] ?? 'mg/dL';
  const unit = resolveUnitAlias('creatinine', rawUnit) || 'mg/dL';
  const raw = record?.[key+'Raw'] ?? (unit === 'mg/dL' ? value : '');
  const result = measurement(raw, unit, target);
  if (!result[target] || Number(result[target]) !== Number(value) || !['number','string'].includes(typeof value)) {
    return measurement('', unit, target);
  }
  return result;
}

export function syncRenalDraft(data, record, fromLab) {
  const patient = fromLab ? data.patient : record;
  const lab = fromLab ? record : data.laboratoryVitals;
  const key = fromLab ? 'serumCreatinine' : 'creatinine';
  const next = { ...patient, ...restoreMeasurement(record, key, 'creatinine') };
  next.crcl = calculateCockcroftGault({ageYears:next.age, weightKg:next.weight, sex:next.sex, creatinineMgDl:next.creatinine});
  if (!lab) return {...data, patient:next};
  const updated = {...lab, ...restoreMeasurement(record, key, 'serumCreatinine'), crcl:next.crcl};
  delete updated.creatinine;
  delete updated.cockcroftGaultCrCl;
  if (!fromLab && ['age','sex','weight','creatinine','creatinineUnit','creatinineRaw'].some(k => next[k] !== data.patient?.[k])) {
    updated.renalSpecialistReviewStatus = 'NOT_DOCUMENTED';
    delete updated.interpretation;
    delete updated.crclCalculation;
  }
  return {...data, patient:next, laboratoryVitals:updated};
}

// Only versioned unit-bearing submissions have a reproducible conversion.
// Legacy data without those fields retains the pre-existing assessment gates.
export function renalMeasurementAgrees(patient, lab) {
  if (!lab || (!Object.hasOwn(lab,'serumCreatinineRaw') && !Object.hasOwn(lab,'serumCreatinineUnit'))) return true;
  if (!Object.hasOwn(lab,'serumCreatinineRaw') || !Object.hasOwn(lab,'serumCreatinineUnit')) return false;
  const mg = normalizeAnySupportedCreatinine(lab.serumCreatinineRaw, lab.serumCreatinineUnit);
  if (!mg || !['string','number'].includes(typeof lab.serumCreatinine) ||
      Number(mg)!==Number(lab.serumCreatinine)) return false;
  const clearance = calculateCockcroftGault({ageYears:patient?.age,weightKg:patient?.weight,
    sex:patient?.sex,creatinineMgDl:mg});
  if (clearance == null || clearance !== lab.crcl) return false;
  // A versioned lab result must not coexist with contradictory patient data.
  const agrees = (value, expected) => ['string', 'number'].includes(typeof value) &&
    /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(value).trim()) && Number(value) === Number(expected);
  if (patient?.creatinine != null && patient.creatinine !== '' && !agrees(patient.creatinine, mg)) return false;
  if (patient?.crcl != null && patient.crcl !== '' && !agrees(patient.crcl, clearance)) return false;
  if (Object.hasOwn(patient ?? {}, 'creatinineRaw') || Object.hasOwn(patient ?? {}, 'creatinineUnit')) {
    const patientMg = normalizeAnySupportedCreatinine(patient.creatinineRaw, patient.creatinineUnit);
    if (!patientMg || !agrees(patientMg, mg) || !agrees(patient.creatinine, mg)) return false;
  }
  return true;
}
