/**
 * NOACare India — Adaptive Clinical Follow-Up Questionnaire Engine (Stage 4)
 *
 * Emits ONLY minimal, clinically material questions needed to resolve
 * incomplete eligibility, safety gates, or multi-option dosing pathways.
 * Never assumes normal defaults for missing essential inputs.
 */

const QUESTIONS_CATALOG = Object.freeze({
  activeBleeding: {
    id: 'Q_ACTIVE_BLEEDING',
    fieldPath: 'laboratoryVitals.activeBleeding',
    label: 'Active bleeding status',
    prompt: 'Confirm whether active clinically significant bleeding is present (unknown is never treated as No).',
    inputType: 'select',
    options: [
      { value: 'No', label: 'No active bleeding confirmed' },
      { value: 'Yes', label: 'Yes — active bleeding present' },
    ],
    priority: 'CRITICAL_SAFETY',
    clinicalRationale: 'Active bleeding is an absolute contraindication across all DOACs.',
  },
  renalFunctionStability: {
    id: 'Q_RENAL_STABILITY',
    fieldPath: 'laboratoryVitals.renalFunctionStability',
    label: 'Renal function stability',
    prompt: 'Confirm whether renal function is steady-state (STABLE) or AKI / rapidly changing (UNSTABLE).',
    inputType: 'select',
    options: [
      { value: 'STABLE', label: 'Stable steady-state renal function' },
      { value: 'UNSTABLE', label: 'Unstable / Acute kidney injury (AKI)' },
    ],
    priority: 'CRITICAL_SAFETY',
    clinicalRationale: 'Cockcroft-Gault CrCl is invalid during AKI or unstable kidney function.',
  },
  renalCautionConfirmed: {
    id: 'Q_RENAL_CAUTION_CONFIRM',
    fieldPath: 'renalCautionConfirmed',
    label: 'CrCl 15-29 mL/min severe-renal caution review',
    prompt: 'Confirm specialist bleeding vs thromboembolic review for severe renal impairment (CrCl 15-29 mL/min).',
    inputType: 'select',
    options: [
      { value: 'Yes', label: 'Confirmed — clinician reviewed CrCl 15-29 severe-renal caution' },
      { value: 'No', label: 'Not confirmed — hold under specialist nephrology/cardiology review' },
    ],
    priority: 'CRITICAL_SAFETY',
    clinicalRationale: 'Indian PIs note limited clinical experience in CrCl 15-29 mL/min requiring explicit caution review.',
  },
  serumCreatinine: {
    id: 'Q_SERUM_CREATININE',
    fieldPath: 'laboratoryVitals.serumCreatinine',
    label: 'Current serum creatinine (mg/dL)',
    prompt: 'Enter recent serum creatinine (mg/dL; or µmol/L via normalized input) for Cockcroft-Gault CrCl.',
    inputType: 'number',
    unitHint: 'mg/dL',
    priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY',
    clinicalRationale: 'Required for renal threshold eligibility and Apixaban 2-of-3 reduction criteria.',
  },
  weightKg: {
    id: 'Q_BODY_WEIGHT',
    fieldPath: 'patient.weight',
    label: 'Actual body weight (kg)',
    prompt: 'Enter actual body weight in kg (used directly in Cockcroft-Gault CrCl and 60 kg reduction thresholds).',
    inputType: 'number',
    unitHint: 'kg',
    priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY',
    clinicalRationale: 'Determines Cockcroft-Gault CrCl and Apixaban/Edoxaban <=60 kg criteria.',
  },
  vtePhaseDay: {
    id: 'Q_VTE_PHASE_DAY',
    fieldPath: 'clinicalInfo.treatmentPhase',
    label: 'VTE treatment phase',
    prompt: 'Select acute VTE phase (INITIAL lead-in vs CONTINUATION maintenance vs EXTENDED after >=6 months).',
    inputType: 'select',
    options: [
      { value: 'INITIAL', label: 'Initial acute phase (Apixaban d1-7 / Rivaroxaban d1-21)' },
      { value: 'CONTINUATION', label: 'Continuation maintenance phase' },
      { value: 'EXTENDED', label: 'Extended secondary prevention (after >=6 months)' },
    ],
    priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY',
    clinicalRationale: 'Acute vs maintenance VTE phases carry different strengths and twice- vs once-daily frequencies.',
  },
  initialParenteralDays: {
    id: 'Q_PARENTERAL_LEADIN_DAYS',
    fieldPath: 'clinicalInfo.initialParenteralDays',
    label: 'Prior parenteral anticoagulant days (for Dabigatran/Edoxaban VTE)',
    prompt: 'Enter completed days of initial parenteral anticoagulation (LMWH/UFH) before starting Dabigatran or Edoxaban.',
    inputType: 'number',
    unitHint: 'days (requires >=5 days)',
    priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY',
    clinicalRationale: 'India Pradaxa and CDSCO Edoxaban VTE regimens require >=5 days of initial parenteral therapy.',
  },
  dabigatranBleedSelection: {
    id: 'Q_DABIGATRAN_BLEED_OPTION',
    fieldPath: 'clinicalInfo.dabigatranBleedSelection',
    label: 'Dabigatran individualized bleeding-risk regimen (CrCl 30-50 / Age 75-79 / GI)',
    prompt: 'Clinician selection between 150 mg BID vs 110 mg BID after bleeding vs thromboembolic risk review.',
    inputType: 'select',
    options: [
      { value: 'PREFER_110', label: 'Select 110 mg BID (elevated bleeding / GI risk / age 75-79 / CrCl 30-50)' },
      { value: 'PREFER_150', label: 'Select 150 mg BID (low bleeding risk verified)' },
    ],
    priority: 'CLINICIAN_ADJUDICATION',
    clinicalRationale: 'Pradaxa India PI §4.2 specifies individualized clinician choice between 150 mg and 110 mg BID.',
  },
  priorVteTreatmentCompleted: {
    id: 'Q_EXTENDED_VTE_PRIOR_COMPLETION',
    fieldPath: 'clinicalInfo.priorVteTreatmentCompleted',
    label: 'Prior DVT/PE treatment completion',
    prompt: 'Confirm completion from the clinical record; do not assume or estimate.',
    inputType: 'select',
    options: [{ value: 'Yes', label: 'Completion confirmed' }, { value: 'No', label: 'Not completed' }, { value: 'Unknown', label: 'Unknown' }],
    priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY',
    clinicalRationale: 'Extended recurrence prevention requires prior treatment documentation.',
  },
  completedTreatmentMonths: {
    id: 'Q_EXTENDED_VTE_PRIOR_MONTHS',
    fieldPath: 'clinicalInfo.completedTreatmentMonths',
    label: 'Completed prior DVT/PE treatment duration',
    prompt: 'Enter verified duration in months from the clinical record.',
    inputType: 'number',
    unitHint: 'months',
    priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY',
    clinicalRationale: 'Apixaban and rivaroxaban extended dose pathways require completion of at least six months of prior treatment.',
  },
  extendedVteRecurrenceRisk: {
    id: 'Q_EXTENDED_VTE_RISK',
    fieldPath: 'clinicalInfo.extendedVteRecurrenceRisk',
    label: 'Extended VTE recurrence risk profile',
    prompt: 'Select recurrent VTE risk level after >=6 months of prior therapy (STANDARD -> 10 mg OD vs HIGH -> 20 mg OD).',
    inputType: 'select',
    options: [
      { value: 'STANDARD', label: 'Standard recurrence risk (10 mg OD Rivaroxaban)' },
      { value: 'HIGH', label: 'High recurrence risk (20 mg OD Rivaroxaban)' },
    ],
    priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY',
    clinicalRationale: 'Distinguishes Rivaroxaban 10 mg OD vs 20 mg OD extended prevention regimens.',
  },
  switchingInrAndTiming: {
    id: 'Q_SWITCH_INR',
    fieldPath: 'inr',
    label: 'Current INR (Warfarin switch)',
    prompt: 'Enter measured INR before transitioning from Warfarin to NOAC.',
    inputType: 'number',
    unitHint: 'INR ratio',
    priority: 'CRITICAL_SAFETY',
    clinicalRationale: 'Switching thresholds depend on current INR (<2.0 for Apixaban/Dabigatran; <=2.5/3.0 Rivaroxaban).',
  },
  lastDoseTiming: {
    id: 'Q_LAST_DOSE_TIME',
    fieldPath: 'lastDoseDate',
    label: 'Last anticoagulant dose date & time',
    prompt: 'Record exact date/time of last administered prior anticoagulant dose.',
    inputType: 'text',
    unitHint: 'YYYY-MM-DD',
    priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY',
    clinicalRationale: 'Prevents premature overlap or excessive anticoagulation gaps during switching.',
  },
  hepaticChildPugh: {
    id: 'Q_HEPATIC_CHILDPUGH',
    fieldPath: 'laboratoryVitals.childPughCategory',
    label: 'Hepatic impairment classification',
    prompt: 'Confirm hepatic status / Child-Pugh class (A, B, or C) because liver disease status is unclear.',
    inputType: 'select',
    options: [
      { value: 'A', label: 'Child-Pugh A / Normal hepatic function' },
      { value: 'B', label: 'Child-Pugh B (contraindicated for Rivaroxaban/caution)' },
      { value: 'C', label: 'Child-Pugh C (contraindicated across NOACs)' },
    ],
    priority: 'CRITICAL_SAFETY',
    clinicalRationale: 'Child-Pugh B/C and coagulopathy alter NOAC eligibility across India PIs.',
  },
  renalLabConflict: {
    id: 'Q_RENAL_LAB_CONFLICT',
    fieldPath: 'laboratoryVitals.renalFunctionStability',
    label: 'Conflicting CrCl measurements (Calculated vs Reported)',
    prompt: 'Calculated Cockcroft-Gault CrCl conflicts materially with reported CrCl across a dosing threshold. Verify steady-state labs or mark UNSTABLE.',
    inputType: 'select',
    options: [
      { value: 'STABLE', label: 'Labs reconciled — steady-state Cockcroft-Gault confirmed' },
      { value: 'UNSTABLE', label: 'Unstable / discordant labs (hold dosing for specialist review)' },
    ],
    priority: 'CRITICAL_SAFETY',
    clinicalRationale: 'Conflicting renal measurements crossing dosing cutoffs prevent safe autonomous dose selection.',
  },
  medicationReconciliation: {
    id: 'Q_MED_RECON',
    fieldPath: 'medicationReconciliationStatus',
    label: 'Medication reconciliation confirmation',
    prompt: 'Confirm medication list reconciliation is COMPLETE (or EMPTY_CONFIRMED if patient takes no other medicines).',
    inputType: 'select',
    options: [
      { value: 'COMPLETE', label: 'Complete — all concomitant medicines reconciled' },
      { value: 'EMPTY_CONFIRMED', label: 'No concomitant medicines confirmed' },
    ],
    priority: 'CRITICAL_SAFETY',
    clinicalRationale: 'Unknown medications prevent DDI contraindication screening.',
  },
});

