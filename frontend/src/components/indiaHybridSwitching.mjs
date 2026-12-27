/**
 * NOACare India — Expanded Anticoagulant Switching Evidence Matrix
 *
 * Preserves existing validated switching pathways and expands reference coverage
 * across Warfarin<->NOAC, UFH<->NOAC, LMWH<->NOAC, and NOAC<->NOAC while strictly
 * refusing to invent overlap schedules or unverified transition windows.
 */

import { indiaClinicalTimestamp } from './indiaSwitchClock.mjs';
import { canonicalSwitchAgent } from './switchingLabelCriteria.js';

// Never coerce boolean, array, whitespace, hex or other malformed values
// into a clinically documented number.
function submittedPositiveNumber(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value.trim()))) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export const SWITCHING_SUPPORT_TIERS = Object.freeze({
  EXECUTABLE_INDIA_PI: 'EXECUTABLE_INDIA_PI',
  PARTIALLY_SUPPORTED_CLINICAL_GUIDANCE: 'PARTIALLY_SUPPORTED_CLINICAL_GUIDANCE',
  REFERENCE_ONLY_EVIDENCE_GAP: 'REFERENCE_ONLY_EVIDENCE_GAP',
});

const SWITCHING_MATRIX = Object.freeze({
  'warfarin->apixaban': {
    verificationStatus: 'VERIFIED_INDIAN_PI_PROTOTYPE',
    inrThreshold: 'INR < 2.0',
    timingRule: 'Stop warfarin and start apixaban when INR is below 2.0.',
    source: 'Pfizer India Eliquis LPDELI042025 §4.2, p. 3',
  },
  'apixaban->warfarin': {
    verificationStatus: 'VERIFIED_INDIAN_PI_PROTOTYPE',
    inrThreshold: 'Continue overlap until INR >= 2.0; measure INR immediately before next apixaban dose',
    timingRule: 'Administer warfarin concurrently with apixaban until INR >= 2.0; measure pre-dose INR and retest 24h after last apixaban dose.',
    source: 'Pfizer India Eliquis LPDELI042025 §4.2, p. 3',
  },
  'warfarin->rivaroxaban': {
    verificationStatus: 'CONFLICT_REQUIRES_REVIEW',
    inrThreshold: 'DVT/PE: INR <= 2.5 (Rivaxa & Bayer); NVAF: INR <= 3.0 (Bayer 15/20 mg insert vs Rivaxa omission)',
    timingRule: 'Stop warfarin and start rivaroxaban once INR meets indication threshold; confirm brand insert (Bayer vs Rivaxa) if NVAF.',
    source: 'Abbott Rivaxa PI v5.0 §4.2; Bayer India Xarelto 15/20 mg Insert §4.2',
  },
  'rivaroxaban->warfarin': {
    verificationStatus: 'VERIFIED_INDIAN_INSERT_ALIGNED_WITH_FDA',
    inrThreshold: 'Concurrent warfarin until INR >= 2.0; test INR >= 24h after previous rivaroxaban dose',
    timingRule: 'Co-administer warfarin until INR >= 2.0, measuring pre-dose INR at trough; recheck INR >= 24h after stopping rivaroxaban.',
    source: 'Abbott Rivaxa PI v5.0 §4.2; Bayer India Xarelto 15/20 mg Insert §4.2',
  },
  'warfarin->dabigatran': {
    verificationStatus: 'HISTORICAL_INDIAN_PI_REVERIFY_CURRENCY',
    inrThreshold: 'INR < 2.0',
    timingRule: 'Stop warfarin and initiate dabigatran as soon as INR < 2.0 (confirm current Pradaxa India insert & CrCl >= 30).',
    source: 'India Pradaxa PI rev 03-Jan-2020 §4.2, p. 6',
  },
  'dabigatran->warfarin': {
    verificationStatus: 'HISTORICAL_INDIAN_PI_REVERIFY_CURRENCY',
    inrThreshold: 'Renal-tiered overlap before stopping dabigatran (CrCl >=50: start VKA 3 days before; CrCl 31-50: 2 days before; CrCl <30 contraindicated in India)',
    timingRule: 'Overlap duration depends on CrCl; measure reliable INR >= 48 hours after stopping dabigatran.',
    source: 'India Pradaxa PI rev 03-Jan-2020 §4.2, p. 6',
  },
  'ufh->apixaban': {
    verificationStatus: 'EXPERT_GUIDANCE_REFERENCE_ONLY',
    inrThreshold: 'N/A',
    timingRule: 'Expert guidance (Singh et al. 2022) & label timing: stop continuous IV UFH and start apixaban immediately / next scheduled parenteral interval; verify product insert.',
    source: 'Pfizer India Eliquis §4.2; Singh et al. Cardiol Ther 2022;11:49-79 Table 11',
  },
  'apixaban->ufh': {
    verificationStatus: 'VERIFIED_INDIAN_PI_PROTOTYPE',
    inrThreshold: 'N/A',
    timingRule: 'Discontinue apixaban and start IV UFH at the time of the next scheduled apixaban dose (no simultaneous administration).',
    source: 'Pfizer India Eliquis LPDELI042025 §4.2',
  },
  'ufh->rivaroxaban': {
    verificationStatus: 'VERIFIED_INDIAN_INSERT_ALIGNED_WITH_FDA',
    inrThreshold: 'N/A',
    timingRule: 'Stop continuous IV UFH and initiate rivaroxaban at the time of UFH discontinuation.',
    source: 'Abbott Rivaxa PI v5.0 §4.2; Bayer India Xarelto Insert §4.2',
  },
  'rivaroxaban->ufh': {
    verificationStatus: 'VERIFIED_INDIAN_INSERT_ALIGNED_WITH_FDA',
    inrThreshold: 'N/A',
    timingRule: 'Stop rivaroxaban and give the first parenteral UFH dose when the next rivaroxaban dose would have been due.',
    source: 'Abbott Rivaxa PI v5.0 §4.2; Bayer India Xarelto Insert §4.2',
  },
  'ufh->dabigatran': {
    verificationStatus: 'HISTORICAL_INDIAN_PI_REVERIFY_CURRENCY',
    inrThreshold: 'N/A (verify CrCl >= 30)',
    timingRule: 'Stop continuous IV UFH and administer first dabigatran capsule at time of discontinuation (VTE requires >=5d parenteral lead-in).',
    source: 'India Pradaxa PI rev 03-Jan-2020 §4.2',
  },
  'dabigatran->ufh': {
    verificationStatus: 'HISTORICAL_INDIAN_PI_REVERIFY_CURRENCY',
    inrThreshold: 'N/A',
    timingRule: 'Wait 12 hours after last dabigatran dose before starting IV UFH when CrCl >= 30 mL/min.',
    source: 'India Pradaxa PI rev 03-Jan-2020 §4.2',
  },
  'lmwh->apixaban': {
    verificationStatus: 'VERIFIED_INDIAN_PI_PROTOTYPE',
    inrThreshold: 'N/A',
    timingRule: 'Discontinue LMWH and initiate apixaban at the next scheduled LMWH administration time (no simultaneous overlap).',
    source: 'Pfizer India Eliquis LPDELI042025 §4.2',
  },
  'apixaban->lmwh': {
    verificationStatus: 'VERIFIED_INDIAN_PI_PROTOTYPE',
    inrThreshold: 'N/A',
    timingRule: 'Stop apixaban and initiate LMWH at the time the next scheduled apixaban dose would have been taken.',
    source: 'Pfizer India Eliquis LPDELI042025 §4.2',
  },
  'lmwh->rivaroxaban': {
    verificationStatus: 'VERIFIED_INDIAN_INSERT_ALIGNED_WITH_FDA',
    inrThreshold: 'N/A',
    timingRule: 'Stop LMWH and start rivaroxaban 0-2 hours before the next scheduled LMWH dose would have been given.',
    source: 'Abbott Rivaxa PI v5.0 §4.2; Bayer India Xarelto Insert §4.2',
  },
  'rivaroxaban->lmwh': {
    verificationStatus: 'VERIFIED_INDIAN_INSERT_ALIGNED_WITH_FDA',
    inrThreshold: 'N/A',
    timingRule: 'Give first LMWH dose when the next scheduled rivaroxaban dose would have been due.',
    source: 'Abbott Rivaxa PI v5.0 §4.2; Bayer India Xarelto Insert §4.2',
  },
  'lmwh->dabigatran': {
    verificationStatus: 'HISTORICAL_INDIAN_PI_REVERIFY_CURRENCY',
    inrThreshold: 'N/A (verify CrCl >= 30)',
    timingRule: 'Give dabigatran 0-2 hours before the next scheduled LMWH dose would have been due.',
    source: 'India Pradaxa PI rev 03-Jan-2020 §4.2',
  },
  'dabigatran->lmwh': {
    verificationStatus: 'HISTORICAL_INDIAN_PI_REVERIFY_CURRENCY',
    inrThreshold: 'N/A',
    timingRule: 'Wait 12 hours after the last dabigatran dose before starting LMWH when CrCl >= 30 mL/min.',
    source: 'India Pradaxa PI rev 03-Jan-2020 §4.2',
  },
});

