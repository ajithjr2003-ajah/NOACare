import { indiaCivilDate, indiaClinicalTimestamp } from './indiaSwitchClock.mjs';
import { reviewWarfarinTransition } from './warfarinTransitionReview.js';
import { canonicalSwitchAgent, getAdditionalSwitchCriterion, isIndiaFondaparinuxCriterion, isIndiaAfogatranCriterion, isIndiaOralGuidanceCriterion, isIndiaExpertGuidanceCriterion, isIndiaUfhGuidanceCriterion, isIndiaAfogatranFondaCriterion, isIndiaSupexaCriterion, isIndiaSupexaVteCriterion, isIndiaSupexaFondaCriterion } from './switchingLabelCriteria.js';

/*
 * NOACare - Anticoagulant Switching Review Engine
 * Version: 2.0.1
 *
 * CONFIGURED SCOPE:
 * - Adults aged 18 years and older.
 * - US-label warfarin-to-NOAC INR criteria and verified EU Lixiana warfarin conversion.
 *
 * NOT CONFIGURED:
 * - Other EU and India patient-specific switching pathways.
 * - Other anticoagulant drug pairs.
 *
 * SAFETY LIMITATIONS:
 * - No automatic dose generation.
 * - No automatic stop/start instructions.
 * - No bridging regimen.
 * - No calculated switching time.
 * - Meeting an INR criterion does not authorise switching.
 * - The responsible prescriber must verify the full clinical context.
 *
 * Optional "now" parameter:
 * - Used for deterministic software regression tests.
 * - Omit during normal application use.
 */

// ============================================================
// 1. US WARFARIN-TO-NOAC INR CRITERIA
// ============================================================

const US_WARFARIN_TO_NOAC = Object.freeze({
  Apixaban: Object.freeze({
    threshold: 2.0,
    comparison: '<',
    source:
      'FDA Eliquis prescribing information (June 2026), section 2.5',
    sourceUrl:
      'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf#page=6'
  }),

  Dabigatran: Object.freeze({
    threshold: 2.0,
    comparison: '<',
    source:
      'US Pradaxa capsule prescribing information, section 2.6',
    sourceUrl:
      'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9'
  }),

  Rivaroxaban: Object.freeze({
    threshold: 3.0,
    comparison: '<',
    source:
      'US rivaroxaban prescribing information, section 2.3',
    sourceUrl:
      'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610'
  }),

  Edoxaban: Object.freeze({
    threshold: 2.5,
    comparison: '<=',
    source:
      'US edoxaban (Savaysa) prescribing information, section 2.4',
    sourceUrl:
      'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66'
  })
});


// ============================================================
// 2. NORMALISATION HELPERS
// ============================================================

const normalize = (value) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

const normalizeDrug = (value) => {
  const drug = normalize(value);

  const aliases = {
    warfarin: 'Warfarin',
    coumadin: 'Warfarin',

    apixaban: 'Apixaban',
    eliquis: 'Apixaban',

    dabigatran: 'Dabigatran',
    'dabigatran etexilate': 'Dabigatran',
    pradaxa: 'Dabigatran',

    rivaroxaban: 'Rivaroxaban',
    xarelto: 'Rivaroxaban',

    edoxaban: 'Edoxaban',
    savaysa: 'Edoxaban',
    lixiana: 'Edoxaban'
  };

  return Object.hasOwn(aliases, drug) ? aliases[drug] : typeof value === 'string' ? value.trim() : '';
};

const isUsRegion = (region) =>
  [
    'us',
    'usa',
    'united states',
    'united states of america'
  ].includes(normalize(region));


// ============================================================
// 3. STANDARD RESPONSE HELPERS
// ============================================================

const manualReview = (
  title,
  message,
  action = ''
) => ({
  status: 'MANUAL_REVIEW_REQUIRED',
  severity: 'REVIEW',
  title,
  message,
  action,
  ruleCode: 'SWITCHING_MANUAL_REVIEW',
  sources: []
});

const blockingReview = (
  title,
  message,
  action,
  ruleCode
) => ({
  status: 'BLOCK_AND_CLINICIAN_REVIEW',
  severity: 'BLOCK',
  title,
  message,
  action,
  ruleCode,
  sources: []
});


// ============================================================
// 4. STRICT DATE VALIDATION
// ============================================================

// A per-evaluation clock keeps India independent of browser/server TZ.
function createSwitchEvaluator(india) {
const parseDate = (value) => {
  if (india) return indiaClinicalTimestamp(value);
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return null;
  }

  const [year, month, day] = value.split('-').map(Number);

  const parsed = new Date(0);

  parsed.setHours(0, 0, 0, 0);
  parsed.setFullYear(year, month - 1, day);

  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }

  return parsed;
};


// ============================================================
// 5. STRICT DATE-TIME VALIDATION
// ============================================================

const combineDateTime = (dateValue, timeValue) => {
  if (india) return typeof timeValue === 'string' ? indiaClinicalTimestamp(dateValue, timeValue) : null;
  const parsedDate = parseDate(dateValue);

  if (!parsedDate) {
    return null;
  }

  if (
    typeof timeValue !== 'string' ||
    !/^\d{2}:\d{2}$/.test(timeValue)
  ) {
    return null;
  }

  const [hours, minutes] = timeValue.split(':').map(Number);

  if (hours > 23 || minutes > 59) {
    return null;
  }

  const result = new Date(parsedDate);

  result.setHours(hours, minutes, 0, 0);

  if (result.getHours() !== hours || result.getMinutes() !== minutes) return null;

  // Date picks an occurrence silently when a rollback repeats a local time.
  // Nearby UTC offsets provide the alternative instant, including half-hour shifts.
  const instant = result.getTime();
  const offset = result.getTimezoneOffset();
  const dayMs = 24 * 60 * 60 * 1000;
  for (const distance of [-dayMs, dayMs]) {
    const otherOffset = new Date(instant + distance).getTimezoneOffset();
    if (offset === otherOffset) continue;
    const other = new Date(instant + (otherOffset - offset) * 60 * 1000);
    if (other.getFullYear() === result.getFullYear() && other.getMonth() === result.getMonth() &&
        other.getDate() === result.getDate() && other.getHours() === hours && other.getMinutes() === minutes) {
      return null;
    }
  }
  return result;
};


// ============================================================
// 6. REFERENCE CLOCK
// ============================================================

const resolveReferenceNow = (nowInput) => {
  if (
    nowInput === undefined ||
    nowInput === null ||
    nowInput === ''
  ) {
    return new Date();
  }

  if (nowInput instanceof Date || typeof nowInput === 'number') {
    const parsed = new Date(nowInput);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }
  if (typeof nowInput !== 'string') return null;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::([0-5]\d)(?:\.(\d{1,3}))?)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?$/.exec(nowInput);
  if (!match) return null;
  const [, date, time, seconds, fractional, offset] = match;
  if (offset) {
    const utcWallClock = new Date(`${date}T${time}:${seconds ?? '00'}Z`);
    if (!Number.isFinite(utcWallClock.getTime()) || utcWallClock.toISOString().slice(0, 16) !== `${date}T${time}`) return null;
    return new Date(nowInput);
  }
  const local = combineDateTime(date, time);
  if (local && india) local.setTime(local.getTime() + Number(seconds ?? 0) * 1000 + Number((fractional ?? '').padEnd(3, '0')));
  else if (local) local.setSeconds(Number(seconds ?? 0), Number((fractional ?? '').padEnd(3, '0')));
  return local;
};


// ============================================================
// 7. MAIN SWITCHING EVALUATOR
// ============================================================

// A local wall-clock value is ambiguous near a daylight-saving change.
function hasClockChange(first, second) {
  if (india) return false;
  const margin = 4 * 60 * 60 * 1000;
  return new Date(Math.min(first, second) - margin).getTimezoneOffset() !==
    new Date(Math.max(first, second) + margin).getTimezoneOffset();
}

