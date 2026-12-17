/**
 * NOACare Phase 9H — Dabigatran dose-candidate gate.
 *
 * Generates clinician-review candidates for scoped USA and EMA Pradaxa
 * adult hard-capsule pathways. India remains under source review.
 *
 * This module never prescribes, starts, stops, switches, or changes therapy.
 */
import { assessDabigatranOrthopaedicPlan } from './dabigatranOrthopaedicPlan.js';
import { evaluateDabigatranRules, DABIGATRAN_SOURCES, DABIGATRAN_RULE_VERSION } from './dabigatranRules.js';

const clean = (v) => String(v ?? '').trim();
const upper = (v) => clean(v).toUpperCase();
const numeric = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (!['number', 'string'].includes(typeof v) || (typeof v === 'string' && !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim()))) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const manual = (reason, ruleResult = null, extra = {}) => ({
  drug: 'dabigatran',
  status: 'MANUAL_REVIEW_REQUIRED',
  candidate: null,
  reason,
  flags: ruleResult?.flags ?? [],
  ruleVersion: DABIGATRAN_RULE_VERSION,
  sourceSet: ruleResult?.sourceSet ?? null,
  requiresClinicianApproval: true,
  automatedPrescribing: false,
  ...extra
});

function resolveIndication(value) {
  const v = upper(value).replace(/[\s-]+/g, '_');
  if (['NVAF', 'AF', 'ATRIAL_FIBRILLATION', 'NON_VALVULAR_AF'].includes(v)) return 'NVAF';
  if (['DVT', 'PE', 'VTE', 'DVT_PE'].includes(v)) return 'DVT_PE';
  if (v === 'EXTENDED_VTE') return 'EXTENDED_VTE';
  if (['LVT', 'LV_THROMBUS', 'LEFT_VENTRICULAR_THROMBUS'].includes(v)) return 'LVT';
  return v || null;
}

function hasResolvedNegativePair(values) {
  return Array.isArray(values) &&
    values.length === 2 &&
    values.every(v => v === false || ['NO', 'FALSE', '0'].includes(upper(v)));
}

/**
 * Required explicit fields:
 * - activeBleedingAnswers: exactly two independent No responses
 * - severeHypersensitivity, mechanicalHeartValve, triplePositiveAPS,
 *   pregnant, breastfeeding: explicit false/No
 * - crclMethod: COCKCROFT_GAULT
 * - medicationReconciliationStatus: COMPLETE or EMPTY_CONFIRMED
 * - medications: array; unresolvedMedicationCount: 0
 *
 * VTE treatment additionally requires parenteralLeadInDays (5-10).
 * Extended VTE requires priorVteTreatmentCompleted === true.
 */
