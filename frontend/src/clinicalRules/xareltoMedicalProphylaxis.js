export const MEDICAL_PROPHYLAXIS = 'ACUTELY_ILL_VTE_PROPHYLAXIS';

export const medicalEligibility = [
  ['medicalAcuteAdmission', 'Admitted for an acute medical illness'],
  ['medicalRestrictedMobility', 'Moderate or severe restricted mobility'],
  ['medicalAdditionalVteRisk', 'Additional VTE risk factors confirmed'],
  ['medicalLowBleedingRisk', 'Prescriber confirmed the patient is not at high risk of bleeding'],
  ['medicalInpatientStart', 'Current initiation is in hospital, or an inpatient start is verified'],
  ['medicalRenalReview', 'Stable renal function without dialysis verified; surveillance plan reviewed']
];

export const medicalBleedingExclusions = [
  ['medicalLungBleedingRisk', 'Bronchiectasis, pulmonary cavitation, or pulmonary haemorrhage'],
  ['medicalActiveCancerTreatment', 'Active cancer undergoing acute in-hospital cancer treatment'],
  ['medicalDualAntiplatelet', 'Dual antiplatelet treatment'],
  ['medicalGastroduodenalUlcer', 'Active gastroduodenal ulcer'],
  ['medicalRecentBleeding', 'Bleeding in the last three months']
];

export function assessMedicalProphylaxis({ plan, crcl, medications }) {
  if (!Number.isFinite(crcl) || crcl < 15 || !Array.isArray(medications) || medications.length !== 0 ||
      medicalEligibility.some(([key]) => plan?.[key] !== 'Yes') ||
      medicalBleedingExclusions.some(([key]) => plan?.[key] !== 'No')) {
    return { reason: 'Verify acute admission, mobility and VTE risk, document all bleeding exclusions and renal review, and confirm the reconciled medication-free scope.' };
  }
  const duration = Number(plan.medicalPlannedDuration);
  const day = Number(plan.medicalCourseDay);
  if (!Number.isInteger(duration) || duration < 31 || duration > 39 || !Number.isInteger(day) || day < 1 || day > duration) {
    return { reason: 'Verify the course day counted from inpatient initiation and a total duration of 31–39 days.' };
  }
  return {
    dose: '10 mg', frequency: 'Once daily', ruleId: 'RIVAROXABAN_USA_MEDICAL_PROPHYLAXIS',
    treatmentPhase: day === 1 ? 'Inpatient initiation' : 'Ongoing prophylaxis after inpatient initiation',
    instruction: `Take orally with or without food. Verified day ${day} of ${duration} total days, including inpatient and post-discharge doses. Reassess renal function and bleeding.${
      crcl < 30 ? ' Clinical data are limited at this renal function. Observe closely and promptly evaluate signs of blood loss.' : ''}`
  };
}