export function buildIndiaAdaptiveQuestionnaire(ctx = {}, cards = []) {
  const unresolvedCards = cards.filter((c) => c.status === 'CONDITIONAL_DOSING' || c.status === 'REFERENCE_ONLY');
  if (unresolvedCards.length === 0) {
    return { needed: false, totalQuestions: 0, questions: [] };
  }

  const questions = [];
  const pushQ = (q, affectedDrugs) => {
    if (!q || questions.some((existing) => existing.id === q.id)) return;
    questions.push({ ...q, affectsDrugs: affectedDrugs });
  };

  const unresolvedNames = unresolvedCards.map((c) => c.drug);

  if (ctx.activeBleeding !== false) {
    pushQ(QUESTIONS_CATALOG.activeBleeding, unresolvedNames);
  }
  if (ctx.medicationReconciliationStatus !== 'COMPLETE' && ctx.medicationReconciliationStatus !== 'EMPTY_CONFIRMED') {
    pushQ(QUESTIONS_CATALOG.medicationReconciliation, unresolvedNames);
  }
  if (!ctx.laboratoryVitals?.renalFunctionStability || String(ctx.laboratoryVitals.renalFunctionStability).toUpperCase() === 'UNKNOWN') {
    pushQ(QUESTIONS_CATALOG.renalFunctionStability, unresolvedNames);
  }
  if (ctx.crcl !== null && ctx.crcl >= 15 && ctx.crcl < 30 && ctx.indication === 'NVAF' && ctx.renalCautionConfirmed !== true) {
    pushQ(QUESTIONS_CATALOG.renalCautionConfirmed, ['Apixaban', 'Rivaroxaban']);
  }
  if (ctx.creatinineMgDl === null && ctx.crcl === null) {
    pushQ(QUESTIONS_CATALOG.serumCreatinine, unresolvedNames);
  }
  if (ctx.weightKg === null && (ctx.crcl === null || ctx.indication === 'NVAF')) {
    pushQ(QUESTIONS_CATALOG.weightKg, unresolvedNames);
  }
  if (
    ctx.hepaticSevere === false &&
    ctx.laboratoryVitals?.cirrhosis == null &&
    !ctx.childPugh &&
    ctx.additionalSafety?.hepaticCoagulopathy == null &&
    (!ctx.patient?.liverStatus || ['UNKNOWN', ''].includes(String(ctx.patient.liverStatus).trim().toUpperCase()))
  ) {
    pushQ(QUESTIONS_CATALOG.hepaticChildPugh, unresolvedNames);
  }
  if (ctx.crclLabConflict?.conflictDetected) {
    pushQ(QUESTIONS_CATALOG.renalLabConflict, unresolvedNames);
  }

  if (['DVT', 'PE'].includes(ctx.indication)) {
    if (!ctx.clinicalInfo?.treatmentPhase && !ctx.clinicalInfo?.apixabanTreatmentDay && !ctx.clinicalInfo?.rivaroxabanTreatmentDay) {
      pushQ(QUESTIONS_CATALOG.vtePhaseDay, ['Apixaban', 'Rivaroxaban']);
    }
    const leadDays = ctx.clinicalInfo?.initialParenteralDays;
    if (leadDays === undefined || leadDays === null || leadDays === '' || Number(leadDays) < 5) {
      pushQ(QUESTIONS_CATALOG.initialParenteralDays, ['Dabigatran', 'Edoxaban']);
    }
  }

  const extended = ctx.indication === 'EXTENDED_VTE' || (['DVT', 'PE'].includes(ctx.indication) && String(ctx.clinicalInfo?.treatmentPhase || '').toUpperCase() === 'EXTENDED');
  if (extended) {
    const priorDone = ctx.clinicalInfo?.priorVteTreatmentCompleted;
    const months = ctx.clinicalInfo?.completedTreatmentMonths;
    if (![true, 1, 'Yes', 'YES', 'true', 'TRUE', '1'].includes(priorDone)) {
      pushQ(QUESTIONS_CATALOG.priorVteTreatmentCompleted, ['Apixaban', 'Rivaroxaban', 'Dabigatran']);
    }
    if (months === undefined || months === null || months === '' || !Number.isFinite(Number(months)) || Number(months) < 6) {
      pushQ(QUESTIONS_CATALOG.completedTreatmentMonths, ['Apixaban', 'Rivaroxaban']);
    }
    if (!['LOW', 'STANDARD', 'HIGH'].includes(String(ctx.clinicalInfo?.extendedVteRecurrenceRisk || '').toUpperCase())) {
      pushQ(QUESTIONS_CATALOG.extendedVteRecurrenceRisk, ['Rivaroxaban']);
    }
  }

  const dabCard = cards.find((c) => c.drug === 'Dabigatran');
  const dabHasVerapamil = Array.isArray(ctx.medNames) && ctx.medNames.some((n) => String(n).toLowerCase().includes('verapamil'));
  const dabMandatoryReduced = (ctx.age !== null && ctx.age >= 80) || dabHasVerapamil;
  const dabExplicitBleedRisk = Boolean(
    ctx.additionalSafety?.euPradaxaGiCondition ||
    ctx.clinicalInfo?.hasbledBleeding === 'Yes' ||
    ctx.priorBleedingHistory
  );
  if (
    dabCard?.status === 'CONDITIONAL_DOSING' &&
    ctx.crcl !== null &&
    ctx.crcl >= 30 &&
    !dabMandatoryReduced &&
    !ctx.clinicalInfo?.dabigatranBleedSelection &&
    ((ctx.crcl <= 50) || (ctx.age !== null && ctx.age >= 75 && ctx.age < 80) || dabExplicitBleedRisk)
  ) {
    const q = dabExplicitBleedRisk
      ? {
          ...QUESTIONS_CATALOG.dabigatranBleedSelection,
          prompt: 'Documented GI or bleeding risk precludes standard 150 mg BID selection. Confirm 110 mg BID after individualized review.',
          options: QUESTIONS_CATALOG.dabigatranBleedSelection.options.filter((o) => o.value === 'PREFER_110'),
        }
      : QUESTIONS_CATALOG.dabigatranBleedSelection;
    pushQ(q, ['Dabigatran']);
  }

  const isSwitchingYes = cards.some((c) => c.switchingSummary?.requested);
  if (isSwitchingYes) {
    if (String(ctx.clinicalInfo?.currentAnticoagulant || '').toLowerCase() === 'warfarin' && !ctx.laboratoryVitals?.inr && !ctx.clinicalInfo?.inr) {
      pushQ(QUESTIONS_CATALOG.switchingInrAndTiming, unresolvedNames);
    }
    const missingTiming = cards.some((c) =>
      c.switchingSummary?.requiredChecks?.some((r) => r.toLowerCase().includes('date and time'))
    );
    if (missingTiming) {
      pushQ(QUESTIONS_CATALOG.lastDoseTiming, unresolvedNames);
    }
  }

  return {
    needed: questions.length > 0,
    totalQuestions: questions.length,
    questions,
  };
}
