import { getAdditionalSwitchCriterion, isIndiaOralGuidanceCriterion } from './switchingLabelCriteria.js';
// A review compares clinician-entered facts with an independently generated target candidate.
const brandByRegion = {
  USA: { Apixaban: 'Eliquis', Dabigatran: 'Pradaxa', Rivaroxaban: 'Xarelto', Edoxaban: 'Savaysa' },
  EU: { Apixaban: 'Eliquis', Dabigatran: 'Pradaxa', Rivaroxaban: 'Xarelto', Edoxaban: 'Lixiana' },
  INDIA: { Apixaban: 'Eliquis', Rivaroxaban: 'Rivaxa' }
};
// Only clinician-entered scalar strings may satisfy a transition attestation.
const clean = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const positiveMg = value => typeof value === 'string' &&
  /^(?:[1-9]\d*(?:\.\d+)?|0\.\d*[1-9]\d*)\s*mg$/i.test(value.trim());

export const isActiveVtePlan = indication => ['dvt', 'pe'].includes(clean(indication));
const isApixRiva = target => ['Apixaban', 'Rivaroxaban'].includes(target);
const isInjectable = current => ['UFH', 'LMWH'].includes(current);

export function supportsWarfarinToNoacPlan(region, target, indication) {
  if (!brandByRegion[region]?.[target]) return false;
  if (isActiveVtePlan(indication)) return isApixRiva(target);
  return clean(indication) === 'nvaf' && !(region === 'INDIA' && target === 'Rivaroxaban');
}

export function supportsOralToOralPlan(region, current, target, indication) {
  if (clean(indication) !== 'nvaf' || !supportsWarfarinToNoacPlan(region, target, indication) ||
      !brandByRegion[region]?.[current]) return false;
  const criterion = getAdditionalSwitchCriterion(region, current, target);
  if (isIndiaOralGuidanceCriterion(criterion)) return false;
  return criterion?.mode === 'next' || criterion?.id === 'US_TO_XARELTO_NEXT' ||
    (region === 'EU' && target === 'Edoxaban' && current !== target);
}

export function supportsParenteralToNoacPlan(region, current, target, indication) {
  if (target === 'Edoxaban') {
    if (region === 'EU') {
      if (current === 'Fondaparinux') return isActiveVtePlan(indication);
      return (clean(indication) === 'nvaf' || isActiveVtePlan(indication)) && isInjectable(current);
    }
    return region === 'USA' && isActiveVtePlan(indication) && isInjectable(current);
  }
  if (target === 'Dabigatran' && ['USA', 'EU'].includes(region)) {
    return isActiveVtePlan(indication) && isInjectable(current);
  }
  const supportedIndication = isActiveVtePlan(indication) ||
    (clean(indication) === 'nvaf' && supportsWarfarinToNoacPlan(region, target, indication));
  return supportedIndication && isApixRiva(target) && isInjectable(current) &&
    ['next', 'next120', 'stop0'].includes(getAdditionalSwitchCriterion(region, current, target)?.mode);
}

