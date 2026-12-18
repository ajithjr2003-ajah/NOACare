export const cardioversionConfirmations = [
  ['cardioversionHistoryVerified', 'Anticoagulant history and absence of overlapping treatment verified'],
  ['cardioversionAdherenceVerified', 'Prescriber verified adherence or documented a supervised first-dose plan'],
  ['cardioversionImagingNegative', 'TEE or cardiac CT reviewed; left atrial and appendage thrombus excluded'],
  ['cardioversionPlanVerified', 'Procedure timing, guideline eligibility and planned dose history reviewed'],
  ['cardioversionFollowupVerified', 'Post-procedure anticoagulation and stroke-risk follow-up documented']
];

function readClinicalNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string' || !/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(value.trim())) return NaN;
  return Number(value);
}

export function assessEliquisCardioversion(plan, maintenanceDose) {
  if (!plan || cardioversionConfirmations.some(([key]) => plan[key] !== 'Yes') ||
      !['2.5 mg', '5 mg'].includes(maintenanceDose)) return null;
  const hours = readClinicalNumber(plan.cardioversionLeadHours);
  const doseCount = readClinicalNumber(plan.cardioversionDoseCount);
  if (!Number.isFinite(hours) || !Number.isSafeInteger(doseCount)) return null;
  if (plan.cardioversionStrategy === 'FIVE_DOSES' && hours >= 60 && doseCount >= 5) {
    return 'Verify at least 2.5 days and five single doses before the procedure. Reconfirm actual administration and adherence before cardioversion.';
  }
  if (plan.cardioversionStrategy === 'FIRST_LOADING_DOSE' && hours >= 2 && hours < 60 && doseCount === 0) {
    return `The verified early-start plan uses a single ${maintenanceDose === '2.5 mg' ? '5 mg' : '10 mg'} loading dose at least 2 hours before cardioversion, then ${maintenanceDose} twice daily. Never repeat the loading dose automatically. Reconfirm administration before the procedure.`;
  }
  return null;
}
