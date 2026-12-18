/**
 * NOACare Clinical Unit Normalization Helpers
 *
 * Preserves full floating-point precision prior to dosing threshold checks
 * (rounding only at display time) so exact boundary checks never drift.
 *
 * Supported units:
 *   Weight: kg, lb
 *   Height: cm, m, in, ft_in
 */

const POSITIVE_NUM_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

function parsePositive(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!POSITIVE_NUM_RE.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function normalizeWeightToKg(rawValue, unit = 'kg') {
  const n = parsePositive(rawValue);
  if (n === null) return null;
  const u = String(unit || 'kg').trim().toLowerCase();
  if (u === 'kg') return { kg: n, unit: 'kg', raw: rawValue };
  if (u === 'lb' || u === 'lbs') {
    // Exact international avoirdupois pound to kilogram definition (1 lb = 0.45359237 kg)
    const kg = n * 0.45359237;
    return Number.isFinite(kg) && kg > 0 ? { kg, unit: 'lb', raw: rawValue } : null;
  }
  return null;
}

export function normalizeHeightToCm(rawValue, unit = 'cm', extraInches = null) {
  const u = String(unit || 'cm').trim().toLowerCase();
  if (u === 'ft_in' || u === 'ft') {
    const feet = parsePositive(rawValue) ?? (String(rawValue ?? '').trim() === '0' ? 0 : null);
    const inchesRaw = String(extraInches ?? '').trim();
    const inches = inchesRaw === '' ? 0 : (inchesRaw === '0' ? 0 : parsePositive(extraInches));
    if (feet === null || inches === null || inches >= 12) return null;
    const totalInches = feet * 12 + inches;
    if (totalInches <= 0) return null;
    const cm = totalInches * 2.54;
    return Number.isFinite(cm) && cm > 0 ? { cm, unit: 'ft_in', feet, inches } : null;
  }

  const n = parsePositive(rawValue);
  if (n === null) return null;
  if (u === 'cm') return { cm: n, unit: 'cm', raw: rawValue };
  if (u === 'm') return { cm: n * 100, unit: 'm', raw: rawValue };
  if (u === 'in' || u === 'inches') return { cm: n * 2.54, unit: 'in', raw: rawValue };
  return null;
}
