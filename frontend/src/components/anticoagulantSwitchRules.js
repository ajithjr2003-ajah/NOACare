// NOACare anticoagulant transition checks.
// Only US-label warfarin-to-NOAC INR thresholds are configured in this release.
// India/EU and all other drug pairs deliberately return manual-review guidance.
// No dose, stop/start order, bridging regimen, or transition time is generated.
// No arbitrary INR-expiry interval is invented; an INR predating the planned
// transition triggers explicit clinician confirmation of a sufficiently current result.

const US_WARFARIN_TO_NOAC = {
  Apixaban: { threshold: 2.0, comparison: '<', source: 'US apixaban prescribing information, section 2.4', sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e9481622-7cc6-418a-acb6-c5450daae9b0' },
  Dabigatran: { threshold: 2.0, comparison: '<', source: 'US dabigatran etexilate prescribing information, section 2.6', sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e4e3b992-621a-43a5-be59-eeb5083fd2b4' },
  Rivaroxaban: { threshold: 3.0, comparison: '<', source: 'US rivaroxaban prescribing information, section 2.3', sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610' },
  Edoxaban: { threshold: 2.5, comparison: '<=', source: 'US edoxaban (Savaysa) prescribing information, section 2.4', sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66' }
};

const normalize = (value) => String(value || '').trim().toLowerCase();
const isUsRegion = (region) => ['us', 'usa', 'united states', 'united states of america'].includes(normalize(region));

const manualReview = (title, message, action = '') => ({
  status: 'MANUAL_REVIEW_REQUIRED', severity: 'REVIEW', title, message, action,
  ruleCode: 'SWITCHING_MANUAL_REVIEW', sources: []
});

const parseDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return null;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  return parsed.getFullYear() === y && parsed.getMonth() === m - 1 && parsed.getDate() === d ? parsed : null;
};

const combineDateTime = (dateValue, timeValue) => {
  if (!parseDate(dateValue) || !/^\d{2}:\d{2}$/.test(String(timeValue || ''))) return null;
  const [y, m, d] = dateValue.split('-').map(Number);
  const [hh, mm] = timeValue.split(':').map(Number);
  if (hh > 23 || mm > 59) return null;
  return new Date(y, m - 1, d, hh, mm);
};

export function evaluateAnticoagulantSwitch({
  currentAnticoagulant, newAnticoagulant, region, indication, age, inr, inrDate,
  lastDoseDate, lastDoseTime, switchDate, switchTime, crcl, today
} = {}) {
  const current = String(currentAnticoagulant || '').trim();
  const target = String(newAnticoagulant || '').trim();

  if (!current || current === 'None' || !target || target === 'None') {
    return manualReview('Switching information incomplete', 'Select both the current anticoagulant and the intended new anticoagulant.', 'Complete the missing selections before interpreting a transition pathway.');
  }
  if (current === target) {
    return { status: 'BLOCK_AND_CLINICIAN_REVIEW', severity: 'BLOCK', title: 'Invalid switching selection', message: 'The current and intended new anticoagulants are the same.', action: 'Correct the drug selections. No transition recommendation can be generated.', ruleCode: 'SWITCHING_SAME_DRUG', sources: [] };
  }
  const numericAge = Number(age);
  if (!Number.isFinite(numericAge) || numericAge < 18) {
    return manualReview('Adult switching assessment unavailable', 'This NOACare release is intended for adults aged 18 years and older. Age is missing or below 18.', 'Do not use adult transition pathways. Refer for specialist assessment.');
  }
  if (!isUsRegion(region)) {
    return manualReview('Region-specific switching protocol required', `The selected region (${region || 'not selected'}) does not have a configured switching rule in this release.`, 'Check the current local Summary of Product Characteristics/prescribing information and institutional anticoagulation protocol.');
  }
  if (current !== 'Warfarin' || !US_WARFARIN_TO_NOAC[target]) {
    return manualReview('Drug-pair-specific transition protocol not configured', `A validated transition pathway for ${current} to ${target} is not configured in this release.`, 'Do not apply a generic next-dose or bridging rule. Verify the current region-specific product information and local anticoagulation protocol with the responsible prescriber/pharmacist.');
  }

  const rule = US_WARFARIN_TO_NOAC[target];
  const numericInr = Number(inr);
  if (inr === '' || inr === null || inr === undefined || !Number.isFinite(numericInr) || numericInr <= 0) {
    return manualReview('INR required for warfarin transition', `The US ${target} label uses an INR threshold for transition from warfarin. No valid INR value has been entered.`, 'Obtain and document an INR and its measurement date. Do not infer eligibility from the last warfarin dose alone.');
  }
  const measuredDate = parseDate(inrDate);
  if (!measuredDate) {
    return manualReview('Valid INR measurement date required', `An INR of ${numericInr} has been entered, but its measurement date is missing or invalid.`, 'Record the actual INR measurement date and confirm that the result is appropriate for the planned transition.');
  }
  const todayDate = parseDate(today) || new Date();
  if (measuredDate > todayDate) {
    return manualReview('INR measurement date is in the future', `The recorded INR date (${inrDate}) is later than today.`, 'Correct the measurement date. Do not interpret a future-dated INR.');
  }

  const lastDoseDateTime = combineDateTime(lastDoseDate, lastDoseTime);
  if (!lastDoseDateTime) {
    return manualReview('Last warfarin dose details required', 'The INR can be compared with the US label threshold, but the date and time of the last warfarin dose are incomplete or invalid.', 'Record the verified last warfarin dose date and time. The transition must be reviewed against the full treatment timeline.');
  }
  const planDateTime = combineDateTime(switchDate, switchTime);
  if (!planDateTime) {
    return manualReview('Planned transition date and time required', 'A planned switching date and time are required to review the treatment timeline.', 'Enter the proposed transition date and time. NOACare will not calculate or prescribe a start time.');
  }
 const now = new Date();

  if (lastDoseDateTime > now) {
    return manualReview(
      'Last-dose date/time is in the future',
      'The recorded last warfarin dose occurs after the current date and time.',
      'Correct the last-dose date/time before continuing.'
    );
  }
  if (planDateTime < lastDoseDateTime) {
    return manualReview('Planned transition precedes the last dose', `The planned transition (${switchDate} ${switchTime}) is earlier than the recorded last warfarin dose (${lastDoseDate} ${lastDoseTime}).`, 'Verify the medication timeline. No transition assessment can be made until the dates and times are reconciled.');
  }
  if (planDateTime < now) {
    return manualReview(
      'Planned transition date/time is in the past',
      `The planned transition (${switchDate} ${switchTime}) is earlier than the current date and time.`,
      'Update the planned transition date/time or document that this is a retrospective review.'
    );
  }

  const thresholdMet = rule.comparison === '<' ? numericInr < rule.threshold : numericInr <= rule.threshold;
  const thresholdText = rule.comparison === '<' ? `below ${rule.threshold.toFixed(1)}` : `at or below ${rule.threshold.toFixed(1)}`;
  const plannedDate = parseDate(switchDate);
  const freshnessMessage = measuredDate < plannedDate
    ? `The INR was measured on ${inrDate}, before the planned transition date (${switchDate}). Confirm that a sufficiently current INR is available and meets the applicable criterion at the time of transition.`
    : `INR measurement date: ${inrDate}. The responsible prescriber must confirm that this result is sufficiently current for the planned transition.`;

  if (!thresholdMet) {
    return { status: 'BLOCK_AND_CLINICIAN_REVIEW', severity: 'BLOCK', title: 'Warfarin transition INR threshold not met', message: `Entered INR: ${numericInr}. The US ${target} label transition criterion is an INR ${thresholdText}. The entered result does not meet that criterion.`, action: `Do not initiate the transition on the basis of this result. Reassess INR and the full clinical plan with the responsible prescriber. ${freshnessMessage}`, ruleCode: `US_WARFARIN_TO_${target.toUpperCase()}_INR_NOT_MET`, sources: [{ label: rule.source, url: rule.sourceUrl }] };
  }
  return { status: 'REVIEW_REQUIRED', severity: 'REVIEW', title: `US warfarin-to-${target} INR criterion met`, message: `Entered INR: ${numericInr} (measured ${inrDate}). This meets the US ${target} label's INR transition criterion (${thresholdText}). ${freshnessMessage}`, action: 'This is only the INR criterion. The responsible prescriber must verify indication, treatment phase, renal/hepatic function, bleeding risk, last warfarin dose and the full treatment timeline against current product information before authorising a transition. NOACare does not issue a start/stop order.', ruleCode: `US_WARFARIN_TO_${target.toUpperCase()}_INR_MET`, sources: [{ label: rule.source, url: rule.sourceUrl }] };
}

export default evaluateAnticoagulantSwitch;
