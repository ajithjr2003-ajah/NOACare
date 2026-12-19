/**
 * NOACare Clinical Unit Normalization Helpers
 *
 * Delegates directly to `universalClinicalUnits.mjs` so there is a single
 * authoritative source of truth across frontend forms, clinical engines, and backend validation.
 */

import { normalizeWeight, normalizeHeight } from './universalClinicalUnits.mjs';

export function normalizeWeightToKg(rawValue, unit = 'kg') {
  const res = normalizeWeight(rawValue, unit);
  if (!res.ok) return null;
  return { kg: res.valueKg, unit: res.originalUnit, raw: res.originalValue };
}

export function normalizeHeightToCm(rawValue, unit = 'cm', extraInches = null) {
  const res = normalizeHeight(rawValue, unit, extraInches);
  if (!res.ok) return null;
  if (res.canonicalUnit === 'ft_in') {
    return { cm: res.valueCm, unit: 'ft_in', feet: res.feet, inches: res.inches };
  }
  return { cm: res.valueCm, unit: res.originalUnit, raw: res.originalValue };
}
