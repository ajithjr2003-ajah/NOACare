// Adult estimate using actual body weight (kg) and serum creatinine (mg/dL).
// Keep full precision for clinical rules. Round only for display.
export function calculateCockcroftGault({ ageYears, weightKg, sex, creatinineMgDl }) {
  const numeric = value => typeof value === 'number' ? value :
    typeof value === 'string' && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()) ? Number(value) : NaN;
  const age = numeric(ageYears);
  const weight = numeric(weightKg);
  const creatinine = numeric(creatinineMgDl);
  const recordedSex = typeof sex === 'string' ? sex.trim().toLowerCase() : '';
  if (!Number.isInteger(age) || age < 18 || age > 120 ||
      !Number.isFinite(weight) || weight <= 0 ||
      !Number.isFinite(creatinine) || creatinine <= 0 ||
      !['male', 'm', 'female', 'f'].includes(recordedSex)) return null;

  const sexFactor = ['female', 'f'].includes(recordedSex) ? 0.85 : 1;
  const clearance = ((140 - age) * weight * sexFactor) / (72 * creatinine);
  return Number.isFinite(clearance) && clearance > 0 ? clearance : null;
}