// Compare a submitted plan with the labelled interval. Never output a start time.
function evaluateLixianaUfhInterval({ stopConfirmed, lastDoseDate, lastDoseTime, switchDate, switchTime, now, followUpDate, followUpTime }) {
  const stopped = combineDateTime(lastDoseDate, lastDoseTime);
  const planned = combineDateTime(switchDate, switchTime);
  const reference = resolveReferenceNow(now);
  if (stopConfirmed !== true || !stopped || !planned || !reference ||
      stopped > reference || planned < reference || planned < stopped) {
    return manualReview('UFH infusion timeline requires verification',
      'Confirm permanent cessation of the continuous IV UFH infusion and enter the actual stop and planned transition timestamps.',
      'Resolve missing or conflicting times with the prescriber.');
  }
  const minutes = (planned - stopped) / 60000;
  if (hasClockChange(stopped, planned)) {
    return manualReview('Clock change requires timeline review',
      'The local clock changes near these times. Confirm the interval using documented timestamps with UTC offsets.',
      'Obtain clinician review of the medication administration record.');
  }
  const met = minutes === 240;
  const followUp = combineDateTime(followUpDate, followUpTime);
  return {
    status: met ? 'REVIEW_REQUIRED' : 'BLOCK_AND_CLINICIAN_REVIEW',
    severity: met ? 'REVIEW' : 'BLOCK',
    followUpChronologyVerified: Boolean(followUp && followUp > planned && !hasClockChange(followUp, followUp)),
    ruleCode: met ? 'EU_LIXIANA_UFH_INTERVAL_MET' : 'EU_LIXIANA_UFH_INTERVAL_NOT_MET',
    title: met ? 'Entered plan matches the labelled interval' : 'Entered plan differs from the labelled interval',
    message: `Recorded stop to planned transition: ${minutes} minutes. The EU Lixiana label specifies four hours after cessation of continuous intravenous UFH.`,
    action: 'Confirm cessation, absence of unintended overlap, renal/hepatic function, applicable VTE lead-in and monitoring with the responsible prescriber.',
    sources: [{
      label: 'EMA Lixiana SmPC section 4.2, Table 2',
      url: 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=4'
    }],
    actionable: false,
    automatedPrescribing: false,
    requiresClinicianApproval: true
  };
}

