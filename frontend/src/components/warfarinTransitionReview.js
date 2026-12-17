// Compare clinician-entered plans against product-specific criteria.
const msPerHour = 3600000;
const hours = (from, to) => (to - from) / msPerHour;
const numeric = value => /^\d+(?:\.\d+)?$/.test(String(value ?? '').trim()) ? Number(value) : NaN;

export function reviewWarfarinTransition({ criterion, plan, start, last, crcl, reference, timestamp, hasClockChange }) {
  const { mode, id, label, url, region } = criterion;
  const result = (state, message, monitoring) => ({
    status: state === 'MET' ? 'REVIEW_REQUIRED' : state === 'NOT_MET' ? 'BLOCK_AND_CLINICIAN_REVIEW' : 'MANUAL_REVIEW_REQUIRED',
    severity: state === 'NOT_MET' ? 'BLOCK' : 'REVIEW',
    ruleCode: `${id}_${state}`,
    title: 'Warfarin transition criterion review',
    message, action: monitoring,
    sources: [{ label, url }], requiresClinicianApproval: true, automatedPrescribing: false, actionable: false
  });
  const hold = (reason) => result('HELD', reason, 'Verify the transition record and monitoring plan with the responsible clinician.');
  if (plan?.confirmed !== true || !reference || !start || !last || last > reference) {
    return hold('Verify the submitted plan and the last actual source administration.');
  }
  const stop = timestamp(plan.stopAt);
  const next = timestamp(plan.nextAt);
  const sample = timestamp(plan.inrAt);
  const bridge = timestamp(plan.bridgeAt);
  const inr = numeric(plan.inr);
  const comparable = (...dates) => dates.every(date => date &&
    date.getTimezoneOffset() === reference.getTimezoneOffset() && !hasClockChange(date, date));

  if (mode === 'warfarinRenal') {
    const renal = numeric(crcl);
    // The US label prints adjacent ranges that share the 30 and 50 endpoints.
    if (!Number.isFinite(renal) || (region === 'USA' && [30, 50].includes(renal))) {
      return hold('Verify current CrCl and the applicable label interval. The U.S. printed ranges share endpoints at 30 and 50 mL/min.');
    }
    if (renal < (region === 'EU' ? 30 : 15)) return hold('No supported renal transition interval is established for this product at the recorded CrCl.');
    if (!comparable(start, last, stop) || stop <= last || stop <= start || stop < reference) {
      return hold('Enter the proposed dabigatran discontinuation and warfarin start with a verified chronology.');
    }
    const days = renal >= 50 ? 3 : renal >= 30 ? 2 : 1;
    const followup = timestamp(plan.followupAt);
    if (!comparable(followup) || followup <= stop) return hold('Enter the planned post-discontinuation INR check.');
    const match = hours(start, stop) === days * 24 && hours(stop, followup) >= 48;
    return result(match ? 'MET' : 'NOT_MET',
      `The applicable overlap interval is ${days} day(s). Compare the entered overlap and post-stop INR timing with the label.`,
      'Dabigatran can elevate the INR. The INR better reflects warfarin after at least two days off dabigatran. The clinician must set any additional monitoring and confirm the complete plan.');
  }

  if (mode === 'warfarinBridge' && criterion.from.includes('Edoxaban') && plan.edoxabanOption === 'oral') {
    const current = /^(30|60)(?:\s*mg)?$/i.exec(String(plan.currentEdoxabanDose ?? '').trim());
    const overlapDose = numeric(plan.overlapDose);
    const overlapAt = timestamp(plan.overlapAt);
    if (!current || !Number.isFinite(overlapDose) || !comparable(overlapAt, start, last) ||
        plan.overlapOnceDaily !== true || typeof plan.monitoringVerified !== 'boolean' ||
        (region === 'EU' && typeof plan.vkaLoadingPlanned !== 'boolean')) {
      return hold('Verify the actual daily edoxaban dose, submitted once-daily overlap regimen, warfarin start and label-specific monitoring.');
    }
    const monitoring = region === 'EU'
      ? 'Verify at least three pre-dose INR measurements during the first 14 days of concomitant therapy. The EMA label addresses stopping at INR ≥2 and recommends discontinuation after 14 days with continued VKA titration.'
      : 'Verify INR at least weekly immediately before the daily edoxaban dose. Confirm with the clinician that INR ≥2 is stable before stopping edoxaban.';
    if (overlapDose !== Number(current[1]) / 2 || +overlapAt !== +start ||
        (region === 'EU' && plan.vkaLoadingPlanned)) {
      return result('NOT_MET', 'The entered dose, start alignment or loading plan does not meet the regional oral overlap criterion.', monitoring);
    }
    if (!plan.monitoringVerified) return hold(monitoring);
    if (!stop && !plan.stopAt) {
      return result('MET', 'The submitted initiation matches the oral overlap criterion. The cessation decision requires a separate review.', monitoring);
    }
    if (!comparable(stop, sample, next) || sample < start || sample <= last || sample >= next ||
        sample > reference || stop < reference || stop < sample || stop > next || !Number.isFinite(inr) || inr <= 0 ||
        (region === 'USA' && typeof plan.stableInr !== 'boolean')) {
      return hold('Verify the measured pre-dose INR, sample time, proposed omission, and clinician INR assessment.');
    }
    if (region === 'EU' && hours(start, stop) >= 14 * 24) return hold(monitoring);
    return result(inr >= 2 && (region === 'EU' || plan.stableInr) ? 'MET' : 'NOT_MET',
      'The entered pre-dose INR and proposed cessation were compared with the on-treatment label criterion.', monitoring);
  }

  const edoxabanBridge = criterion.from.includes('Edoxaban');
  const eliquisBridge = id === 'US_ELIQUIS_TO_VKA_BRIDGE';
  if (mode === 'warfarinBridge' && (edoxabanBridge || eliquisBridge) && plan.bridgeCheckpoint === 'cessation') {
    const followup = timestamp(plan.followupAt);
    const monitoring = eliquisBridge
      ? 'Initial INR values can reflect residual apixaban. Use the clinician-verified range and reliable sample, and continue clinician-managed warfarin and INR monitoring.'
      : 'Continue the clinician-managed VKA regimen after the parenteral anticoagulant stops. The responsible clinician must confirm INR stability and continued INR monitoring.';
    if (!comparable(start, last, next, bridge, sample, stop, followup) || next <= last ||
        start > reference || bridge > reference || sample <= start || sample <= bridge ||
        sample > reference || stop < reference || stop <= sample || followup <= stop ||
        !Number.isFinite(inr) || inr <= 0 || (edoxabanBridge && typeof plan.bridgeStableInr !== 'boolean') ||
        plan.bridgeMonitoringVerified !== true) {
      return hold('Verify the actual bridge and warfarin starts, measured post-start INR, proposed bridge cessation, and documented continued VKA monitoring.');
    }
    const minimumInr = numeric(plan.bridgeInrMinimum);
    const maximumInr = numeric(plan.bridgeInrMaximum);
    if (eliquisBridge && (!Number.isFinite(minimumInr) || minimumInr <= 0 ||
        !Number.isFinite(maximumInr) || maximumInr <= minimumInr || plan.bridgeInrReliable !== true)) {
      return hold('Enter the clinician-authorized INR range and confirm that the sample reliably reflects warfarin after considering apixaban interference.');
    }
    const inrMatches = eliquisBridge ? inr >= minimumInr && inr <= maximumInr : inr >= 2 && plan.bridgeStableInr;
    const match = +start === +next && +bridge === +next && inrMatches;
    return result(match ? 'MET' : 'NOT_MET',
      eliquisBridge
        ? 'The recorded bridge and warfarin starts were compared with the omitted apixaban dose time. The reliable INR was compared with the clinician-entered acceptable range.'
        : 'The recorded bridge and VKA starts were compared with the omitted edoxaban dose time, and the proposed bridge cessation was compared with the stable INR threshold of at least 2.',
      monitoring);
  }

  if (mode === 'warfarinBridge') {
    if (!comparable(start, last, next, bridge) || next <= last || next < reference) return hold('Verify the next omitted dose and the planned parenteral and warfarin start times.');
    const match = +start === +next && +bridge === +next;
    return result(match ? 'MET' : 'NOT_MET',
      'The label describes a parenteral anticoagulant and warfarin starting at the time the next source dose would have been due.',
      criterion.from.includes('Edoxaban')
        ? 'The parenteral option uses a stable INR of at least 2.0 as the bridge discontinuation criterion. The clinician must establish stability, select and dose the bridge and warfarin, and confirm monitoring.'
        : 'The responsible clinician must select and dose the bridge and determine its stop criterion and reliable INR monitoring. INR during the source transition may be affected.');
  }

  if (!comparable(start, last, next, sample, stop) || next <= last || sample <= last ||
      sample >= next || sample > reference || sample < start || stop < reference || stop < sample || stop > next ||
      (mode === 'warfarinEliquis' && last < start)) {
    return hold('Verify the overlap history, recorded pre-dose INR and a proposed cessation after the result and by the next scheduled dose.');
  }
  if (!Number.isFinite(inr) || inr <= 0) return hold('Enter the measured INR associated with the recorded collection time.');
  if (mode === 'warfarinEliquis') {
    const match = hours(start, sample) >= 48 && inr >= 2;
    return result(match ? 'MET' : 'NOT_MET', 'The check requires at least two days of coadministration before the pre-dose INR, and an INR of at least 2.',
      'Review continued anticoagulation, warfarin dosing, other medicines and follow-up monitoring with the treating clinician.');
  }
  const followup = timestamp(plan.followupAt);
  if (!comparable(followup) || followup <= stop) return hold('Enter the proposed post-stop INR collection time.');
  const match = hours(last, sample) >= 24 && inr >= 2 && hours(last, followup) >= 24;
  return result(match ? 'MET' : 'NOT_MET', 'Compare the pre-dose INR of at least 2 against the minimum 24 hours since the last rivaroxaban dose, and verify the repeat INR timing.',
    'Rivaroxaban can contribute to INR elevation. Review concurrent therapy and INR-guided warfarin dosing with the responsible clinician.');
}
