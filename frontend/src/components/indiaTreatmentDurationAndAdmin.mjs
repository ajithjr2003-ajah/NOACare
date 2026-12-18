/**
 * NOACare India — Treatment Duration, Administration & Special Populations Engine (Stage 4)
 *
 * Separates label-fixed durations/missed-dose instructions from clinician-individualized
 * cessation decisions (never auto-stopping anticoagulation purely on elapsed days)
 * and evaluates 12 special populations without ever reducing doses solely via bleeding/stroke scores.
 */

const MISSED_DOSE_PROTOCOLS = Object.freeze({
  apixaban: 'Take the missed tablet as soon as remembered on the same day and resume regular twice-daily dosing. Never take two doses at the same time to make up for a missed tablet (Pfizer India LPDELI042025 §4.2).',
  rivaroxaban: 'For 15 mg twice-daily acute VTE (days 1-21): take immediately to ensure 30 mg total daily intake (two 15 mg tablets may be taken together if needed). For once-daily 15 mg / 20 mg / 10 mg: take immediately on the same day; do NOT double the next day dose (Bayer India §4.2).',
  dabigatran: 'Take a missed capsule only if more than 6 hours remain before the next scheduled dose; if <6 hours remain, skip the missed dose. Never take a double dose. Swallow capsule whole with water.',
  edoxaban: 'Reference protocol (requires controlled Indian Supexa OD insert confirmation): take a missed once-daily tablet on the same day; never double the dose the following day.',
});

export function buildTreatmentDurationAndAdminGuidance({ ingredient, indication, treatmentPhase, dose, crcl, ctx }) {
  const ing = String(ingredient || '').trim().toLowerCase();
  const ind = String(indication || '').trim().toUpperCase();
  const phase = String(treatmentPhase || '').trim().toUpperCase();

  let labelFixedDuration = 'Individualized physician evaluation required.';
  let reassessmentCheckpoint = 'Review renal function (CrCl), bleeding events, haemoglobin, and adherence at least annually (every 3-6 months if CrCl <50 mL/min or age >=75 years).';
  let foodRequirement = 'May be taken with or without food.';

  if (ing === 'apixaban') {
    if (ind === 'NVAF') {
      labelFixedDuration = 'Chronic long-term stroke/SE prevention while AF and stroke risk factors persist (do NOT auto-discontinue based on elapsed duration).';
    } else if (phase === 'INITIAL') {
      labelFixedDuration = 'Initial intensive acute VTE phase is fixed at 7 days (days 1-7 at 10 mg BID), transitioning on day 8 to 5 mg BID for at least 3-6 months.';
    } else if (phase === 'EXTENDED' || ind === 'EXTENDED_VTE') {
      labelFixedDuration = 'Extended secondary VTE prevention indicated after completing >=6 months of acute VTE treatment; continuation reviewed periodically by clinician.';
    } else {
      labelFixedDuration = 'Minimum 3-6 months maintenance acute VTE therapy, followed by clinician-reassessed extended prevention eligibility (>=6 months).';
    }
  } else if (ing === 'rivaroxaban') {
    foodRequirement = (dose === '15 mg' || dose === '20 mg' || !dose)
      ? '15 mg and 20 mg strengths MUST be taken with food to ensure adequate oral bioavailability; 10 mg may be taken with or without food.'
      : '10 mg may be taken with or without food.';
    if (ind === 'NVAF') {
      labelFixedDuration = 'Chronic long-term stroke/SE prophylaxis under periodic clinical and renal review (never auto-cessation by calendar alone).';
    } else if (phase === 'INITIAL') {
      labelFixedDuration = 'Initial acute DVT phase is fixed at 21 days (15 mg BID with food), transitioning on day 22 to 20 mg OD with food.';
    } else if (phase === 'EXTENDED' || ind === 'EXTENDED_VTE') {
      labelFixedDuration = 'Extended recurrence prophylaxis after >=6 months of prior DVT/PE therapy; periodic benefit-bleeding reassessment required.';
    } else {
      labelFixedDuration = 'Continue 20 mg OD maintenance from day 22 for at least 3-6 months based on provoked vs unprovoked VTE reassessment.';
    }
  } else if (ing === 'dabigatran') {
    foodRequirement = 'Take with or without food with a full glass of water; swallow whole — never chew, crush, or open capsules.';
    labelFixedDuration = ind === 'NVAF'
      ? 'Long-term NVAF prophylaxis with periodic renal monitoring (recheck CrCl earlier than annually if CrCl 30-50 or acute illness).'
      : 'Requires >=5 days parenteral lead-in first, then chronic VTE treatment/prevention with clinician-determined total duration (minimum 3-6 months).';
  } else if (ing === 'edoxaban') {
    foodRequirement = 'Once-daily administration reference with or without food (controlled Indian Supexa OD insert required before autonomous activation).';
    labelFixedDuration = ind === 'NVAF'
      ? 'Reference long-term NVAF prophylaxis (requires controlled Indian PI confirmation).'
      : 'Reference VTE pathway requires >=5 days prior parenteral anticoagulation.';
  }

  const interruptionGuidance = crcl !== null && crcl < 50
    ? 'Moderate/severe CKD: do not interrupt abruptly without bridging/timing assessment; peri-procedural hold timing extends with reduced renal clearance.'
    : 'Abrupt discontinuation without alternative anticoagulation increases thrombotic/stroke risk; coordinate peri-procedural holds clinically.';

  return {
    ingredient,
    indication: ind || 'UNSPECIFIED',
    treatmentPhase: phase || 'UNSPECIFIED',
    labelFixedDuration,
    reassessmentCheckpoint,
    foodRequirement,
    missedDoseProtocol: MISSED_DOSE_PROTOCOLS[ing] || 'Follow official approved product insert missed-dose instructions.',
    interruptionGuidance,
    adherenceMonitoring: 'Verify pill count, missed doses, concomitant OTC NSAIDs/herbals, and signs of occult bleeding at every follow-up.',
    neverAutoDiscontinueByElapsedTime: true,
    decisionOwner: ctx?.indication === 'NVAF' || phase === 'EXTENDED' ? 'CLINICIAN_INDIVIDUALIZED_ONGOING_REVIEW' : 'LABEL_PHASE_WITH_CLINICIAN_REASSESSMENT',
  };
}