const ORAL_AGENTS = new Set(['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban']);

function canon(value) {
  const s = canonicalSwitchAgent(value).trim().toLowerCase();
  if (s === 'heparin' || s === 'unfractionated heparin' || s === 'ufh') return 'ufh';
  if (s === 'enoxaparin' || s === 'dalteparin' || s === 'tinzaparin' || s === 'lmwh' || s.includes('low-molecular')) return 'lmwh';
  if (s === 'coumadin' || s === 'warfarin' || s === 'warfin' || s === 'uniwarfin') return 'warfarin';
  if (s === 'acitrom' || s === 'acenocoumarol' || s === 'nicoumalone') return 'acenocoumarol';
  if (s === 'arixtra' || s === 'fondaparinux') return 'fondaparinux';
  return s;
}

export function evaluateIndiaHybridSwitching({
  ingredient,
  currentAnticoagulant,
  recordedSourceAnticoagulant,
  switchRequestedByHistory = false,
  isSwitching = 'No',
  crcl = null,
  indication = '',
  treatmentPhase = '',
  inr = null,
  lastDoseDate = '',
  lastDoseTime = '',
  initialParenteralDays = null,
  activeBleeding = null,
} = {}) {
  const target = canon(ingredient);
  const source = canon(currentAnticoagulant);
  const recordedSource = canon(recordedSourceAnticoagulant);
  const requested = typeof isSwitching === 'string' && isSwitching.trim().toLowerCase() === 'yes';
  // Compare the independent Step 2 history and Step 4 selection. Never choose
  // a transition window from conflicting source identities or switch intent.
  if ((requested || switchRequestedByHistory === true) &&
      (switchRequestedByHistory === true && !requested ||
       source && recordedSource && source !== recordedSource)) {
    return {requested:true,direction:'unreconciled source->'+(target||'unconfirmed target'),
      status:'SWITCH_SOURCE_REVIEW_REQUIRED',evidenceTier:SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP,
      verificationStatus:'EVIDENCE_GAP_MANUAL_REVIEW_ONLY',inrThreshold:'Not assessed',
      timingRule:'Reconcile the independently recorded anticoagulant history and switch selection before interpreting any transition.',
      requiredChecks:['Review current anticoagulant and switch intent in clinical history and medication details.']};
  }

  if (typeof isSwitching !== 'string' || isSwitching.trim().toLowerCase() !== 'yes' || (source && source === target)) {
    return {
      requested: false,
      direction: null,
      status: 'NOT_REQUESTED',
      instructions: [],
      requiredChecks: [],
    };
  }

  if (!source || !target || ['none','unknown','not documented'].includes(source)) {
    return {requested:true,direction:`${source||'unconfirmed source'}->${target||'unconfirmed target'}`,
      status:'SWITCH_SOURCE_REVIEW_REQUIRED',evidenceTier:SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP,
      verificationStatus:'EVIDENCE_GAP_MANUAL_REVIEW_ONLY',inrThreshold:'Not assessed',
      timingRule:'Confirm the existing anticoagulant and intended target before interpreting any transition.',
      requiredChecks:['Confirm the exact current anticoagulant, product, route and last administration.']};
  }
  const key = `${source}->${target}`;
  const spec = SWITCHING_MATRIX[key] || null;
  const requiredChecks = [];

  if (activeBleeding === true) {
    requiredChecks.push('Active bleeding recorded: hold anticoagulant switching and resolve bleeding risk before initiating any target anticoagulant.');
  }

  const parsedInr = submittedPositiveNumber(inr);
  const renal = submittedPositiveNumber(crcl);
  const lastDoseRecorded = indiaClinicalTimestamp(lastDoseDate, lastDoseTime) !== null;
  let inrCheckStatus = 'NOT_APPLICABLE';
  if (source === 'warfarin' && ORAL_AGENTS.has(target)) {
    if (parsedInr === null) {
      inrCheckStatus = 'INR_MISSING';
      requiredChecks.push('Current INR measurement required before stopping/transitioning warfarin.');
    } else {
      const limit = target === 'rivaroxaban'
        ? (String(indication || '').toUpperCase() === 'NVAF' ? 3.0 : 2.5)
        : target === 'edoxaban'
          ? 2.5
          : 2.0;
      const strictBelow = target === 'apixaban' || target === 'dabigatran';
      const inrEligible = strictBelow ? parsedInr < limit : parsedInr <= limit;
      inrCheckStatus = inrEligible ? 'INR_ELIGIBLE' : 'HOLD_WAIT_INR_ABOVE_THRESHOLD';
      if (!inrEligible) {
        requiredChecks.push(
          `Hold ${target}: current INR ${parsedInr} exceeds transition threshold (${strictBelow ? '<' : '<='} ${limit}). Recheck INR before starting NOAC.`
        );
      }
    }
  }

  if (!lastDoseRecorded) {
    requiredChecks.push('Record exact date and time of last administered anticoagulant dose.');
  }
  if (target === 'dabigatran' && (renal === null || renal < 30)) {
    requiredChecks.push('Verify Cockcroft-Gault CrCl >=30 mL/min (Pradaxa India contraindicates <30 mL/min).');
  }
  const indUpper = String(indication || '').trim().toUpperCase();
  const submittedDays = submittedPositiveNumber(initialParenteralDays);
  const leadDays = Number.isSafeInteger(submittedDays) ? submittedDays : null;
  if (['DVT', 'PE'].includes(indUpper) && ['dabigatran', 'edoxaban'].includes(target) && (leadDays === null || leadDays < 5)) {
    requiredChecks.push(`Acute VTE switching to ${target} requires >=5 days prior parenteral anticoagulation.`);
  }

  const renalTierApplied = key === 'dabigatran->warfarin'
    ? (renal === null ? 'UNKNOWN_CRCL_OVERLAP_UNSET' : renal === 50 ? 'CRCL_50_SOURCE_CONFLICT' : renal > 50 ? 'CRCL_GE_50_3DAY_OVERLAP' : renal >= 30 ? 'CRCL_30_49_2DAY_OVERLAP' : 'CRCL_LT_30_CONTRAINDICATED_IN_INDIA')
    : (renal === null ? 'UNKNOWN_CRCL_REVIEW' : renal < 50 ? 'RENAL_MODIFIED_CLEARANCE_WATCH' : 'STANDARD_RENAL_WINDOW');
  if (renal === null) requiredChecks.push('Verify valid current Cockcroft-Gault CrCl before interpreting transition timing.');
  if (renalTierApplied === 'CRCL_50_SOURCE_CONFLICT') requiredChecks.push('At CrCl exactly 50, overlap bands in the Abbott insert intersect; obtain individual source adjudication.');

  // Active bleeding holds ALL switching pathways regardless of drug pair or evidence tier.
  if (activeBleeding === true) {
    return {
      requested: true,
      direction: key,
      indication,
      treatmentPhase,
      evidenceTier: SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP,
      status: 'HOLD_ACTIVE_BLEEDING',
      verificationStatus: 'CONTRAINDICATED_ACTIVE_BLEEDING_HOLD',
      inrThreshold: 'Not assessed (active bleeding hold)',
      timingRule: 'Active clinically significant bleeding recorded: hold all anticoagulant switching and resolve bleeding risk before initiating any target anticoagulant.',
      source: 'Universal anticoagulant active-bleeding safety hold',
      inrCheckStatus,
      renalTierApplied,
      lastDoseRecorded,
      requiredChecks,
    };
  }

  // Handle Edoxaban (Supexa OD controlled PI unverified) and NOAC->NOAC transitions without inventing timings
  if (source === 'edoxaban' || target === 'edoxaban') {
    return {
      requested: true,
      direction: key,
      indication,
      treatmentPhase,
      evidenceTier: SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP,
      status: 'REFERENCE_ONLY_EVIDENCE_GAP',
      verificationStatus: 'EVIDENCE_GAP_MANUAL_REVIEW_ONLY',
      inrThreshold: 'Supexa OD reference states INR <=2.5 when transitioning from VKA, pending controlled PI verification',
      timingRule: 'Controlled Indian Edoxaban PI required before issuing patient-specific switching timing; do not invent overlap schedules.',
      source: 'Zuventus Supexa OD public reference (unverified controlled PI) + CDSCO 2025',
      inrCheckStatus,
      renalTierApplied,
      lastDoseRecorded,
      requiredChecks,
    };
  }

  // Acenocoumarol (Acitrom) is commonly used in India, but Indian NOAC PIs specify warfarin-specific INR rules.
  // Never fabricate unverified Acenocoumarol overlap schedules or INR cutoffs.
  if (source === 'acenocoumarol' || target === 'acenocoumarol') {
    if (source === 'acenocoumarol' && parsedInr === null) {
      inrCheckStatus = 'INR_MISSING';
      requiredChecks.push('Current INR measurement is required before planning transition from acenocoumarol.');
    }
    requiredChecks.push('Indian NOAC prescribing information specifies warfarin-based INR transition windows; confirm acenocoumarol half-life and INR plan with specialist.');
    return {
      requested: true,
      direction: key,
      indication,
      treatmentPhase,
      evidenceTier: SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP,
      status: activeBleeding === true ? 'HOLD_ACTIVE_BLEEDING' : 'REFERENCE_ONLY_EVIDENCE_GAP',
      verificationStatus: 'EVIDENCE_GAP_MANUAL_REVIEW_ONLY',
      inrThreshold: 'Warfarin-specific INR cutoffs are NOT automatically substituted for acenocoumarol; specialist coagulation monitoring required.',
      timingRule: 'No verified Indian NOAC PI timing rule encoded specifically for acenocoumarol; do not invent overlap or washout windows. Obtain specialist cardiology/hematology transition plan.',
      source: 'Indian VKA evidence gap (Acenocoumarol / Acitrom not directly specified in Indian NOAC PI transition tables)',
      inrCheckStatus,
      renalTierApplied,
      lastDoseRecorded,
      requiredChecks,
    };
  }

  // Fondaparinux (Arixtra): parenteral FXa inhibitor; prevent overlap and never fabricate timing.
  if (source === 'fondaparinux' || target === 'fondaparinux') {
    requiredChecks.push('Never administer fondaparinux simultaneously with a NOAC; verify renal clearance (CrCl) and last administered dose timing.');
    return {
      requested: true,
      direction: key,
      indication,
      treatmentPhase,
      evidenceTier: SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP,
      status: activeBleeding === true ? 'HOLD_ACTIVE_BLEEDING' : 'REFERENCE_ONLY_EVIDENCE_GAP',
      verificationStatus: 'EVIDENCE_GAP_MANUAL_REVIEW_ONLY',
      inrThreshold: 'N/A (no VKA overlap)',
      timingRule: 'No verified Indian NOAC PI overlap/washout interval encoded for fondaparinux; confirm prolonged half-life (~17-21h, extended in renal impairment) under specialist supervision before initiating target agent.',
      source: 'Fondaparinux transition evidence gap (manual specialist review required)',
      inrCheckStatus,
      renalTierApplied,
      lastDoseRecorded,
      requiredChecks,
    };
  }

  if (ORAL_AGENTS.has(source) && ORAL_AGENTS.has(target)) {
    const crclWarn = target === 'dabigatran' && renal !== null && renal < 30;
    if (renal !== null && renal < 50 && !crclWarn) {
      requiredChecks.push(`Renal impairment (CrCl ${renal.toFixed(1)} mL/min): clearance of ${source} may be prolonged; individualize transition timing.`);
    }
    return {
      requested: true,
      direction: key,
      indication,
      treatmentPhase,
      evidenceTier: crclWarn
        ? SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP
        : SWITCHING_SUPPORT_TIERS.PARTIALLY_SUPPORTED_CLINICAL_GUIDANCE,
      status: crclWarn ? 'CONTRAINDICATED_CRCL_LT_30' : 'EXPERT_GUIDANCE_NEXT_SCHEDULED_DOSE',
      verificationStatus: 'EXPERT_GUIDANCE_REFERENCE_ONLY',
      inrThreshold: 'N/A (no VKA overlap)',
      timingRule: crclWarn
        ? 'Transition to dabigatran is contraindicated in India when CrCl < 30 mL/min.'
        : `Discontinue ${source} and start ${target} at the time the next scheduled dose of ${source} would have been due (except where renal impairment prolongs exposure — individualize if CrCl < 50 mL/min). Never administer concurrently.`,
      source: 'Singh et al., Cardiol Ther 2022;11:49-79, Table 11 (Indian expert consensus reference)',
      inrCheckStatus,
      renalTierApplied,
      lastDoseRecorded,
      requiredChecks,
    };
  }

  if (spec) {
    const executableIndiaPi =
      spec.verificationStatus === 'VERIFIED_INDIAN_PI_PROTOTYPE' ||
      spec.verificationStatus === 'VERIFIED_INDIAN_INSERT_ALIGNED_WITH_FDA';
    return {
      requested: true,
      direction: key,
      indication,
      treatmentPhase,
      evidenceTier: executableIndiaPi
        ? SWITCHING_SUPPORT_TIERS.EXECUTABLE_INDIA_PI
        : SWITCHING_SUPPORT_TIERS.PARTIALLY_SUPPORTED_CLINICAL_GUIDANCE,
      status: inrCheckStatus === 'HOLD_WAIT_INR_ABOVE_THRESHOLD'
        ? 'HOLD_WAIT_INR_ABOVE_THRESHOLD'
        : inrCheckStatus === 'INR_MISSING' ? 'INPUT_REVIEW_REQUIRED' : 'EVIDENCE_MAPPED_REQUIRES_CLINICIAN_CONFIRMATION',
      ...spec,
      inrCheckStatus,
      renalTierApplied,
      lastDoseRecorded,
      requiredChecks,
    };
  }

  return {
    requested: true,
    direction: key,
    evidenceTier: SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP,
    status: 'UNSUPPORTED_MANUAL_SPECIALIST_SWITCH',
    verificationStatus: 'EVIDENCE_GAP_MANUAL_REVIEW_ONLY',
    timingRule: 'No verified India product timing encoded for this transition; obtain specialist pharmacist/hematology switching plan.',
    source: null,
    requiredChecks,
  };
}

