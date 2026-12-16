export const vascularEligibility = [
  ['vascularDiagnosisVerified', 'Confirmed CAD or symptomatic PAD and exact local Xarelto product'],
  ['vascularBenefitConfirmed', 'Prescriber confirmed ischemic benefit, bleeding-risk suitability and ongoing review'],
  ['vascularNeurologicExclusions', 'Prior haemorrhagic or lacunar stroke and stroke in the past month excluded']
];

export const acsEligibility = [
  ['acsBiomarkersVerified', 'Prescriber verified ACS with elevated cardiac biomarkers'],
  ['acsStabilized', 'ACS stabilized and relevant procedures and haemostasis reviewed'],
  ['acsParenteralStopped', 'At planned parenteral anticoagulation discontinuation with no overlap verified'],
  ['acsNoStrokeOrTia', 'Prior stroke and TIA excluded']
];

export const isVascularXareltoRule = id => /^RIVAROXABAN_(USA|EU)_(CAD|PAD|ACS)_ASA$/.test(id || '') ||
  id === 'RIVAROXABAN_EU_ACS_ASA_CLOPIDOGREL' || /^RIVAROXABAN_USA_(CAD|PAD)_ASA_SEVERE_RENAL$/.test(id || '');
export const isAspirinIngredient = ingredient =>
  ['aspirin', 'acetylsalicylic acid'].includes(String(ingredient).trim().toLowerCase());

export function verifyVascularAspirin(medications, ingredients) {
  if (medications?.length !== 1 || ingredients.length !== 1 || !isAspirinIngredient(ingredients[0])) return null;
  const item = medications[0];
  const strength = /^(\d+(?:\.\d+)?)\s*mg$/i.exec(String(item?.dose || '').trim());
  const dose = strength ? Number(strength[1]) : null;
  return dose >= 75 && dose <= 100 && item.routeConfirmed === true &&
    /^oral$/i.test(String(item.route).trim()) && /^once daily$/i.test(String(item.frequency).trim()) ? dose : null;
}

export function verifyAcsDualAntiplatelets(medications, ingredientOf) {
  if (medications?.length !== 2) return null;
  const entries = medications.map(item => ({ item, names: ingredientOf(item) }));
  const asa = entries.find(entry => entry.names.length === 1 && isAspirinIngredient(entry.names[0]));
  const clopidogrel = entries.find(entry => entry.names.length === 1 &&
    String(entry.names[0]).trim().toLowerCase() === 'clopidogrel')?.item;
  if (!asa || !clopidogrel || clopidogrel.routeConfirmed !== true ||
      !/^oral$/i.test(String(clopidogrel.route).trim()) || !/^once daily$/i.test(String(clopidogrel.frequency).trim()) ||
      !/^75\s*mg$/i.test(String(clopidogrel.dose).trim())) return null;
  return verifyVascularAspirin([asa.item], asa.names);
}

export function assessVascularPlan({ region, indication, crcl, plan, aspirinDose, acsClopidogrel, usSevereRenalConfirmed }) {
  if (indication === 'ACS' && region === 'EU') {
    const recordedHours = plan?.acsHoursSinceAdmission;
    const hours = ['number', 'string'].includes(typeof recordedHours) ? Number(recordedHours) : NaN;
    if (!Number.isFinite(crcl) || crcl < 30 || !aspirinDose ||
        plan?.vascularBenefitConfirmed !== 'Yes' || acsEligibility.some(([key]) => plan?.[key] !== 'Yes') ||
        !Number.isFinite(hours) || hours < 24) {
      return { reason: 'Verify stabilized biomarker-positive ACS, at least 24 hours from admission, parenteral discontinuation, bleeding risk, no prior stroke/TIA and the required aspirin regimen.' };
    }
    return { dose: '2.5 mg', frequency: 'Twice daily', treatmentPhase: 'Stabilized ACS prevention',
      ruleId: acsClopidogrel ? 'RIVAROXABAN_EU_ACS_ASA_CLOPIDOGREL' : 'RIVAROXABAN_EU_ACS_ASA',
      instruction: `Take orally with or without food plus verified aspirin ${aspirinDose} mg once daily${acsClopidogrel ? ' and clopidogrel 75 mg once daily' : ''}. Review ischaemic and bleeding risks regularly; treatment beyond 12 months requires individual review, with limited experience up to 24 months.` };
  }
  if (!['USA', 'EU'].includes(region) || !['CAD', 'PAD'].includes(indication)) return null;
  const verifiedSevereRenal = region === 'USA' && crcl >= 15 && crcl < 30 && usSevereRenalConfirmed === true;
  if (!Number.isFinite(crcl) || (crcl < 30 && !verifiedSevereRenal) || !aspirinDose || vascularEligibility.some(([key]) => plan?.[key] !== 'Yes') ||
      (indication === 'PAD' && !['Yes', 'No'].includes(plan.vascularRecentRevascularization)) ||
      (indication === 'PAD' && plan.vascularRecentRevascularization === 'Yes' && plan.vascularHaemostasis !== 'Yes')) {
    return { reason: 'Verify vascular eligibility, stroke exclusions, benefit and bleeding risk, the supported renal pathway, the exact aspirin regimen, and post-revascularisation haemostasis where applicable.' };
  }
  return {
    dose: '2.5 mg', frequency: 'Twice daily', treatmentPhase: 'Vascular event prevention',
    ruleId: `RIVAROXABAN_${region}_${indication}_ASA${verifiedSevereRenal ? '_SEVERE_RENAL' : ''}`,
    instruction: `Take orally with or without food, with verified aspirin ${aspirinDose} mg once daily. Confirm ongoing duration with the prescriber and reassess bleeding versus vascular benefit regularly.`
  };
}