export function evaluateDabigatranDoseCandidate(input = {}) {
  const region = upper(input.region);
  const indication = resolveIndication(input.indication);
  const crcl = numeric(input.crcl);
  const age = numeric(input.age);

  if (!['INDIA', 'USA', 'EU'].includes(region)) {
    return manual('Select a supported region: India, USA or EU.');
  }

  const ruleInput = {
    ...input,
    region,
    indication,
    activeBleeding: hasResolvedNegativePair(input.activeBleedingAnswers) ? false :
      (Array.isArray(input.activeBleedingAnswers) && input.activeBleedingAnswers.some(v => v === true || ['YES', 'TRUE', '1'].includes(upper(v))) ? true : null)
  };
  const ruleResult = evaluateDabigatranRules(ruleInput);

  if (!hasResolvedNegativePair(input.activeBleedingAnswers)) {
    return manual('Two independent active-bleeding questions must both be explicitly answered No.', ruleResult);
  }

  const explicitNoFields = [
    ['severeHypersensitivity', 'Confirm severe dabigatran hypersensitivity is No.'],
    ['mechanicalHeartValve', 'Confirm mechanical heart valve status is No.'],
    ['triplePositiveAPS', 'Confirm triple-positive antiphospholipid syndrome status is No.'],
    ['pregnant', 'Confirm pregnancy status is No.'],
    ['breastfeeding', 'Confirm breastfeeding status is No.']
  ];
  for (const [field, reason] of explicitNoFields) {
    if (!(input[field] === false || ['NO', 'FALSE', '0'].includes(upper(input[field])))) {
      return manual(reason, ruleResult);
    }
  }

  if (upper(input.crclMethod) !== 'COCKCROFT_GAULT') {
    return manual('CrCl must be documented as calculated using Cockcroft-Gault before dose-candidate generation.', ruleResult);
  }
  if (!Number.isInteger(age) || age < 18 || age > 120 || crcl === null || crcl <= 0) {
    return manual('Valid adult age and positive Cockcroft-Gault CrCl are required.', ruleResult);
  }
  if (!Array.isArray(input.medications)) {
    return manual('A reconciled medication array is required.', ruleResult);
  }
  const recon = upper(input.medicationReconciliationStatus);
  if (input.medications.length === 0 ? recon !== 'EMPTY_CONFIRMED' : recon !== 'COMPLETE') {
    return manual('Medication reconciliation must be explicitly complete (or EMPTY_CONFIRMED for an empty list).', ruleResult);
  }
  if (numeric(input.unresolvedMedicationCount ?? 0) !== 0) {
    return manual('Resolve every unidentified medication ingredient before generating a candidate.', ruleResult);
  }

  if (region === 'INDIA') {
    return manual('India candidate generation is disabled until current Indian marketing authorisation and the exact marketed Pradaxa product/presentation are independently confirmed.', ruleResult);
  }
  if (indication === 'ORTHO_VTEP') {
    if (input.ddiScreeningCompleted !== true ||
        !['no', 'false', '0'].includes(clean(input.liverDisease).toLowerCase()) ||
        !['no', 'false', '0'].includes(clean(input.cirrhosis).toLowerCase()) ||
        (ruleResult.flags || []).some(flag => upper(flag.severity) !== 'INFO' &&
          !(input.orthopaedicPradaxaPgpResolved === true && flag.code === 'PGP_INHIBITOR'))) {
      return manual('Resolve all renal, hepatic, bleeding and medication safety findings before reviewing this postoperative plan.', ruleResult);
    }
    const plan = assessDabigatranOrthopaedicPlan({ region, age, crcl, plan: input.orthopaedicPlan,
      capsuleStrength: input.orthopaedicPradaxaCapsuleStrength, medicationCount: input.medications.length,
      inhibitor: input.orthopaedicPradaxaPgpResolved === true ? clean(input.medications[0]).toLowerCase() : '',
      renalVerapamilSelection: input.orthopaedicPradaxaVerapamilDailySelected === true });
    if (!plan.dose) return manual(plan.reason, ruleResult);
    const { labelSection, ...candidate } = plan;
    const sourceSet = DABIGATRAN_SOURCES[region];
    return {
      drug: 'dabigatran', status: 'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',
      candidate: { ...candidate, drug: 'dabigatran', region, indication, route: 'Oral',
        treatmentPhase: input.orthopaedicPlan.stage, sourceSections: [labelSection], crclMlMin: crcl,
        requiresClinicianApproval: true, notAnOrder: true },
      reason: 'The postoperative candidate requires operating-team and prescriber verification.',
      flags: ruleResult.flags.map(flag => input.orthopaedicPradaxaPgpResolved && flag.code === 'PGP_INHIBITOR'
        ? { ...flag, severity: 'INFO', message: 'The EMA orthopedic inhibitor-specific assessment is reflected in this dose.' } : flag),
      sourceSet, ruleVersion: DABIGATRAN_RULE_VERSION,
      requiresClinicianApproval: true, automatedPrescribing: false
    };
  }
  if (region === 'EU' && input.euPradaxaLabelVerified !== true) {
    return manual('Confirm the exact marketed EMA Pradaxa hard capsules and the applicable current 110 mg or 150 mg SmPC.', ruleResult);
  }

  const euGiCondition = ['GASTRITIS', 'ESOPHAGITIS', 'GASTROESOPHAGEAL_REFLUX'].includes(input.euPradaxaGiCondition);
  if (region === 'EU' && clean(input.euPradaxaGiCondition) && !euGiCondition) {
    return manual('Verify the specific gastrointestinal condition before reviewing individualized dosing.', ruleResult);
  }
  const euIndividualized = region === 'EU' && crcl >= 30 &&
    (crcl <= 50 || (age >= 75 && age < 80) || euGiCondition || input.euPradaxaHighBleedingRiskConfirmed === true);
  const euSelectionConfirmed = euIndividualized && input.euPradaxaIndividualizedReviewConfirmed === true &&
    input.medications.length === 0;
  if (region === 'EU') {
    if (input.euPradaxaClinicalReviewConfirmed !== true || input.ddiScreeningCompleted !== true) {
      return manual('Confirm adult labelled indication eligibility, exclusion of additional bleeding risks, and completed interaction screening.', ruleResult);
    }
    if (crcl < 30) {
      return manual('EMA Pradaxa is contraindicated at CrCl below 30 mL/min.', ruleResult);
    }
    if (euIndividualized && !euSelectionConfirmed) {
      return manual('Document the prescriber’s individual dose selection and verify the reconciled empty medication list for this pathway.', ruleResult);
    }
    if (age >= 80 && indication !== 'NVAF' && input.euPradaxaOlderVteReviewConfirmed !== true) {
      return manual('Confirm the older-adult VTE dose under the current EMA label and review the PK/PD basis with the prescriber.', ruleResult);
    }
    if (!['no', 'false', '0'].includes(clean(input.cirrhosis).toLowerCase())) {
      return manual('Confirm that cirrhosis is absent before generating an EU candidate.', ruleResult);
    }
  }

  if (!['NVAF', 'DVT_PE', 'EXTENDED_VTE'].includes(indication)) {
    return manual('This indication has no routine adult dabigatran dose-candidate pathway. LVT and unsupported indications require specialist review.', ruleResult);
  }

  const usRenalPgp = region === 'USA' && indication === 'NVAF' && crcl > 30 && crcl <= 50 &&
    input.usPradaxaRenalPgpResolved === true && input.ddiScreeningCompleted === true &&
    input.medications.length === 1 && ['dronedarone', 'ketoconazole'].includes(clean(input.medications[0]).toLowerCase());

  const euVerapamilIndication = indication === 'NVAF' ||
    (['DVT_PE', 'EXTENDED_VTE'].includes(indication) &&
      (age < 75 || (age >= 80 && input.euPradaxaOlderVteReviewConfirmed === true)) && input.euPradaxaVtePgpReviewConfirmed === true);
  const euVerapamil = region === 'EU' && euVerapamilIndication && input.euPradaxaVerapamilResolved === true &&
    input.ddiScreeningCompleted === true && input.medications.length === 1 &&
    clean(input.medications[0]).toLowerCase() === 'verapamil';

  let dose;
  let frequency = 'Twice daily';
  let labelSection = '2.2';
  let instructions = [];
  let pathwayReview = [];

  if (region === 'EU') {
    if (indication === 'DVT_PE') {
      const leadIn = numeric(input.parenteralLeadInDays);
      if (!Number.isInteger(leadIn) || leadIn < 5) {
        return manual('EMA DVT/PE treatment requires at least five documented days of parenteral anticoagulation.', ruleResult);
      }
      instructions.push(`Only after the documented ${leadIn}-day parenteral anticoagulant lead-in.`);
    } else if (indication === 'EXTENDED_VTE' && input.priorVteTreatmentCompleted !== true) {
      return manual('Confirm prior DVT/PE treatment before assessing continued recurrence prevention.', ruleResult);
    }
    dose = age >= 80 || euVerapamil ? '110 mg' : euSelectionConfirmed ? input.euPradaxaCapsuleStrength : '150 mg';
    if (euSelectionConfirmed && crcl <= 50 && age < 75 && dose === '110 mg' && input.euPradaxaHighBleedingRiskConfirmed !== true) {
      return manual('Confirm the prescriber identified high bleeding risk before assessing a reduced dose for moderate renal impairment.', ruleResult);
    }
    if (input.euPradaxaHighBleedingRiskConfirmed === true && dose !== '110 mg') {
      return manual('The documented high-bleeding-risk reduced pathway requires the confirmed 110 mg capsule.', ruleResult);
    }
    if (!['110 mg', '150 mg'].includes(dose)) {
      return manual('Verify a supported dose and matching marketed capsule strength.', ruleResult);
    }
    if (input.euPradaxaCapsuleStrength !== dose) {
      return manual('The verified EMA Pradaxa capsule strength does not match this label-derived pathway.', ruleResult);
    }
    labelSection = '4.1, 4.2 (adult SPAF/DVT/PE dose and duration tables)';
    pathwayReview.push('EMA adult NVAF or DVT/PE dose and duration pathway. Confirm capsule strength, patient factors and monitoring before any order.');
    if (euVerapamil && age >= 80 && indication !== 'NVAF') {
      instructions.push('Age and the verified oral verapamil exposure both support the same 110 mg twice-daily candidate. Do not apply a second reduction.');
    }
    if (euVerapamil) instructions.push('Take the verified dabigatran capsule and oral verapamil at the same time; confirm the regimen with the prescriber.');
    if (dose === '110 mg' && indication !== 'NVAF') {
      instructions.push('The EMA lower-dose DVT/PE recommendation is based on PK/PD analyses and was not studied in this clinical setting.');
    }
    if (age > 75 || crcl <= 80) instructions.push('Reassess CrCl at least annually and sooner when a decline is suspected.');
    const weightKg = numeric(input.weightKg);
    if (weightKg !== null && weightKg > 0 && weightKg < 50) {
      instructions.push('Close clinical surveillance is recommended for body weight below 50 kg. Weight alone does not change the EMA dose.');
    }
    if (crcl <= 50) instructions.push('Arrange close clinical surveillance for renal impairment and signs of bleeding or anaemia.');
    instructions.push('Swallow the hard capsule whole with water; it can be taken with or without food.');
    instructions.push(indication === 'NVAF' ? 'The label describes long-term therapy.'
      : 'Individualize duration based on recurrence and bleeding risk. For transient risk factors, the label describes a short course of at least three months.');
    if (euSelectionConfirmed) pathwayReview.push('Assessment reflects the prescriber’s submitted strength after individual thromboembolic and bleeding risk review.');
  } else if (indication === 'NVAF') {
    if (usRenalPgp) {
      dose = '75 mg';
      labelSection = '2.2, 2.4, 5.5, 7.1';
      pathwayReview.push('U.S. NVAF regimen for the verified inhibitor and moderate renal impairment.');
    } else if (crcl > 30) {
      dose = '150 mg';
      pathwayReview.push('US label NVAF regimen for CrCl >30 mL/min.');
    } else if (crcl >= 15 && crcl <= 30) {
      dose = '75 mg';
      labelSection = '2.2, 2.4';
      pathwayReview.push('US label NVAF renal regimen for CrCl 15-30 mL/min; prescriber must verify renal result, product label and interacting medicines.');
      // The underlying evaluator intentionally flags this specific renal pathway
      // for review. It is retained as a visible review note, not treated as a
      // block, provided no other non-informational flags remain.
    } else {
      return manual('US NVAF label provides no dosing recommendation for CrCl below 15 mL/min or dialysis.', ruleResult);
    }
  } else if (indication === 'DVT_PE') {
    const leadIn = numeric(input.parenteralLeadInDays);
    if (!Number.isInteger(leadIn) || leadIn < 5 || leadIn > 10) {
      return manual('US DVT/PE treatment requires a documented 5-10 day parenteral anticoagulant lead-in before the oral regimen.', ruleResult);
    }
    if (crcl <= 30) {
      return manual('US label provides no DVT/PE treatment dose recommendation at CrCl 30 mL/min or below.', ruleResult);
    }
    dose = '150 mg';
    instructions.push(`Only after the documented ${leadIn}-day parenteral anticoagulant lead-in.`);
    pathwayReview.push('US label DVT/PE treatment regimen after 5-10 days of parenteral anticoagulation.');
    labelSection = '1.2, 2.2';
  } else {
    if (input.priorVteTreatmentCompleted !== true) {
      return manual('US extended VTE recurrence-prevention pathway requires confirmation that the previous DVT/PE treatment course has been completed.', ruleResult);
    }
    if (crcl <= 30) {
      return manual('US label provides no recurrence-prevention dose recommendation at CrCl 30 mL/min or below.', ruleResult);
    }
    dose = '150 mg';
    pathwayReview.push('US label recurrence-prevention regimen after previous DVT/PE treatment.');
    labelSection = '1.3, 2.2';
  }

  if (region === 'USA') {
    instructions.push('Swallow the verified Pradaxa hard capsule whole. Opening, chewing, or breaking the capsule increases exposure; verify another plan with the prescriber if the patient cannot swallow it.');
    instructions.push('Assess renal function before treatment and reassess more frequently when a decline is suspected.');
  }

  const toleratedReviewCodes = new Set(
    region === 'USA' && indication === 'NVAF' && crcl >= 15 && crcl <= 30
      ? ['US_NVAF_RENAL_DOSE_REVIEW']
      : []
  );
  if (euSelectionConfirmed) toleratedReviewCodes.add('EU_NVAF_AGE_75_TO_79_INDIVIDUAL_ASSESSMENT');
  if (usRenalPgp) {
    toleratedReviewCodes.add('PGP_INHIBITOR');
    toleratedReviewCodes.add('US_NVAF_SPECIFIC_PGP_PATHWAY');
  }
  if (euVerapamil) {
    toleratedReviewCodes.add('PGP_INHIBITOR');
    toleratedReviewCodes.add('EU_NVAF_VERAPAMIL_110MG_CONSIDERATION');
  }
  const blockingOrReviewFlags = (ruleResult.flags || []).filter(flag =>
    upper(flag.severity) !== 'INFO' && !toleratedReviewCodes.has(flag.code)
  );
  if (blockingOrReviewFlags.length) {
    return manual('The dabigatran rule engine returned one or more unresolved clinical alerts. Resolve them before considering a dose candidate.', ruleResult, {
      unresolvedFlags: blockingOrReviewFlags
    });
  }

  const source = DABIGATRAN_SOURCES[region];
  const candidate = {
    drug: 'dabigatran',
    region,
    indication,
    dose,
    frequency,
    route: 'Oral',
    totalDailyDose: `${Number.parseInt(dose, 10) * 2} mg/day`,
    treatmentPhase: indication,
    ...(usRenalPgp ? {
      ruleId: 'DABIGATRAN_USA_NVAF_RENAL_PGP_REDUCTION',
      sourceReference: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9'
    } : region === 'EU' ? {
      ruleId: euSelectionConfirmed ? `DABIGATRAN_EU_${indication}_${euGiCondition ? 'GI_' : input.euPradaxaHighBleedingRiskConfirmed === true ? 'BLEEDING_RISK_' : ''}INDIVIDUALIZED` : indication === 'NVAF'
        ? (euVerapamil ? 'DABIGATRAN_EU_NVAF_VERAPAMIL' : age >= 80 ? 'DABIGATRAN_EU_NVAF_AGE_80' : 'DABIGATRAN_EU_NVAF_STANDARD')
        : `DABIGATRAN_EU_${indication}${euVerapamil ? '_VERAPAMIL' : age >= 80 ? '_AGE_80' : ''}`,
      sourceReference: 'https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf'
    } : {}),
    instructions,
    pathwayReview,
    sourceProfile: source.title,
    sourceVersion: source.version,
    sourceSections: region === 'USA' ? [labelSection, '2.4, 2.5'] : [labelSection],
    ruleVersion: DABIGATRAN_RULE_VERSION,
    crclMlMin: crcl,
    crclMethod: 'Cockcroft-Gault',
    requiresClinicianApproval: true,
    notAnOrder: true
  };

  return {
    drug: 'dabigatran',
    status: 'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',
    candidate,
    reason: 'A regional-label-based candidate passed the configured safety gates. The prescriber must independently verify the exact product label, indication, renal function, medicine list and patient record before any order.',
    flags: (ruleResult.flags || []).map(flag => euSelectionConfirmed && flag.code === 'EU_NVAF_AGE_75_TO_79_INDIVIDUAL_ASSESSMENT'
      ? { ...flag, severity: 'INFO', message: 'The prescriber’s individualized strength selection was recorded.' }
      : (usRenalPgp || euVerapamil) && toleratedReviewCodes.has(flag.code)
      ? { ...flag, severity: 'INFO', message: 'The verified product-specific P-gp interaction is reflected in the dose candidate.' }
      : flag),
    ruleVersion: DABIGATRAN_RULE_VERSION,
    sourceSet: source,
    requiresClinicianApproval: true,
    automatedPrescribing: false
  };
}

export default evaluateDabigatranDoseCandidate;