export function buildSpecialPopulationProfile(ctx = {}) {
  const flags = [];
  if (ctx.mechanicalValve === true) flags.push({ population: 'MECHANICAL_PROSTHETIC_HEART_VALVES', tier: 'CONTRAINDICATED_CLASS', guidance: 'Contraindicated across all DOACs (RE-ALIGN / label class contraindication).' });
  if (ctx.rheumaticMitralStenosis === true) flags.push({ population: 'MODERATE_SEVERE_RHEUMATIC_MITRAL_STENOSIS', tier: 'CONTRAINDICATED_CLASS', guidance: 'Contraindicated / excluded from routine adult DOAC NVAF pathways (INVICTUS trial; VKA indicated).' });
  if (ctx.triplePositiveAPS === true) flags.push({ population: 'ANTIPHOSPHOLIPID_SYNDROME', tier: 'CONTRAINDICATED_CLASS', guidance: 'Triple-positive APS / high-risk APS: DOACs not recommended due to recurrent arterial/venous thrombosis risk.' });
  if (ctx.pregnancy === true || ctx.breastfeeding === true) flags.push({ population: 'PREGNANCY_AND_BREASTFEEDING', tier: 'CONTRAINDICATED_CLASS', guidance: 'Contraindicated or avoided across DOACs in pregnancy and lactation.' });
  if (ctx.age !== null && ctx.age < 18) flags.push({ population: 'PEDIATRIC_PATIENTS', tier: 'SPECIALIST_OVERSIGHT_REQUIRED', guidance: 'Patient <18 years: excluded from adult NOACare India rules; pediatric thrombosis specialist required.' });
  if (ctx.activeBleeding === true) flags.push({ population: 'ACTIVE_CLINICALLY_SIGNIFICANT_BLEEDING', tier: 'CONTRAINDICATED_CLASS', guidance: 'Absolute contraindication across all anticoagulants until source controlled.' });
  if (ctx.majorBleedingLesion === true || ctx.priorBleedingHistory) flags.push({ population: 'RECENT_MAJOR_BLEEDING_OR_LESION', tier: 'SPECIALIST_OVERSIGHT_REQUIRED', guidance: 'Major bleeding lesion or recent bleeding history requires specialist bleeding-source evaluation and gastroprotection.' });
  if (ctx.indication === 'LVT') flags.push({ population: 'LEFT_VENTRICULAR_THROMBUS', tier: 'SPECIALIST_OVERSIGHT_REQUIRED', guidance: 'Off-label routine adult India DOAC pathway; keep under specialist cardiology review.' });
  if (ctx.age !== null && ctx.age >= 75) flags.push({ population: 'ELDERLY_GE_75', tier: 'DOSE_MODIFICATION_OR_MONITORING', guidance: 'Monitor renal decline more frequently; check age-tiered Dabigatran (75-79 individualized vs >=80 110 mg BID) and Apixaban 2-of-3 (>=80 yr) thresholds.' });
  if (ctx.weightKg !== null && ctx.weightKg <= 60) flags.push({ population: 'LOW_BODY_WEIGHT_LE_60KG', tier: 'DOSE_MODIFICATION_OR_MONITORING', guidance: 'Contributes to Apixaban 2-of-3 criteria and Edoxaban 30 mg conditional threshold; monitor closely for bleeding.' });
  if (ctx.weightKg !== null && (ctx.weightKg > 120 || (ctx.bmi !== null && ctx.bmi >= 40))) flags.push({ population: 'EXTREME_OBESITY_GT_120KG_OR_BMI_GE_40', tier: 'DOSE_MODIFICATION_OR_MONITORING', guidance: 'BMI alone never reduces dose; verify adherence and weight-selection sensitivity (actual vs adjusted body weight) at >120 kg or BMI >=40.' });
  if (ctx.crcl !== null && ctx.crcl < 50 && ctx.crcl >= 15 && !ctx.akiOrUnstableRenal) flags.push({ population: 'CHRONIC_KIDNEY_DISEASE_CRCL_15_49', tier: 'DOSE_MODIFICATION_OR_MONITORING', guidance: 'Renal dosing rules and 3-6 month CrCl surveillance apply; CrCl <30 contraindicates Dabigatran in India.' });
  if (ctx.akiOrUnstableRenal) flags.push({ population: 'ACUTE_KIDNEY_INJURY_UNSTABLE_RENAL', tier: 'CONTRAINDICATED_CLASS', guidance: 'Cockcroft-Gault non-steady-state: autonomous DOAC dosing blocked pending stabilization and nephrology review.' });
  if (ctx.dialysis === true) flags.push({ population: 'DIALYSIS_OR_ESRD', tier: 'CONTRAINDICATED_CLASS', guidance: 'Dialysis/CrCl <15 contraindicated or not recommended across routine Indian NOAC PIs.' });
  if (ctx.hepaticSevere || ['B', 'C'].includes(String(ctx.childPugh || '').toUpperCase())) flags.push({ population: 'HEPATIC_IMPAIRMENT', tier: 'CONTRAINDICATED_CLASS', guidance: 'Hepatic coagulopathy or Child-Pugh B/C blocks routine autonomous DOAC dosing.' });
  if (ctx.polypharmacy) flags.push({ population: 'POLYPHARMACY_GE_5_MEDS', tier: 'DOSE_MODIFICATION_OR_MONITORING', guidance: 'Structured medication reconciliation required for P-gp/CYP3A4 and antiplatelet/NSAID interactions.' });
  if (ctx.cancerAssociatedThrombosis) flags.push({ population: 'CANCER_ASSOCIATED_THROMBOSIS', tier: 'SPECIALIST_OVERSIGHT_REQUIRED', guidance: 'Oncology-thrombosis specialist review advised (GI/GU mucosal lesion bleeding risk & cytotoxic/targeted therapy DDIs).' });
  if (ctx.recurrentVte) flags.push({ population: 'RECURRENT_VTE', tier: 'DOSE_MODIFICATION_OR_MONITORING', guidance: 'Investigate adherence, occult thrombophilia/APS, malignancy, and extended anticoagulation plan.' });
  if (ctx.onAntiplatelet) flags.push({ population: 'CONCOMITANT_ANTIPLATELET', tier: 'DOSE_MODIFICATION_OR_MONITORING', guidance: 'Verify dual/triple antithrombotic necessity, shortest justified duration, and PPI gastroprotection.' });

  return {
    evaluatedCount: 19,
    activeFlags: flags,
    riskScoresNeverAutoReduceDose: true,
  };
}