function evaluateScheduledSourceDose({ confirmedSchedule, nextDoseDate, nextDoseTime, lastDoseDate, lastDoseTime, switchDate, switchTime, now, criterion, followUpDate, followUpTime, crcl, sourceRenalReviewRequired = false }) {
  const last = combineDateTime(lastDoseDate, lastDoseTime);
  const next = combineDateTime(nextDoseDate, nextDoseTime);
  const planned = combineDateTime(switchDate, switchTime);
  const reference = resolveReferenceNow(now);
  if (confirmedSchedule !== true || !last || !next || !planned || !reference ||
      last > reference || next <= last || next < reference || planned < reference) {
    return manualReview('Scheduled-dose transition requires verification',
      'Verify the last administration, the upcoming source dose in the administration record and its planned omission.',
      'Resolve chronology, route or overlap concerns with the prescriber.');
  }
  if (hasClockChange(last, next) || hasClockChange(next, planned)) {
    return manualReview('Clock change requires schedule review',
      'Confirm the proposed and scheduled times using documented timestamps with UTC offsets.',
      'Obtain clinician review of the administration record.');
  }
  const before = (next - planned) / 60000;
  const met = planned > last && (criterion?.mode === 'next120' ? before >= 0 && before <= 120 : before === 0);
  const followUp = combineDateTime(followUpDate, followUpTime);
  const prefix = criterion?.id || 'EU_LIXIANA_NEXT_DOSE';
  const fondaparinux = prefix === 'EU_FONDAPARINUX_TO_LIXIANA';
  const sourceCrcl = typeof crcl === 'number' || (typeof crcl === 'string' && /^\d+(?:\.\d+)?$/.test(crcl.trim()))
    ? Number(crcl) : NaN;
  const standardPradaxaSource = prefix === 'US_TO_XARELTO_NEXT' && sourceRenalReviewRequired;
  const sourceRenalCriterionVerified = Number.isFinite(sourceCrcl) && (standardPradaxaSource ? sourceCrcl > 30 : sourceCrcl >= 30);
  return {
    status: met ? 'REVIEW_REQUIRED' : 'BLOCK_AND_CLINICIAN_REVIEW',
    severity: met ? 'REVIEW' : 'BLOCK',
    followUpChronologyVerified: Boolean(followUp && followUp > planned && !hasClockChange(followUp, followUp)),
    sourceIntervalMinutes: (next - last) / 60000,
    ...(fondaparinux || sourceRenalReviewRequired ? { sourceRenalCriterionVerified } : {}),
    ruleCode: `${prefix}_${met ? 'MET' : 'NOT_MET'}`,
    title: met ? 'Entered plan matches the scheduled-dose criterion' : 'Entered plan differs from the scheduled-dose criterion',
    message: criterion?.mode === 'next120'
      ? `The label window is 0–120 minutes before the confirmed scheduled source dose. The submitted plan is ${before} minutes before it.`
      : 'The label criterion is equality with the previous anticoagulant’s verified next scheduled dose.',
    action: 'Confirm the source dose will be omitted, verify absence of overlap, VTE lead-in where applicable, renal/hepatic status and monitoring.',
    sources: criterion ? [{ label: criterion.label, url: criterion.url }, ...(standardPradaxaSource ? [{
      label: 'FDA Pradaxa prescribing information §2.2, adult NVAF dosing',
      url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9'
    }] : []), ...(fondaparinux ? [{
      label: 'EMA Arixtra treatment SmPC, sections 4.2–4.4',
      url: 'https://www.ema.europa.eu/en/documents/product-information/arixtra-epar-product-information_en.pdf#page=43'
    }] : [])] : [{ label: 'EMA Lixiana SmPC section 4.2, Table 2',
      url: 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=4' }],
    actionable: false, automatedPrescribing: false, requiresClinicianApproval: true
  };
}

function evaluateRecordedInterval({ criterion, confirmed, lastDoseDate, lastDoseTime, switchDate, switchTime, now, crcl, followUpDate, followUpTime }) {
  const last = combineDateTime(lastDoseDate, lastDoseTime);
  const planned = combineDateTime(switchDate, switchTime);
  const reference = resolveReferenceNow(now);
  const renal = (typeof crcl === 'number' || (typeof crcl === 'string' && /^\d+(\.\d+)?$/.test(crcl.trim()))) ? Number(crcl) : NaN;
  const renalNeeded = criterion.mode === 'renalMinimum';
  if (criterion.id === 'EU_PRADAXA_PARENTERAL' && (!Number.isFinite(renal) || renal < 30)) {
    return {
      ...manualReview('EU Pradaxa transition requires renal review',
        'Confirm current Cockcroft–Gault clearance. Severe renal impairment is outside the eligible adult EU Pradaxa treatment scope.',
        'Have the responsible prescriber assess residual exposure, bleeding and target anticoagulant timing before using a standard interval.'),
      sources: [{ label: 'EMA Pradaxa SmPC sections 4.2 and 4.3', url: criterion.url }],
      actionable: false, automatedPrescribing: false, requiresClinicianApproval: true
    };
  }
  const plannedStop = criterion.mode === 'stop0';
  if (confirmed !== true || !last || !planned || !reference || (plannedStop ? last < reference : last > reference) || planned < reference ||
      (!plannedStop && planned < last) || hasClockChange(last, planned) || (renalNeeded && (!Number.isFinite(renal) || renal <= 0))) {
    return manualReview('Recorded transition interval requires review',
      'Confirm the recorded dose or documented infusion cessation plan and the required current renal information.',
      'Resolve missing or ambiguous dates or renal measurements before relying on the criterion.');
  }
  const required = renalNeeded ? (renal < 30 ? 1440 : 720) :
    criterion.mode === 'minimum720' ? 720 : criterion.mode === 'stop240' ? 240 : 0;
  const minutes = (planned - last) / 60000;
  const minimum = renalNeeded || criterion.mode === 'minimum720';
  const met = criterion.mode === 'stop120' ? minutes >= 0 && minutes <= 120 : minimum ? minutes >= required : minutes === required;
  const followUp = combineDateTime(followUpDate, followUpTime);
  return {
    status: met ? 'REVIEW_REQUIRED' : 'BLOCK_AND_CLINICIAN_REVIEW',
    severity: met ? 'REVIEW' : 'BLOCK',
    followUpChronologyVerified: Boolean(followUp && followUp > planned && !hasClockChange(followUp, followUp)),
    ruleCode: `${criterion.id}_${met ? 'MET' : 'NOT_MET'}`,
    title: criterion.mode === 'stop120' ? (met ? 'Submitted interval matches expert guidance' : 'Submitted interval differs from expert guidance') : met ? 'Submitted interval meets the label criterion' : 'Submitted interval differs from the label criterion',
    message: criterion.mode === 'stop120' ? `Entered interval: ${minutes} minutes. Expert guidance comparison window: 0–120 minutes after documented cessation.` : `Entered interval: ${minutes} minutes. Applicable label interval: ${minimum ? 'at least ' : ''}${required} minutes.`,
    action: 'Verify cessation, uninterrupted appropriate anticoagulant coverage, absence of unintended overlap, eligibility, and monitoring with the prescriber.',
    sources: [{ label: criterion.label, url: criterion.url }],
    actionable: false, automatedPrescribing: false, requiresClinicianApproval: true
  };
}

function evaluateSwitchCriterion({
  currentAnticoagulant,
  newAnticoagulant,
  region,
  indication,
  sourceProfile,
  ufhInfusionStopConfirmed, confirmedLastSourceDose, crcl,
  confirmedSourceSchedule, nextDoseDate, nextDoseTime, warfarinPlan, indiaPlanContext,
  age,
  inr,
  inrDate,
  inrTime, followUpDate, followUpTime,
  lastDoseDate,
  lastDoseTime,
  switchDate,
  switchTime,
  today,
  now
} = {}) {

  // ----------------------------------------------------------
  // A. Validate drug selections
  // ----------------------------------------------------------

  const current = canonicalSwitchAgent(normalizeDrug(currentAnticoagulant));
  const target = canonicalSwitchAgent(normalizeDrug(newAnticoagulant));

  if (
    !current ||
    normalize(current) === 'none' ||
    !target ||
    normalize(target) === 'none'
  ) {
    return manualReview(
      'Switching information incomplete',
      'Select both the current anticoagulant and the intended new anticoagulant.',
      'Complete the missing selections before interpreting a transition pathway.'
    );
  }


  // ----------------------------------------------------------
  // B. Prevent same-drug selection
  // ----------------------------------------------------------

  if (normalize(current) === normalize(target)) {
    return blockingReview(
      'Invalid switching selection',
      'The current and intended new anticoagulants are the same.',
      'Correct the drug selections. No transition assessment can be made.',
      'SWITCHING_SAME_DRUG'
    );
  }


  // ----------------------------------------------------------
  // C. Adult-only assessment
  // ----------------------------------------------------------

  const numericAge = typeof age === 'number' ? age :
    typeof age === 'string' && /^\d+(?:\.\d+)?$/.test(age.trim()) ? Number(age) : NaN;
  if (!Number.isFinite(numericAge) || numericAge < 18) {
    return manualReview(
      'Adult switching assessment unavailable',
      'This NOACare release is intended for adults aged 18 years and older. Age is missing or below 18.',
      'Do not use adult transition pathways. Refer for specialist assessment.'
    );
  }


  // ----------------------------------------------------------
  // D. Region restriction
  // ----------------------------------------------------------

  // Product-label documentary criteria only; never calculate a transition time.
  if (indication != null && typeof indication !== 'string') {
    return manualReview('Invalid indication', 'A scalar clinical indication is required.', 'Verify the recorded indication.');
  }
  if (typeof region !== 'string') {
    return manualReview('Invalid region', 'A scalar prescribing region is required.', 'Verify the recorded region.');
  }
  const labelRegion = normalizeRegionKey(region);
  const labelIndication = ['nvaf', 'dvt', 'pe', 'vte', 'dvt/pe'].includes(normalize(indication));
  const addedCriterion = getAdditionalSwitchCriterion(labelRegion, current, target);
  const additionalVerified = addedCriterion && labelIndication &&
    (!(isIndiaAfogatranCriterion(addedCriterion) || isIndiaSupexaCriterion(addedCriterion)) || normalize(indication) === 'nvaf' || (isIndiaSupexaVteCriterion(addedCriterion) && ['dvt','pe'].includes(normalize(indication)))) &&
    (addedCriterion.id !== 'IN_VKA_TO_RIVAXA_VTE_INR' || normalize(indication) !== 'nvaf') &&
    sourceProfile?.profileId === addedCriterion.id &&
    sourceProfile.status === (addedCriterion.mode === 'inr' ? 'EVIDENCE_PROFILE_MATCHED_INR_CRITERION_ONLY' : 'EVIDENCE_PROFILE_MATCHED_TIMING_CRITERION_ONLY') &&
    sourceProfile.evidenceReady === true && sourceProfile.actionable === false &&
    sourceProfile.clinicianReviewRequired === true && sourceProfile.region === labelRegion &&
    sourceProfile.currentAnticoagulant === current && sourceProfile.newAnticoagulant === target &&
    normalize(sourceProfile.indication) === normalize(indication) &&
    addedCriterion.product.strengths.includes(sourceProfile.strengthMg);
  // Remaining IV-to-oral direction: expert guidance, never label clearance.
  if (isIndiaUfhGuidanceCriterion(addedCriterion)) {
    const sources = [{label:addedCriterion.label,url:addedCriterion.url},{label:'Pfizer India Eliquis §4.2 p.3 (general parenteral switching; no specific continuous infusion interval)',url:'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=3'}];
    const partial = {actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'PARTIAL_OR_HELD',evidenceKind:'INDIAN_EXPERT_GUIDANCE',sources};
    const ctx=indiaPlanContext;
    const renal=typeof crcl==='number'||(typeof crcl==='string'&&/^\d+(?:\.\d+)?$/.test(crcl.trim()))?Number(crcl):NaN;
    const held=()=>({...manualReview('IV UFH transition requires review','Confirm the actual continuous IV UFH cessation, infusion rate, both products and full clinical plan with the prescriber. This limited expert comparison requires adult NVAF, age below 75, stable CrCl above 80 through 120, absence of renal replacement and explicitly negative bleeding findings.','No dose or transition order.'),...partial});
    if (!additionalVerified || sourceProfile?.evidenceKind!=='INDIAN_EXPERT_GUIDANCE' || normalize(indication)!=='nvaf' || numericAge>=75 || !Number.isFinite(renal)||renal<=80||renal>120||ctx?.renalFunctionStability!=='STABLE'||ctx?.renalReplacementStatus!=='NONE'||ctx?.activeBleeding!=='No'||ctx?.activeMajorBleeding!=='No'||ufhInfusionStopConfirmed!==true||ctx?.currentFrequency!=='Continuous infusion'||typeof ctx?.currentDose!=='string'||!/^([1-9]\d*(?:\.\d+)?)\s+units\/(?:hour|hr)$/i.test(ctx.currentDose.trim())) return held();
    const result=evaluateRecordedInterval({criterion:addedCriterion,confirmed:ufhInfusionStopConfirmed,lastDoseDate,lastDoseTime,switchDate,switchTime,now,crcl,followUpDate,followUpTime});
    return {...result,...partial,action:'Expert-guidance timing comparison only. Confirm the actual source infusion cessation and no restart, both products, renal/hepatic status, interactions and target eligibility with the prescriber. No numerical target dose or start/stop order.'};
  }
  // Expert guidance is not a product label. Only compare a submitted routine NVAF plan;
  // never infer the intended start time, choose a regimen or treat a match as clearance.
  if (isIndiaOralGuidanceCriterion(addedCriterion)) {
    const sources = [{label:addedCriterion.label,url:addedCriterion.url}, {label:'EHRA 2015 Practical Guide §4, oral-to-oral switching and residual exposure',url:'https://academic.oup.com/europace/article/17/10/1467/2467018'}];
    const partial = {actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,assessmentCompleteness:'PARTIAL_OR_HELD',evidenceKind:'INDIAN_EXPERT_GUIDANCE',sources};
    const held = message => ({...manualReview('Indian expert-guidance comparison held',message,'Verify both products, local protocol and individual residual exposure with the prescriber. No dose or transition order.'),...partial});
    const scalar = v => ['number','string'].includes(typeof v) && /^\d+(?:\.\d+)?$/.test(String(v).trim()) ? Number(v) : NaN;
    const renal = scalar(crcl), ctx = indiaPlanContext;
    if (!additionalVerified || sourceProfile?.evidenceKind !== 'INDIAN_EXPERT_GUIDANCE' || normalize(indication) !== 'nvaf' || numericAge >= 75 || !Number.isFinite(renal) || renal <= 80 || renal > 120 || ctx?.renalFunctionStability !== 'STABLE' || ctx?.renalReplacementStatus !== 'NONE' || ctx?.activeMajorBleeding !== 'No' || ctx?.activeBleeding !== 'No') return held('This conservative comparison requires verified adult NVAF, age below 75, stable current Cockcroft–Gault clearance above 80 through 120, absence of renal replacement and explicitly negative bleeding findings. These are software scope limits, not contraindications.');
    if (ctx?.oralGuidanceConfirmed !== true) return held('Confirm the documented outgoing regimen, exact incoming product and applicable local protocol, and clinician review of residual exposure, adherence, hepatic function, interactions and absence of intended overlap.');
    const frequency = current === 'Rivaroxaban' ? 'Once daily' : 'Twice daily';
    const doseMatch = typeof ctx.currentDose === 'string' ? /^(\d+(?:\.\d+)?)\s*mg$/i.exec(ctx.currentDose.trim()) : null;
    if (!doseMatch || Number(doseMatch[1]) !== sourceProfile.strengthMg || ctx.currentFrequency !== frequency) return held('The recorded oral dose and frequency must agree with the verified outgoing single-unit presentation and routine NVAF schedule.');
    const result = evaluateScheduledSourceDose({confirmedSchedule:confirmedSourceSchedule,nextDoseDate,nextDoseTime,lastDoseDate,lastDoseTime,switchDate,switchTime,now,criterion:addedCriterion,followUpDate,followUpTime,crcl});
    if (result.sourceIntervalMinutes !== (current === 'Rivaroxaban' ? 1440 : 720)) return held('Verify the actual administration record and next omitted dose; the documented interval must match the recorded routine source schedule.');
    return {...result,...partial,title:result.status==='REVIEW_REQUIRED'?'Submitted time matches Indian expert guidance':'Submitted time differs from Indian expert guidance',message:'Comparison against the documented next source administration, not product-label clearance. Residual drug exposure can require a different interval.',action:'Prescriber must verify both exact products, eligibility, residual exposure, cessation and monitoring. No numerical target dose, start or stop order is generated.'};
  }
  // Compare a clinician-entered plan only; no fondaparinux product eligibility established.
  if (isIndiaFondaparinuxCriterion(addedCriterion)) {
    const held = (title, message) => ({...manualReview(title, message, 'Verify the actual fondaparinux product and renal function with the responsible clinician. No regimen or start time is calculated.'), actionable:false, automatedPrescribing:false, requiresClinicianApproval:true,
      sources:[{label:addedCriterion.label,url:addedCriterion.url}]});
    if (!['dvt','pe'].includes(normalize(indication)) || !additionalVerified || numericAge > 120) {
      return held('Fondaparinux transition evidence incomplete', 'Verify the exact NOAC product, current source revision and adult DVT/PE indication. This pathway is not an NVAF or LVT regimen.');
    }
    const renal = typeof crcl === 'number' || (typeof crcl === 'string' && /^\d+(?:\.\d+)?$/.test(crcl.trim())) ? Number(crcl) : NaN;
    // Conservative scope guard, not a fondaparinux eligibility or dose rule.
    if (!Number.isFinite(renal) || renal < 30 || renal > 250) {
      return held('Fondaparinux renal review required', 'A valid current Cockcroft–Gault result within the scoped comparison range is required; renal impairment or uncertain clearance requires specialist review.');
    }
    const result = evaluateScheduledSourceDose({confirmedSchedule:confirmedSourceSchedule,nextDoseDate,nextDoseTime,lastDoseDate,lastDoseTime,switchDate,switchTime,now,criterion:addedCriterion,followUpDate,followUpTime,crcl,sourceRenalReviewRequired:true});
    const allowedIntervals = current === 'Fondaparinux' ? [1440] : current === 'Apixaban' ? [720] : [720,1440];
    if (result.status === 'REVIEW_REQUIRED' && !allowedIntervals.includes(result.sourceIntervalMinutes)) {
      return held('Source administration schedule requires review', 'The documented last and next scheduled administrations do not match the scoped source schedule. Confirm the actual regimen and treatment phase.');
    }
    return {...result,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true,
      assessmentCompleteness:'PARTIAL_OR_HELD',
      action: 'Timing comparison only. Confirm actual fondaparinux product, source and target indication, current renal stability, treatment phase, planned omission, bleeding risk and monitoring. No automatic dose or start/stop order.',
      sources:[{label:addedCriterion.label,url:addedCriterion.url}, {label:'Supplied Switching To and From Various Anticoagulants, pp. 1, 3–4 (historical supporting chart; local adoption not independently verified)'}]};
  }
  // AFOGATRAN adult NVAF label comparisons only. Never imply eligibility or authorize a regimen.
  const afogatran = isIndiaAfogatranCriterion(addedCriterion);
  const partialAfogatran = {actionable:false, automatedPrescribing:false, requiresClinicianApproval:true, assessmentCompleteness:'PARTIAL_OR_HELD'};
  if (afogatran && additionalVerified) {
    const renal = typeof crcl === 'number' || (typeof crcl === 'string' && /^\d+(?:\.\d+)?$/.test(crcl.trim())) ? Number(crcl) : NaN;
    if (normalize(indication) !== 'nvaf' || numericAge > 120 || !Number.isFinite(renal) || renal < 30 || renal > 250) {
      return {...manualReview('AFOGATRAN transition requires review', 'This comparison requires adult NVAF and documented current Cockcroft–Gault clearance in the scoped range.', 'Verify exact product, renal stability, indication and full clinical plan. No transition order is generated.'), ...partialAfogatran, sources:[{label:addedCriterion.label,url:addedCriterion.url}]};
    }
    if (isIndiaAfogatranFondaCriterion(addedCriterion)) {
      const ctx=indiaPlanContext;
      const fromFonda=current==='Fondaparinux';
      const doseMatch=typeof ctx?.currentDose==='string'?/^(\d+(?:\.\d+)?)\s*mg$/i.exec(ctx.currentDose.trim()):null;
      const held=()=>({...manualReview('Fondaparinux/AFOGATRAN comparison held','Verify the actual subcutaneous fondaparinux product, its independent indication and regimen, current renal stability and no planned overlap. Only clinician-directed temporary anticoagulation in adult NVAF is assessed; no fondaparinux AF indication is inferred.','No numerical dose, start or stop order.'),...partialAfogatran,sources:[{label:addedCriterion.label,url:addedCriterion.url}]});
      if(numericAge>=75||renal<=50||renal>120||ctx?.renalFunctionStability!=='STABLE'||ctx?.renalReplacementStatus!=='NONE'||ctx?.activeBleeding!=='No'||ctx?.activeMajorBleeding!=='No'||!doseMatch||!(Number(doseMatch[1])>0)||ctx?.currentFrequency!==(fromFonda?'Once daily':'Twice daily')||(!fromFonda&&Number(doseMatch[1])!==sourceProfile.strengthMg))return held();
      const timeline={lastDoseDate,lastDoseTime,switchDate,switchTime,now,criterion:addedCriterion,followUpDate,followUpTime,crcl};
      const result=fromFonda?evaluateScheduledSourceDose({...timeline,confirmedSchedule:confirmedSourceSchedule,nextDoseDate,nextDoseTime,sourceRenalReviewRequired:true}):evaluateRecordedInterval({...timeline,confirmed:confirmedLastSourceDose});
      if(fromFonda&&result.sourceIntervalMinutes!==1440)return held();
      return {...result,...partialAfogatran,action:'Parenteral-class comparison only; not fondaparinux product authorization. Confirm both products, independently appropriate indications, cessation, residual exposure, renal/hepatic status, interactions and monitoring with the prescriber. No numerical dose or start/stop order.'};
    }
    if (addedCriterion.mode === 'inr' && !combineDateTime(inrDate, inrTime)) {
      return {...manualReview('INR timestamp required','Enter the actual INR measurement date and time.','Verify the current INR and administration record with the prescriber.'),...partialAfogatran,sources:[{label:addedCriterion.label,url:addedCriterion.url}]};
    }
    if (addedCriterion.mode === 'warfarinRenal') {
      if (indiaPlanContext?.renalFunctionStability!=='STABLE' || indiaPlanContext?.renalReplacementStatus!=='NONE') return {...manualReview('AFOGATRAN VKA transition requires renal verification','Verify stable current renal function and absence of renal replacement therapy.','Complete the clinician-submitted plan; no transition order.'),...partialAfogatran,sources:[{label:addedCriterion.label,url:addedCriterion.url}]};
      const result = reviewWarfarinTransition({criterion: addedCriterion, plan: warfarinPlan, crcl: renal, reference: resolveReferenceNow(now), start: combineDateTime(switchDate,switchTime), last: combineDateTime(lastDoseDate,lastDoseTime), hasClockChange,
        timestamp: value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? combineDateTime(...value.split('T')) : null});
      return {...result,...partialAfogatran,action:result.action+' Partial comparison only; no warfarin or dabigatran prescription or stop order.'};
    }
    if (addedCriterion.mode !== 'inr') {
      const timeline = {lastDoseDate,lastDoseTime,switchDate,switchTime,now,criterion:addedCriterion,followUpDate,followUpTime,crcl};
      const result = addedCriterion.mode === 'next120'
        ? evaluateScheduledSourceDose({...timeline,confirmedSchedule:confirmedSourceSchedule,nextDoseDate,nextDoseTime,sourceRenalReviewRequired:true})
        : evaluateRecordedInterval({...timeline,confirmed:addedCriterion.mode === 'stop0' ? ufhInfusionStopConfirmed : confirmedLastSourceDose});
      if (addedCriterion.mode === 'next120' && result.status === 'REVIEW_REQUIRED' && ![720,1440].includes(result.sourceIntervalMinutes)) {
        return {...manualReview('Source administration schedule requires review','Verify the documented LMWH treatment schedule and actual administration.','No transition order is generated.'),...partialAfogatran,sources:[{label:addedCriterion.label,url:addedCriterion.url}]};
      }
      return {...result,...partialAfogatran,action:'Submitted timing comparison only. Verify actual product, parenteral route and regimen, renal stability, bleeding, omission or cessation, and target eligibility with the prescriber. No dose or start/stop order.'};
    }
  }
  const supexa = isIndiaSupexaCriterion(addedCriterion);
  if (supexa) {
    const held = (message) => ({...manualReview('Supexa OD transition requires review', message, 'Verify current product, clinical eligibility, renal stability, complete administration record and target regimen. No order is generated.'), ...partialAfogatran, sources:[{label:addedCriterion.label,url:addedCriterion.url}]});
    const renal = typeof crcl === 'number' || (typeof crcl === 'string' && /^\d+(?:\.\d+)?$/.test(crcl.trim())) ? Number(crcl) : NaN;
    const vte = ['dvt','pe'].includes(normalize(indication));
    if (!additionalVerified || (isIndiaSupexaFondaCriterion(addedCriterion) && !vte) || numericAge >= 80 || !Number.isFinite(renal) || renal <= 50 || renal > 80) return held('Verify the scoped adult indication, exact Supexa OD 30/60 mg presentation, age below 80 and current Cockcroft–Gault clearance above 50 through 80. These are conservative comparison scope limits, not contraindications.');
    if (vte) {
      const ctx=indiaPlanContext;
      const scalar=v=>['number','string'].includes(typeof v)&&/^\d+(?:\.\d+)?$/.test(String(v).trim())?Number(v):NaN;
      const days=scalar(ctx?.initialParenteralDays), sbp=scalar(ctx?.sbp), hr=scalar(ctx?.heartRate), oxygen=scalar(ctx?.oxygenSaturation), currentSbp=scalar(ctx?.currentSbp), currentHr=scalar(ctx?.currentHeartRate);
      if (!isIndiaSupexaVteCriterion(addedCriterion) || ctx?.treatmentPhase!=='TREATMENT' || !Number.isInteger(days) || days<5 || days>365 || ctx?.activeCancer!=='No' || ctx?.activeMajorBleeding!=='No' || ctx?.activeBleeding!=='No' || ctx?.renalFunctionStability!=='STABLE' || ctx?.renalReplacementStatus!=='NONE' || !Number.isFinite(sbp) || sbp<100 || sbp>160 || !Number.isFinite(currentSbp)||currentSbp<100||currentSbp>160 || (normalize(indication)==='pe'&&(!Number.isFinite(hr)||hr<40||hr>=110||!Number.isFinite(currentHr)||currentHr<40||currentHr>=110||!Number.isFinite(oxygen)||oxygen<90||oxygen>100))) return held('VTE comparison requires recorded therapeutic parenteral lead-in of at least five completed days, current treatment phase, stable renal and presentation findings, and explicitly negative active cancer and bleeding. Full clinical eligibility and actual lead-in still require verification.');
    }
    if (addedCriterion.mode==='warfarinBridge') {
      // Only the parenteral option is compared; the conflicting 15 mg oral overlap is excluded.
      const plan=warfarinPlan;
      if (indiaPlanContext?.renalFunctionStability!=='STABLE' || indiaPlanContext?.renalReplacementStatus!=='NONE') return held('Verify stable renal function and absence of renal replacement therapy.');
      const timestamp=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)?combineDateTime(...value.split('T')):null;
      const last=combineDateTime(lastDoseDate,lastDoseTime), next=timestamp(plan?.nextAt);
      if (plan?.edoxabanOption!=='parenteral' || !['string','number'].includes(typeof plan?.currentEdoxabanDose) || !/^(30|60)(?:\s*mg)?$/i.test(String(plan?.currentEdoxabanDose??'').trim()) || !last || !next || next-last!==86400000 || hasClockChange(last,next)) return held('Verify an explicitly selected parenteral approach, current once-daily 30/60 mg regimen and actual next omitted dose. Oral overlap is not configured.');
      const result=reviewWarfarinTransition({criterion:addedCriterion,plan,crcl:renal,reference:resolveReferenceNow(now),start:combineDateTime(switchDate,switchTime),last,hasClockChange,timestamp});
      return {...result,...partialAfogatran,action:result.action+' Partial comparison only; no bridge or VKA dose, start or cessation order.'};
    }
    if (addedCriterion.mode === 'inr') {
      if (!combineDateTime(inrDate,inrTime)) return held('Actual INR measurement date and time are required.');
    } else {
      const timeline = {lastDoseDate,lastDoseTime,switchDate,switchTime,now,criterion:addedCriterion,followUpDate,followUpTime,crcl};
      const result = addedCriterion.mode === 'next' ? evaluateScheduledSourceDose({...timeline,confirmedSchedule:confirmedSourceSchedule,nextDoseDate,nextDoseTime,sourceRenalReviewRequired:true}) : evaluateRecordedInterval({...timeline,confirmed:ufhInfusionStopConfirmed});
      const allowed = current === 'Edoxaban' || current === 'Rivaroxaban' || current === 'Fondaparinux' ? [1440] : current === 'LMWH' ? [720,1440] : [720];
      if (addedCriterion.mode === 'next' && result.status === 'REVIEW_REQUIRED' && !allowed.includes(result.sourceIntervalMinutes)) return held('Document the actual source schedule and planned omission; submitted interval is outside the scoped regimen.');
      return {...result,...partialAfogatran,action:'Partial submitted timing comparison only. Confirm the full source and target regimen, product, bleeding risk and monitoring. No dose or start/stop order.'};
    }
  }
  const additionalInr = additionalVerified && addedCriterion.mode === 'inr' && (!afogatran || normalize(indication) === 'nvaf');
  if (additionalVerified && !additionalInr) {
    if (addedCriterion.mode.startsWith('warfarin')) {
      return reviewWarfarinTransition({
        criterion: addedCriterion, plan: warfarinPlan, crcl, reference: resolveReferenceNow(now),
        start: combineDateTime(switchDate, switchTime), last: combineDateTime(lastDoseDate, lastDoseTime), hasClockChange,
        timestamp: value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
          ? combineDateTime(...value.split('T')) : null
      });
    }
    const timeline = { lastDoseDate, lastDoseTime, switchDate, switchTime, now, criterion: addedCriterion, followUpDate, followUpTime };
    if (addedCriterion.mode.startsWith('next')) {
      return evaluateScheduledSourceDose({
        ...timeline, crcl, confirmedSchedule: confirmedSourceSchedule, nextDoseDate, nextDoseTime,
        sourceRenalReviewRequired: (current === 'LMWH' && ['Edoxaban', 'Dabigatran'].includes(target)) ||
          (current === 'Dabigatran' && addedCriterion.id === 'US_TO_XARELTO_NEXT')
      });
    }
    return evaluateRecordedInterval({
      ...timeline, crcl,
      confirmed: addedCriterion.mode.startsWith('stop') ? ufhInfusionStopConfirmed : confirmedLastSourceDose
    });
  }
  const verifiedRegionalProfile = current === 'Warfarin' && labelIndication &&
    sourceProfile?.status === 'EVIDENCE_PROFILE_MATCHED_INR_CRITERION_ONLY' &&
    sourceProfile.evidenceReady === true && sourceProfile.actionable === false &&
    sourceProfile.clinicianReviewRequired === true && sourceProfile.region === labelRegion &&
    sourceProfile.currentAnticoagulant === current && sourceProfile.newAnticoagulant === target &&
    normalize(sourceProfile.indication) === normalize(indication);
  const verifiedLixiana = verifiedRegionalProfile && labelRegion === 'EU' && target === 'Edoxaban' &&
    sourceProfile.profileId === 'EU_LIXIANA_VKA_INR' &&
    sourceProfile.comparison === '<=' && sourceProfile.threshold === 2.5;
  const verifiedIndiaEliquis = verifiedRegionalProfile && labelRegion === 'INDIA' && target === 'Apixaban' &&
    sourceProfile.profileId === 'INDIA_ELIQUIS_VKA_INR' &&
    sourceProfile.comparison === '<' && sourceProfile.threshold === 2;
  const verifiedRegionalInr = verifiedLixiana || verifiedIndiaEliquis || additionalInr;
  const labelName = verifiedLixiana ? 'EU Lixiana'
    : verifiedIndiaEliquis ? 'Pfizer India Eliquis' : additionalInr ? addedCriterion.product.brand : `US ${target}`;
  const verifiedLixianaTiming = labelRegion === 'EU' && target === 'Edoxaban' && labelIndication &&
    sourceProfile?.status === 'EVIDENCE_PROFILE_MATCHED_TIMING_CRITERION_ONLY' &&
    sourceProfile.evidenceReady === true && sourceProfile.actionable === false &&
    sourceProfile.clinicianReviewRequired === true && sourceProfile.region === 'EU' &&
    sourceProfile.currentAnticoagulant === current && sourceProfile.newAnticoagulant === target &&
    normalize(sourceProfile.indication) === normalize(indication);
  if (verifiedLixianaTiming && current === 'UFH' &&
      sourceProfile.profileId === 'EU_LIXIANA_UFH_INTERVAL' && sourceProfile.intervalMinutes === 240) {
    return evaluateLixianaUfhInterval({
      stopConfirmed: ufhInfusionStopConfirmed, lastDoseDate, lastDoseTime, switchDate, switchTime, now, followUpDate, followUpTime
    });
  }
  if (verifiedLixianaTiming && ['Apixaban', 'Dabigatran', 'Rivaroxaban', 'LMWH'].includes(current) &&
      sourceProfile.profileId === 'EU_LIXIANA_NEXT_DOSE') {
    return evaluateScheduledSourceDose({
      confirmedSchedule: confirmedSourceSchedule, nextDoseDate, nextDoseTime,
      lastDoseDate, lastDoseTime, switchDate, switchTime, now, followUpDate, followUpTime, crcl,
      sourceRenalReviewRequired: current === 'LMWH'
    });
  }
  if (labelIndication && ['USA', 'EU'].includes(labelRegion)) {
    const oral = ['Apixaban', 'Rivaroxaban', 'Dabigatran'];
    const parenteral = ['LMWH', 'UFH'];
    let criterion = null;
    if (target === 'Edoxaban' && current !== 'Warfarin') {
      if (oral.includes(current) || current === 'LMWH') criterion = 'Label describes conversion at the next scheduled administration of the previous anticoagulant.';
      if (current === 'UFH') criterion = 'For confirmed intravenous UFH infusion, the label specifies a four-hour interval after cessation.';
    }
    if (current === 'Edoxaban') {
      if (oral.includes(target) || parenteral.includes(target)) criterion = 'Label describes conversion at the next scheduled edoxaban dose.';
      if (target === 'Warfarin') criterion = 'Label provides oral overlap and parenteral alternatives with INR monitoring. Specialist selection of the protocol is required.';
    }
    if (criterion) {
      const eu = labelRegion === 'EU';
      return {
        ...manualReview('Edoxaban product-label transition reference', criterion + ' Documentary criterion only; no patient-specific timing established.', 'Confirm product, indication, route, treatment phase, renal function, bleeding, interactions and administration history with the prescriber. No automatic start, stop, dose or overlap instruction.'),
        ruleCode: eu && target === 'Edoxaban' ? 'EU_EDOXABAN_REFERENCE_ONLY' : 'EDOXABAN_LABEL_TRANSITION_REFERENCE',
        sources: [{ label: eu ? 'EMA Lixiana SmPC section 4.2, Table 2' : 'US Savaysa prescribing information section 2.4', url: eu ? 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf' : 'https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66' }]
      };
    }
  }

  // EMA reference lookup only; never authorises a transition.
  if (labelRegion === 'EU' && target === 'Edoxaban' && !verifiedLixiana) {
    const categories = {
      Warfarin: labelIndication
        ? 'For Lixiana in adult NVAF or VTE, the label lists INR at or below 2.5. This reference does not assess the entered INR.'
        : 'VKA conversion: confirm NVAF or VTE before interpreting the INR criterion.',
      Apixaban: 'Oral anticoagulant conversion: consult the scheduled-dose criterion.',
      Rivaroxaban: 'Oral anticoagulant conversion: consult the scheduled-dose criterion.',
      Dabigatran: 'Oral anticoagulant conversion: consult the scheduled-dose criterion.',
      LMWH: 'Subcutaneous anticoagulant conversion: confirm route and schedule.',
      Fondaparinux: 'Subcutaneous anticoagulant conversion: confirm route and schedule.',
      UFH: 'Confirm intravenous infusion route before consulting the infusion conversion criterion.'
    };
    if (Object.prototype.hasOwnProperty.call(categories, current)) {
      return {
        ...manualReview('EMA edoxaban switching reference',
          categories[current] + ' See Lixiana SmPC section 4.2, Table 2. No patient-specific timing is established.',
          'Verify indication (NVAF or VTE), treatment phase, parenteral lead-in if applicable, renal and hepatic function, bleeding, interactions and administration history with the prescriber. No automatic start, stop, dose or overlap instruction.'),
        ruleCode: 'EU_EDOXABAN_REFERENCE_ONLY',
        sources: [{ label: 'EMA Lixiana SmPC, section 4.2, Table 2; updated 27 August 2025', url: 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf' }]
      };
    }
  }

  // Label criteria are reference-only, not a patient-specific transition decision.
  if (normalizeRegionKey(region) === 'EU' && current === 'Warfarin' && !additionalInr) {
    const indicationKey = normalize(indication);
    const supportedIndication = ['nvaf', 'dvt', 'pe', 'vte', 'dvt/pe'].includes(indicationKey);
    const profiles = {
      Apixaban: { product: 'Eliquis', slug: 'eliquis', criterion: 'INR below 2.0' },
      Rivaroxaban: { product: 'Xarelto', slug: 'xarelto', criterion: indicationKey === 'nvaf' ? 'INR at or below 3.0' : 'INR at or below 2.5' },
      Dabigatran: { product: 'Pradaxa', slug: 'pradaxa', criterion: 'INR below 2.0' }
    };
    if (supportedIndication && Object.prototype.hasOwnProperty.call(profiles, target)) {
      const profile = profiles[target];
      return {
        ...manualReview('EMA VKA conversion reference',
          `Label criterion for the selected indication: ${profile.criterion}. This is not an assessment of whether the patient meets the criterion.`,
          'Confirm current product information, indication, INR timing, renal and hepatic function, bleeding, interactions and treatment phase. No automatic start, stop, dose or overlap instruction.'),
        ruleCode: 'EU_VKA_LABEL_REFERENCE_ONLY',
        sources: [{ label: `EMA ${profile.product} SmPC, section 4.2`, url: `https://www.ema.europa.eu/en/documents/product-information/${profile.slug}-epar-product-information_en.pdf` }]
      };
    }
  }

  if (labelRegion === 'INDIA' && labelIndication && current === 'Warfarin' && target === 'Apixaban' && !verifiedIndiaEliquis) {
    return {
      ...manualReview(
        'Pfizer India Eliquis switching reference',
        'For Pfizer India Eliquis, the adult VKA conversion label criterion is INR below 2.0. This documentary reference does not assess the entered INR.',
        'Confirm the exact marketed product, indication and current insert with the prescriber. No patient-specific transition plan is generated.'
      ),
      ruleCode: 'INDIA_PFIZER_ELIQUIS_VKA_REFERENCE_ONLY',
      actionable: false,
      automatedPrescribing: false,
      requiresClinicianApproval: true,
      sources: [{
        label: 'Pfizer India Eliquis prescribing information (April 2025), section 4.2, page 3',
        url: 'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=3'
      }]
    };
  }

  if (isUsRegion(region) && !labelIndication) {
    return manualReview('Indication-specific transition review required', 'The selected indication is not configured for this transition comparison.', 'Verify the indication and the applicable product information.');
  }
  if (!isUsRegion(region) && !verifiedRegionalInr) {
    // Local AF consensus is historical class-level evidence, not a dosing protocol.
    if (labelRegion === 'INDIA' && normalize(indication) === 'nvaf') {
      const noacs = ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'];
      const parenteral = ['UFH','LMWH'];
      const fromNoac = noacs.includes(current), toNoac = noacs.includes(target);
      let context = '';
      if (current === 'Warfarin' && toNoac) context = 'Review INR and its chronology against the exact target product instructions.';
      else if (fromNoac && target === 'Warfarin') context = 'Review the product-specific overlap strategy and INR assay timing with the prescriber.';
      else if (parenteral.includes(current) && toNoac) context = 'Verify parenteral route, administration record, renal function and target-specific timing.';
      else if (fromNoac && parenteral.includes(target)) context = 'Review the next documented administration and exact source product instructions.';
      if (context) return {
        ...manualReview('Region-specific switching protocol required',context+' The historical consensus supports continuity of anticoagulation while minimizing unintended overlap; it does not establish a current drug-pair schedule.', 'Confirm current product label, controlled local protocol and clinical eligibility. No dose, start time or overlap regimen is generated.'),
        ruleCode:'INDIA_AF_CONSENSUS_REFERENCE_ONLY',sources:[{label:'Dalal et al., Indian Heart Journal 2015;67(Suppl 2):S13–S34, sections 5.9–5.11 and Table 14',url:'https://doi.org/10.1016/j.ihj.2015.10.380'}],actionable:false,automatedPrescribing:false,requiresClinicianApproval:true
      };
    }
    return manualReview(
      'Region-specific switching protocol required',
      `The selected region (${region || 'not selected'}) does not have a configured switching rule in this release.`,
      'Check current local product information and institutional anticoagulation protocol.'
    );
  }


  // ----------------------------------------------------------
  // E. Supported drug-pair restriction
  // ----------------------------------------------------------

  // IMPORTANT:
  // normalize(current) returns lowercase.
  // Therefore compare it with lowercase "warfarin".

  if (
    normalize(current) !== 'warfarin' ||
    !Object.prototype.hasOwnProperty.call(
      US_WARFARIN_TO_NOAC,
      target
    )
  ) {
    return manualReview(
      'Drug-pair-specific transition protocol not configured',
      `A configured transition pathway for ${current} to ${target} is not available in this release.`,
      'Do not apply a generic next-dose or bridging rule. Verify current product information and the local anticoagulation protocol with the responsible prescriber or pharmacist.'
    );
  }


  // ----------------------------------------------------------
  // F. Resolve current reference date/time
  // ----------------------------------------------------------

  const referenceNow = resolveReferenceNow(now);

  if (!referenceNow) {
    return manualReview(
      'Invalid reference date/time',
      'The supplied reference date/time is invalid.',
      'Correct the reference date/time and repeat the assessment.'
    );
  }

  const referenceToday = india ? indiaClinicalTimestamp(indiaCivilDate(referenceNow)) : new Date(referenceNow);

  if (!referenceToday) return manualReview('Invalid reference date/time', 'The Indian clinical date is outside the supported range.', 'Repeat the review with a valid current timestamp.');
  if (!india) referenceToday.setHours(0, 0, 0, 0);

  const suppliedToday = today ? parseDate(today) : null;

  if (today && !suppliedToday) {
    return manualReview(
      'Invalid current date',
      'The supplied current date is not a valid YYYY-MM-DD date.',
      'Correct the current date before interpreting the transition.'
    );
  }

  if (india && suppliedToday && +suppliedToday !== +referenceToday) return manualReview(
    'Indian calendar date mismatch', 'The supplied current date differs from the IST reference date.', 'Repeat the review using current Indian Standard Time.');
  const effectiveToday = suppliedToday || referenceToday;


  // ----------------------------------------------------------
  // G. INR validation
  // ----------------------------------------------------------

  const numericInr = typeof inr === 'number' ? inr :
    (typeof inr === 'string' && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(inr.trim()) ? Number(inr) : NaN);
  if (!Number.isFinite(numericInr) || numericInr <= 0) {
    return manualReview(
      'INR required for warfarin transition',
      `The ${labelName} label uses an INR threshold for transition from warfarin. No valid INR value has been entered.`,
      'Obtain and document an INR and its measurement date. Do not infer eligibility from the last warfarin dose alone.'
    );
  }

  const measuredDate = parseDate(inrDate);

  if (!measuredDate) {
    return manualReview(
      'Valid INR measurement date required',
      'An INR value has been entered, but its measurement date is missing or invalid.',
      'Record the actual INR measurement date and confirm that the result is appropriate for the proposed transition.'
    );
  }

  if (measuredDate > effectiveToday || measuredDate > referenceToday) {
    return manualReview(
      'INR measurement date is in the future',
      `The recorded INR date (${inrDate}) is later than the current date.`,
      'Correct the measurement date. Do not interpret a future-dated INR.'
    );
  }


  // ----------------------------------------------------------
  // H. Last warfarin dose validation
  // ----------------------------------------------------------

  const lastDoseDateTime = combineDateTime(
    lastDoseDate,
    lastDoseTime
  );

  if (!lastDoseDateTime) {
    return manualReview(
      'Last warfarin dose details required',
      'The date or time of the last warfarin dose is missing, invalid or ambiguous in the local time zone.',
      'Record the verified last warfarin dose date and time. Review the complete treatment timeline.'
    );
  }

  if (lastDoseDateTime > referenceNow) {
    return manualReview(
      'Last-dose date/time is in the future',
      'The recorded last warfarin dose occurs after the current reference date and time.',
      'Correct the last-dose date/time before continuing.'
    );
  }


  // ----------------------------------------------------------
  // I. Planned transition date/time validation
  // ----------------------------------------------------------

  const planDateTime = combineDateTime(
    switchDate,
    switchTime
  );

  if (!planDateTime) {
    return manualReview(
      'Planned transition date and time required',
      'A valid planned switching date and time are required to review the treatment timeline.',
      'Enter the proposed transition date and time. NOACare will not calculate or prescribe a start time.'
    );
  }

  if (planDateTime < lastDoseDateTime) {
    return manualReview(
      'Planned transition precedes the last dose',
      `The planned transition (${switchDate} ${switchTime}) is earlier than the recorded last warfarin dose (${lastDoseDate} ${lastDoseTime}).`,
      'Verify the medication timeline. No transition assessment can be made until the dates and times are reconciled.'
    );
  }

  if (planDateTime < referenceNow) {
    return manualReview(
      'Planned transition date/time is in the past',
      `The planned transition (${switchDate} ${switchTime}) is earlier than the current reference date and time.`,
      'Update the planned transition date/time or refer the retrospective case for clinician review.'
    );
  }


  const measuredAt = combineDateTime(inrDate, inrTime);
  const suppliedTime = inrTime !== undefined && inrTime !== null && inrTime !== '';
  const lastDoseDay = parseDate(lastDoseDate);
  if (measuredDate < lastDoseDay || (suppliedTime && (!measuredAt ||
      measuredAt <= lastDoseDateTime || measuredAt > referenceNow || measuredAt >= planDateTime ||
      hasClockChange(lastDoseDateTime, measuredAt) || hasClockChange(measuredAt, planDateTime)))) {
    return manualReview(
      'INR measurement chronology requires verification',
      'The INR could not be placed unambiguously after the last documented warfarin dose, at or before the reference time, and before the proposed transition.',
      'Verify the measurement and administration timestamps before comparing the INR with the product-label threshold.'
    );
  }

  // ----------------------------------------------------------
  // J. Evaluate drug-specific INR threshold
  // ----------------------------------------------------------

  const rule = verifiedLixiana ? {
    threshold: sourceProfile.threshold,
    comparison: sourceProfile.comparison,
    source: 'EMA Lixiana SmPC, section 4.2, Table 2',
    sourceUrl: 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=4'
  } : verifiedIndiaEliquis ? {
    threshold: sourceProfile.threshold, comparison: sourceProfile.comparison,
    source: 'Pfizer India Eliquis PI, April 2025, section 4.2',
    sourceUrl: 'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=3'
  } : additionalInr ? {
    threshold: supexa ? 2.5 : target === 'Rivaroxaban' ? (normalize(indication) === 'nvaf' ? 3 : 2.5) : 2,
    comparison: supexa || target === 'Rivaroxaban' ? '<=' : '<',
    source: addedCriterion.label, sourceUrl: addedCriterion.url
  } : US_WARFARIN_TO_NOAC[target];
  const rulePrefix = verifiedRegionalInr ? sourceProfile.profileId : `US_WARFARIN_TO_${target.toUpperCase()}_INR`;

  const thresholdMet =
    rule.comparison === '<'
      ? numericInr < rule.threshold
      : numericInr <= rule.threshold;

  const thresholdText =
    rule.comparison === '<'
      ? `below ${rule.threshold.toFixed(1)}`
      : `at or below ${rule.threshold.toFixed(1)}`;


  // ----------------------------------------------------------
  // K. INR freshness warning
  // ----------------------------------------------------------

  const followUpAt = combineDateTime(followUpDate, followUpTime);
  const inrChronologyVerified = Boolean(measuredAt && measuredAt > lastDoseDateTime &&
    measuredAt <= referenceNow && measuredAt < planDateTime);
  const followUpChronologyVerified = Boolean(followUpAt && followUpAt > planDateTime && !hasClockChange(followUpAt, followUpAt));
  const plannedDate = parseDate(switchDate);

  const freshnessMessage =
    measuredDate < plannedDate
      ? `The INR was measured on ${inrDate}, before the planned transition date (${switchDate}). The responsible prescriber must confirm that a sufficiently current INR is available and meets the applicable criterion at the time of transition.`
      : `INR measurement date: ${inrDate}. The responsible prescriber must confirm that this result is sufficiently current for the planned transition.`;


  // ----------------------------------------------------------
  // L. INR criterion NOT met
  // ----------------------------------------------------------

  if (!thresholdMet) {
    return {
      status: 'BLOCK_AND_CLINICIAN_REVIEW',
      severity: 'BLOCK',

      ...(afogatran || supexa ? partialAfogatran : {}),
      title: 'Warfarin transition INR threshold not met',

      message:
        `Entered INR: ${numericInr}. The ${labelName} label transition criterion is an INR ${thresholdText}. The entered result does not meet that criterion. ${freshnessMessage}`,

      action:
        'Do not interpret this result as meeting the transition criterion. Reassess the INR and the complete clinical plan with the responsible prescriber. NOACare does not issue a start/stop order.',

      ruleCode:
        `${rulePrefix}_NOT_MET`,

      sources: [
        {
          label: rule.source,
          url: rule.sourceUrl
        }
      ]
    };
  }


  // ----------------------------------------------------------
  // M. INR criterion MET - clinician review still required
  // ----------------------------------------------------------

  return {
    status: 'REVIEW_REQUIRED',
    severity: 'REVIEW',

    title:
      `${verifiedIndiaEliquis ? 'India warfarin-to-Eliquis' : verifiedLixiana ? 'EU warfarin-to-Lixiana' : additionalInr ? `${labelRegion} warfarin-to-${addedCriterion.product.brand}` : `US warfarin-to-${target}`} INR criterion met`,

    message:
      `Entered INR: ${numericInr} (measured ${inrDate}). This meets the ${labelName} label's INR transition criterion (${thresholdText}). ${freshnessMessage}`,

    action:
      'This is only the INR criterion. The responsible prescriber must verify indication, treatment phase, renal and hepatic function, bleeding risk, last warfarin dose and the complete treatment timeline against current product information before authorising any transition. NOACare does not issue a start/stop order, dose or bridging regimen.',

    ...(afogatran || supexa ? partialAfogatran : {}),
    inrChronologyVerified, followUpChronologyVerified,

    ruleCode:
      `${rulePrefix}_MET`,

    sources: [
      {
        label: rule.source,
        url: rule.sourceUrl
      }
    ]
  };
}




// ============================================================
// 8. EXPLICIT DIRECTIONAL SWITCHING COVERAGE MATRIX
// ============================================================
// This matrix describes implementation coverage, not clinical advice.
// Only US warfarin -> one of the four NOACs has a configured label INR
// criterion in this release. Every other direction/region is explicitly
// marked manual review; no timing, dose, or bridging instruction is inferred.

/**
 * Returns explicit source-to-target coverage for the selected region.
 * `CONFIGURED_INR_CRITERION_ONLY` is not an instruction to switch; the
 * evaluator still returns clinician review and never calculates a start time.
 */
function evaluate(input = {}) {
  const review = evaluateSwitchCriterion(input);
  if (normalizeRegionKey(input.region) !== 'INDIA') return review;
  const from = canonicalSwitchAgent(normalizeDrug(input.currentAnticoagulant));
  const to = canonicalSwitchAgent(normalizeDrug(input.newAnticoagulant));
  if (!SWITCHING_DRUGS.includes(from)||!SWITCHING_DRUGS.includes(to)||from===to) return review;
  const last = combineDateTime(input.lastDoseDate,input.lastDoseTime);
  const proposed = combineDateTime(input.switchDate,input.switchTime);
  const monitoring = combineDateTime(input.followUpDate,input.followUpTime);
  const inrTime = combineDateTime(input.inrDate,input.inrTime);
  const renal = typeof input.crcl==='number'||(typeof input.crcl==='string'&&/^\d+(\.\d+)?$/.test(input.crcl.trim())) ? Number(input.crcl) : NaN;
  const issues = [];
  if (!last || !proposed) issues.push('Verify both source administration or infusion cessation and proposed start timestamps.');
  else if (last > proposed && to !== 'Warfarin') issues.push('Proposed initiation precedes the entered source dose or infusion cessation.');
  if (!Number.isFinite(renal)||renal<=0) issues.push('Enter a valid current Cockcroft–Gault result and assess renal stability.');
  if (from==='Warfarin'&&(!inrTime||!proposed||inrTime>=proposed)) issues.push('Verify the INR collection time before the proposed initiation and check product-specific applicability.');
  if (to==='Warfarin') issues.push('Confirm clinician-directed overlap and an INR sampling plan that accounts for assay interference.');
  if (!monitoring||!proposed||monitoring<=proposed) issues.push('Verify post-transition monitoring and document the proposed follow-up.');
  const contradictory = Boolean(last&&proposed&&last>proposed&&to!=='Warfarin') || Boolean(monitoring&&proposed&&monitoring<=proposed);
  return {
    ...review,
    ...(contradictory && review.status==='REVIEW_REQUIRED' ? {
      status:'MANUAL_REVIEW_REQUIRED', severity:'REVIEW', assessmentCompleteness:'PARTIAL_OR_HELD',
      message:review.message+' Resolve the conflicting chronology before assessing this plan.'
    } : {}),
    assessmentChecks:{ issues, verificationVersion:'IN-SWITCH-91.1' },
    actionable:false, automatedPrescribing:false, requiresClinicianApproval:true
  };
}

return evaluate;
}

const SWITCHING_DRUGS = Object.freeze([
  'Warfarin', 'UFH', 'LMWH', 'Fondaparinux',
  'Apixaban', 'Dabigatran', 'Rivaroxaban', 'Edoxaban'
]);

const normalizeRegionKey = (region) => {
  const value = normalize(region);
  if (['us', 'usa', 'united states', 'united states of america'].includes(value)) return 'USA';
  if (['eu', 'eea', 'europe', 'european union'].includes(value)) return 'EU';
  if (['in', 'india'].includes(value)) return 'INDIA';
  return 'UNSPECIFIED';
};


const indiaEvaluator = createSwitchEvaluator(true);
const localEvaluator = createSwitchEvaluator(false);
export function evaluateAnticoagulantSwitch(input = {}) {
  return (normalizeRegionKey(input.region) === 'INDIA' ? indiaEvaluator : localEvaluator)(input);
}

export function getAnticoagulantSwitchCoverage(region) {
  const selectedRegion = normalizeRegionKey(region);
  return SWITCHING_DRUGS.flatMap((from) =>
    SWITCHING_DRUGS.filter((to) => to !== from).map((to) => {
      const configured = selectedRegion === 'USA' &&
        from === 'Warfarin' &&
        Object.prototype.hasOwnProperty.call(US_WARFARIN_TO_NOAC, to);
      const additional = getAdditionalSwitchCriterion(selectedRegion, from, to);
      const verifiedProductRequired = additional?.mode === 'inr' || (from === 'Warfarin' &&
        ((selectedRegion === 'EU' && to === 'Edoxaban') || (selectedRegion === 'INDIA' && to === 'Apixaban')));
      const verifiedTiming = (additional && additional.mode !== 'inr') || (selectedRegion === 'EU' && to === 'Edoxaban' &&
        ['UFH', 'LMWH', 'Apixaban', 'Dabigatran', 'Rivaroxaban'].includes(from));
      return Object.freeze({
        region: selectedRegion,
        from,
        to,
        coverage: configured ? 'CONFIGURED_INR_CRITERION_ONLY' : verifiedProductRequired
          ? 'VERIFIED_PRODUCT_INR_CRITERION_ONLY' : verifiedTiming
            ? (isIndiaExpertGuidanceCriterion(additional) ? 'INDIAN_EXPERT_GUIDANCE_TIMING_ONLY' : 'VERIFIED_PRODUCT_TIMING_CRITERION_ONLY') : 'MANUAL_REVIEW_REQUIRED',
        automaticStartTime: false,
        automaticDose: false,
        bridgingInstruction: false,
        sourceRequirement: isIndiaUfhGuidanceCriterion(additional) ? 'Adult NVAF only; Indian expert guidance Table 11, actual IV UFH cessation and exact target product verified; partial comparison only.' : isIndiaAfogatranFondaCriterion(additional) ? 'Adult NVAF only; exact AFOGATRAN, independently appropriate fondaparinux product and indication, actual route and regimen; parenteral-class partial comparison only.' : isIndiaOralGuidanceCriterion(additional) ? 'Adult NVAF only; Indian expert guidance Table 11, exact outgoing product, both products and local protocol clinician-verified, residual exposure and routine schedule review. Partial comparison only.' : isIndiaSupexaCriterion(additional) ? (isIndiaSupexaFondaCriterion(additional) ? 'Adult DVT/PE only; verify exact Supexa OD, actual fondaparinux product, recorded lead-in, renal status and clinician plan. Partial timing comparison only.' : isIndiaSupexaVteCriterion(additional) ? 'Adult NVAF or scoped adult DVT/PE with recorded lead-in; verified Supexa OD 30/60 mg and clinician plan. Partial comparison only.' : 'Adult NVAF only; verified Supexa OD 30/60 mg, age below 80, scoped renal result and clinician plan. Partial comparison only.') : isIndiaAfogatranCriterion(additional) ? 'Adult NVAF only; verify AFOGATRAN 110 or 150 mg capsule, current label and full plan. Partial comparison only.' : configured
          ? 'Verify the current US product label and complete clinical context.'
          : verifiedProductRequired
            ? 'Verify the exact product and presentation, current local source and adult NVAF or VTE indication.'
            : verifiedTiming
              ? 'Verify the exact label product, source route, cessation or next scheduled dose, and chronology.'
              : 'Verify the selected regional product information and institutional protocol.'
      });
    })
  );
}


// ============================================================
// 9. EXPORTS - PRESERVE EXISTING INTEGRATION
// ============================================================

export { US_WARFARIN_TO_NOAC, SWITCHING_DRUGS };

export default evaluateAnticoagulantSwitch;