export function reviewSubmittedNoacPlan({ plan, candidate, region, current, target, indication, switching, verifiedTargetStrength }) {
  const missing = [];
  if (current === 'Warfarin' && switching.inrChronologyVerified !== true) missing.push('Verify the INR measurement time after the last warfarin administration and before the proposed start.');
  const sourceDose = typeof plan?.currentDose === 'string' ? plan.currentDose.trim() : '';
  const validSourceDose = current === 'UFH' ? /^[1-9]\d*(?:\.\d+)?\s+units\/(?:hour|hr)$/i.test(sourceDose)
    : positiveMg(sourceDose) || (current === 'LMWH' && /^[1-9]\d*\s+anti-Xa units$/i.test(sourceDose));
  if (!validSourceDose || !clean(plan?.currentFrequency)) missing.push('Record the actual source dose with units and its regimen frequency.');
  if (region === 'USA' && current === 'Dabigatran' && target === 'Rivaroxaban') {
    if (!positiveMg(sourceDose) || parseFloat(sourceDose) !== 150 ||
        clean(plan?.currentFrequency) !== 'twice daily' || switching.sourceRenalCriterionVerified !== true) {
      missing.push('Confirm documented standard US Pradaxa 150 mg twice daily and Cockcroft–Gault clearance over 30 mL/min. Other source regimens require individualized review.');
    }
  }
  if (current === 'UFH' && clean(plan?.currentFrequency) !== 'continuous infusion') missing.push('Confirm continuous IV UFH and enter its documented infusion rate.');
  if (current === 'LMWH' && !['enoxaparin', 'dalteparin'].includes(clean(plan?.currentBrand))) {
    missing.push('Verify the active LMWH ingredient in the supported scope.');
  }
  if (current === 'Fondaparinux') {
    if (clean(plan?.currentBrand) !== 'arixtra' || clean(plan?.currentFrequency) !== 'once daily') {
      missing.push('Verify the current Arixtra treatment product and once-daily subcutaneous regimen.');
    }
    if (switching.sourceRenalCriterionVerified !== true) {
      missing.push('Verify current Cockcroft–Gault clearance is at least 30 mL/min for the documented Arixtra VTE treatment regimen.');
    }
    if (clean(plan?.fondaparinuxLeadInVerified) !== 'yes' || clean(plan?.targetTreatmentPhase) !== 'after lead-in' ||
        clean(candidate?.treatmentPhase) !== 'after required initial parenteral anticoagulation') {
      missing.push('Verify at least five completed days of appropriate therapeutic parenteral anticoagulation and the target phase after lead-in.');
    }
  } else if (['Edoxaban', 'Dabigatran'].includes(target) && isInjectable(current) && isActiveVtePlan(indication)) {
    const expectedPhase = target === 'Edoxaban' ? 'after required initial parenteral anticoagulation' : 'dvt_pe';
    if (clean(plan?.targetTreatmentPhase) !== 'initial' || clean(candidate?.treatmentPhase) !== expectedPhase) {
      missing.push('Verify the first oral treatment dose after the completed therapeutic parenteral lead-in. Confirm the documented treatment course against this product’s labeling.');
    }
    if (current === 'LMWH' && switching.sourceRenalCriterionVerified !== true) {
      missing.push('Confirm current Cockcroft–Gault clearance is at least 30 mL/min for this submitted LMWH pathway. Lower clearance requires specialist source-dose and timing review.');
    }
  } else if (isActiveVtePlan(indication)) {
    const requestedPhase = clean(plan?.targetTreatmentPhase);
    if (!['initial', 'continuation'].includes(requestedPhase) || requestedPhase !== clean(candidate?.treatmentPhase)) {
      missing.push('Verify the target acute VTE treatment phase against the candidate and administration record. Do not infer phase from the source duration.');
    }
  }
  if (plan?.confirmed !== true) missing.push('Verify source discontinuation, no planned overlap or bridge, the applicable test results and the documented monitoring plan.');
  if (current !== 'Warfarin' && current !== 'Fondaparinux' && !isInjectable(current) && clean(plan?.currentBrand) !== clean(brandByRegion[region]?.[current])) {
    missing.push('Verify the current anticoagulant brand against the regional plan.');
  }
  if (switching.followUpChronologyVerified !== true) missing.push('Enter the proposed follow-up date and time after initiation.');
  if (!['Warfarin', 'UFH'].includes(current)) {
    const frequency = clean(plan?.currentFrequency);
    const expectedMinutes = frequency === 'twice daily' ? 720 :
      ['once daily', 'once daily with the evening meal'].includes(frequency) ? 1440 : null;
    if (!expectedMinutes || switching.sourceIntervalMinutes !== expectedMinutes) {
      missing.push('The documented last and next administration times do not establish the submitted source frequency. Review deviations with the prescriber.');
    }
  }
  const expectedBrand = clean(brandByRegion[region]?.[target]);
  const brand = clean(plan?.targetBrand);
  const targetPresentation = typeof plan?.targetPresentation === 'string' ? plan.targetPresentation.trim() : '';
  const presentation = /^(\d+(?:\.\d+)?)\s*mg\s+(?:(?:hard|film[- ]coated)\s+)?(tablets?|capsules?)$/i.exec(targetPresentation);
  if (brand !== expectedBrand && !(region === 'INDIA' && target === 'Apixaban' && brand === 'pfizer india eliquis')) {
    missing.push('The entered target brand does not match the verified regional product.');
  }
  // Reject JavaScript coercions such as [1], true, '0x1' and whitespace as unit counts.
  const suppliedUnits = plan?.targetUnitsPerDose;
  const units = suppliedUnits == null || suppliedUnits === '' ? 1 :
    typeof suppliedUnits === 'number' ? suppliedUnits :
    typeof suppliedUnits === 'string' && /^[1-9]\d*$/.test(suppliedUnits) ? Number(suppliedUnits) : NaN;
  if (!candidate || !presentation || !positiveMg(candidate.dose) || !Number.isSafeInteger(units) || units < 1 ||
      units > (target === 'Apixaban' ? 2 : 1) ||
      Number(presentation[1]) * units !== parseFloat(candidate.dose) ||
      (verifiedTargetStrength != null && Number(presentation[1]) !== verifiedTargetStrength) ||
      (target === 'Apixaban' && ![2.5, 5].includes(Number(presentation[1]))) ||
      (target === 'Dabigatran' ? !/^capsule/i.test(presentation[2]) : !/^tablet/i.test(presentation[2]))) {
    missing.push('Verify the target product presentation and strength against the dose candidate.');
  }
  if (!candidate || !positiveMg(plan?.targetDose) || parseFloat(plan.targetDose) !== parseFloat(candidate.dose) ||
      clean(plan.targetFrequency) !== clean(candidate.frequency)) {
    missing.push('The submitted target dose and frequency must match the eligible candidate, including meal timing where required.');
  }
  if (target === 'Rivaroxaban' && ['15 mg', '20 mg'].includes(candidate?.dose) &&
      (isActiveVtePlan(indication) || isInjectable(current)) && clean(plan?.withFoodConfirmed) !== 'yes') {
    missing.push('Confirm the submitted rivaroxaban dose will be taken with food.');
  }
  return missing;
}