/**
 * Generates the complete Indian switching coverage matrix across Warfarin, UFH,
 * LMWH, and all 4 NOACs separated by evidence tier.
 */
export function getIndiaSwitchingCoverageMatrix() {
  const nonOral = ['warfarin', 'ufh', 'lmwh'];
  const noacs = ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'];
  const allEntities = [...nonOral, ...noacs];
  const rows = [];
  for (const s of nonOral) {
    for (const t of noacs) {
      rows.push(evaluateIndiaHybridSwitching({ ingredient: t, currentAnticoagulant: s, isSwitching: 'Yes', crcl: 70, inr: s === 'warfarin' ? '1.8' : null, lastDoseDate: '2026-12-18', lastDoseTime: '08:00' }));
      rows.push(evaluateIndiaHybridSwitching({ ingredient: s, currentAnticoagulant: t, isSwitching: 'Yes', crcl: 70, inr: '2.1', lastDoseDate: '2026-12-18', lastDoseTime: '08:00' }));
    }
  }
  for (const s of noacs) {
    for (const t of noacs) {
      if (s === t) continue;
      rows.push(evaluateIndiaHybridSwitching({ ingredient: t, currentAnticoagulant: s, isSwitching: 'Yes', crcl: 70, lastDoseDate: '2026-12-18', lastDoseTime: '08:00' }));
    }
  }
  const excludedNonNoacTransitions = [];
  for (const s of nonOral) {
    for (const t of nonOral) {
      if (s === t) continue;
      excludedNonNoacTransitions.push({
        direction: `${s}->${t}`,
        classification: 'EXCLUDED_NON_NOAC_TRANSITION',
        reason: 'Both agents are VKA/parenteral (non-DOAC); managed under general inpatient bridging/hemostasis protocols rather than NOACare DOAC switching rules.',
      });
    }
  }
  const matrixEntries = Object.entries(SWITCHING_MATRIX).map(([direction, spec]) => ({
    direction,
    evidenceTier:
      spec.verificationStatus === 'VERIFIED_INDIAN_PI_PROTOTYPE' ||
      spec.verificationStatus === 'VERIFIED_INDIAN_INSERT_ALIGNED_WITH_FDA'
        ? SWITCHING_SUPPORT_TIERS.EXECUTABLE_INDIA_PI
        : SWITCHING_SUPPORT_TIERS.PARTIALLY_SUPPORTED_CLINICAL_GUIDANCE,
    ...spec,
  }));
  return {
    supportedEntityCount: allEntities.length,
    supportedEntities: allEntities,
    totalDirectedNonSelfPairs: allEntities.length * (allEntities.length - 1),
    totalEvaluatedPairs: rows.length,
    excludedNonNoacCount: excludedNonNoacTransitions.length,
    excludedNonNoacTransitions,
    piMappedCount: matrixEntries.length,
    executableIndiaPiCount: rows.filter((r) => r.evidenceTier === SWITCHING_SUPPORT_TIERS.EXECUTABLE_INDIA_PI).length,
    partiallySupportedCount: rows.filter((r) => r.evidenceTier === SWITCHING_SUPPORT_TIERS.PARTIALLY_SUPPORTED_CLINICAL_GUIDANCE).length,
    referenceOnlyGapCount: rows.filter((r) => r.evidenceTier === SWITCHING_SUPPORT_TIERS.REFERENCE_ONLY_EVIDENCE_GAP).length,
    matrixEntries,
    noacTransitionsSample: rows,
  };
}
