/**
 * NOACare Phase 9I — Edoxaban dose-candidate engine.
 *
 * Generates provisional, clinician-review candidates only for supported US/EU
 * label pathways. It never authorises treatment or generates switching advice.
 * India, LVT, uncertain P-gp status, incomplete lead-in, and unresolved safety
 * flags remain manual review.
 *
 * Evidence used:
 * - Uploaded SAVAYSA US PI, revised 10/2023: sections 1.1, 1.2, 2.1, 2.2,
 *   7.1-7.3, 8.7 and 14.2. Product/label currency must be confirmed before release.
 * - Uploaded EMA Lixiana SmPC: sections 4.1, 4.2, 4.3, 4.4, 4.5 and 5.1.
 *   Verify current EMA product-information revision before release.
 */
import { evaluateEdoxabanRules, EDOXABAN_RULE_VERSION, EDOXABAN_SOURCES } from './edoxabanRules.js';

export const EDOXABAN_CANDIDATE_ENGINE_VERSION = '0.2.0-review';

const norm = (v) => String(v ?? '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
const num = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  if (!['number', 'string'].includes(typeof v) || (typeof v === 'string' && !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim()))) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const isTrue = (v) => v === true || ['yes', 'true', '1'].includes(norm(v));

const EU_PGP_REDUCTION = new Set([
  'ciclosporin', 'cyclosporine', 'dronedarone', 'erythromycin', 'ketoconazole'
]);

// These agents are specifically described in the supplied US SAVAYSA label's
// Hokusai VTE study discussion. This is NOT a universal P-gp inhibitor list.
const US_VTE_LABEL_SHORT_TERM_PGP = new Set([
  'azithromycin', 'clarithromycin', 'erythromycin', 'itraconazole', 'ketoconazole'
]);
const US_VTE_LABEL_STUDY_PGP = new Set(['verapamil', 'quinidine', ...US_VTE_LABEL_SHORT_TERM_PGP]);
const RIFAMPIN_NAMES = new Set(['rifampin', 'rifampicin']);
const HIGH_BLEEDING_RISK_CO_MEDICATIONS = new Set([
  'warfarin', 'apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban',
  'heparin', 'unfractionated heparin', 'enoxaparin', 'dalteparin',
  'fondaparinux', 'clopidogrel', 'prasugrel', 'ticagrelor',
  'aspirin', 'acetylsalicylic acid', 'ibuprofen', 'naproxen',
  'diclofenac', 'ketorolac', 'celecoxib', 'sertraline', 'fluoxetine',
  'paroxetine', 'escitalopram', 'venlafaxine', 'duloxetine'
]);

function sourceSetFor(region) {
  if (region === 'USA') return {
    title: 'Uploaded SAVAYSA US Prescribing Information',
    version: 'Revised 10/2023 (uploaded copy)',
    verificationStatus: 'PRODUCT_MATCH_AND_CURRENT_LABEL_CHECK_REQUIRED',
    sections: ['1.1', '1.2', '2.1', '2.2', '7.1', '7.2', '7.3', '8.6', '8.7', '8.8', '14.2']
  };
  if (region === 'EU') return {
    title: 'Uploaded EMA Lixiana Summary of Product Characteristics',
    version: 'EMA English product information updated 27 August 2025',
    verificationStatus: 'CURRENT_EMA_REVISION_CHECK_REQUIRED',
    sections: ['4.1', '4.2', '4.3', '4.4', '4.5', '5.1']
  };
  return EDOXABAN_SOURCES.INDIA;
}

function medicationNames(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((m) => {
    if (typeof m === 'string') return [norm(m)];
    if (!m || typeof m !== 'object') return [];
    const vals = [
      m.genericName, m.active_ingredient, m.activeIngredient,
      m.ingredient, m.name, m.displayName,
      ...(Array.isArray(m.ingredients) ? m.ingredients.map(x =>
        typeof x === 'string' ? x : x?.name || x?.genericName || x?.ingredient
      ) : [])
    ];
    return vals.map(norm).filter(Boolean);
  });
}

function result(status, flags, extra = {}) {
  return {
    drug: 'edoxaban',
    engineVersion: EDOXABAN_CANDIDATE_ENGINE_VERSION,
    ruleVersion: EDOXABAN_RULE_VERSION,
    candidateGenerated: false,
    candidate: null,
    status,
    flags,
    requiresClinicianReview: true,
    actionable: false,
    ...extra
  };
}

/**
 * Required input:
 * region, indication, age, crcl (Cockcroft-Gault mL/min), weight (kg),
 * concomitantMedications (array), medicationReconciliationStatus
 * ('COMPLETE' or 'EMPTY_CONFIRMED'), all safety booleans explicitly true/false.
 *
 * VTE additionally requires parenteralLeadInCompleted=true and
 * parenteralLeadInDays. `unclassifiedPgpInhibitorPresent=true` fails closed.
 */
export function generateEdoxabanDoseCandidate(input = {}) {
  const regionRaw = norm(input.region);
  const region = ['us', 'usa', 'united states'].includes(regionRaw) ? 'USA'
    : ['eu', 'eea', 'europe', 'european union'].includes(regionRaw) ? 'EU'
    : ['in', 'india'].includes(regionRaw) ? 'INDIA' : '';
  const indicationRaw = norm(input.indication);
  const indication = indicationRaw === 'dvt pe' || indicationRaw === 'vte' ? 'DVT_PE'
    : indicationRaw.toUpperCase();

  const flags = [];
  const review = (code, message) => flags.push({ severity: 'REVIEW', code, message });
  const block = (code, message) => flags.push({ severity: 'BLOCK', code, message });

  if (!region) return result('MANUAL_REVIEW_REQUIRED', [
    { severity: 'BLOCK', code: 'REGION_REQUIRED', message: 'Select India, USA or EU.' }
  ]);
  if (region === 'INDIA') return result('MANUAL_REVIEW_REQUIRED', [
    { severity: 'REVIEW', code: 'INDIA_EDOXABAN_PI_NOT_VERIFIED', message: 'No approved Indian edoxaban product information is verified in this project. Do not import US/EU doses into India.' }
  ], { sourceSet: EDOXABAN_SOURCES.INDIA });

  const extendedTreatment = region === 'EU' && indication === 'EXTENDED VTE';
  if (!['NVAF', 'DVT', 'PE', 'DVT_PE'].includes(indication) && !extendedTreatment) {
    return result('MANUAL_REVIEW_REQUIRED', [
      { severity: 'REVIEW', code: indication === 'LVT' ? 'LVT_SPECIALIST_REVIEW' : 'INDICATION_UNSUPPORTED', message: 'Only NVAF, DVT and PE pathways are configured. LVT and other indications require specialist review.' }
    ], { sourceSet: sourceSetFor(region) });
  }
  if (extendedTreatment &&
      (input.priorVteTreatmentCompleted !== true || norm(input.currentAnticoagulant) !== 'edoxaban')) {
    review('EU_EDOXABAN_EXTENDED_COURSE_NOT_CONFIRMED', 'Confirm completion of the prior course and verify that the current treatment is edoxaban before assessing continued prevention of recurrence.');
  }
  if (indication !== 'NVAF' && input.parenteralLeadInCompleted !== true) {
    review('PARENTERAL_LEAD_IN_NOT_CONFIRMED', 'For DVT/PE, document completion of the required initial parenteral anticoagulation before considering edoxaban.');
  }
  if (indication !== 'NVAF') {
    const days = num(input.parenteralLeadInDays);
    if (!Number.isInteger(days)) review('PARENTERAL_LEAD_IN_DAYS_MISSING', 'Enter the completed whole number of days of initial parenteral anticoagulation.');
    else if (region === 'USA' && (days < 5 || days > 10)) {
      review('US_PARENTERAL_LEAD_IN_OUTSIDE_LABEL_WINDOW', 'The supplied US SAVAYSA label specifies 5–10 days of initial parenteral anticoagulation.');
    } else if (region === 'EU' && days < 5) {
      review('EU_PARENTERAL_LEAD_IN_BELOW_5_DAYS', 'The supplied EU Lixiana SmPC requires at least 5 days of initial parenteral anticoagulation.');
    }
  }

  const medicationList = input.concomitantMedications;
  const names = medicationNames(medicationList);
  const reconciliation = String(input.medicationReconciliationStatus ?? '').trim().toUpperCase();
  if (!Array.isArray(medicationList)) {
    review('MEDICATION_LIST_MISSING', 'A complete medication list is required.');
  } else if (medicationList.length === 0 && reconciliation !== 'EMPTY_CONFIRMED') {
    review('MEDICATION_LIST_EMPTY', 'No medicines were supplied. Confirm medication reconciliation explicitly.');
  } else if (medicationList.length > 0 && reconciliation !== 'COMPLETE') {
    review('MEDICATION_RECONCILIATION_UNCONFIRMED', 'A nonempty list requires complete medication reconciliation.');
  } else if (medicationList.some(medicine => medicationNames([medicine]).filter(Boolean).length === 0)) {
    review('MEDICATION_INGREDIENT_UNRESOLVED', 'Identify every entered medicine before reviewing an edoxaban dose.');
  }
  if (isTrue(input.unclassifiedPgpInhibitorPresent)) {
    review('UNCLASSIFIED_PGP_INHIBITOR', 'A possible P-gp inhibitor is reported but cannot be matched confidently to the configured regional label list. Pharmacist review is required.');
  }
  if (names.some(name => RIFAMPIN_NAMES.has(name))) {
    review('RIFAMPIN_CONCOMITANT_USE', 'Rifampin/rifampicin is identified in the supplied product information as an interaction to avoid or requiring specialist review. Do not generate a routine edoxaban candidate.');
  }
  if (names.some(name => HIGH_BLEEDING_RISK_CO_MEDICATIONS.has(name))) {
    review('BLEEDING_RISK_CONCOMITANT_MEDICATION', 'The medication list contains another anticoagulant, antiplatelet, NSAID or SSRI/SNRI associated with increased bleeding risk. Complete interaction review before considering an edoxaban candidate.');
  }
  if (input.ddiScreeningCompleted !== true) {
    review('DDI_SCREENING_NOT_CONFIRMED', 'A completed drug-interaction screen is required before a candidate can be returned.');
  }

  // Require explicit safety answers in this standalone engine as well.
  const requiredSafetyAnswers = [
    'activeBleeding', 'mechanicalHeartValve', 'moderateSevereMitralStenosis',
    'triplePositiveAPS', 'pregnant', 'breastfeeding', 'hepaticCoagulopathy',
    'severeHypersensitivity', 'liverDisease', 'cirrhosis'
  ];
  for (const field of requiredSafetyAnswers) {
    if (typeof input[field] !== 'boolean') {
      review(`SAFETY_STATUS_UNKNOWN_${field.replace(/[A-Z]/g, c => `_${c.toUpperCase()}`).toUpperCase()}`,
        `The ${field} safety status must be explicitly confirmed Yes or No.`);
    }
  }

  const crcl = num(input.crcl);
  const weight = num(input.weight);
  const age = num(input.age);
  if (age === null || !Number.isInteger(age) || age < 18 || age > 120) block('ADULT_AGE_REQUIRED', 'A valid adult age (18–120 years) is required.');
  if (crcl === null || crcl <= 0) review('CRCL_REQUIRED', 'A valid Cockcroft–Gault CrCl in mL/min is required.');
  if (weight === null || weight <= 0) review('WEIGHT_REQUIRED', 'A current measured body weight in kg is required.');
  if (crcl !== null && crcl > 0 && crcl < 15) block('CRCL_BELOW_15', 'The supplied US/EU product information does not recommend edoxaban below CrCl 15 mL/min.');

  if (region === 'USA' && indication === 'NVAF' && crcl !== null && crcl > 95) {
    block('US_NVAF_CRCL_ABOVE_95', 'US SAVAYSA must not be used for NVAF when CrCl is >95 mL/min.');
  }

  const euHighCrcl = region === 'EU' && indication === 'NVAF' && input.euHighCrclAssessmentRequested === true;
  if (euHighCrcl && (crcl === null || crcl <= 50 || input.euHighCrclBalanceConfirmed !== true)) {
    review('EU_NVAF_HIGH_CRCL_INDIVIDUAL_REVIEW',
      'Verify the recorded renal assessment and document the individual thromboembolic and bleeding risk review with the prescriber.');
  }

  // Apply dose-reduction rules only after region and indication are established.
  let reductionReasons = [];
  if (crcl !== null && crcl >= 15 && crcl <= 50) reductionReasons.push('CRCL_15_TO_50');
  if (region === 'EU' && weight !== null && weight > 0 && weight <= 60) reductionReasons.push('WEIGHT_60KG_OR_LESS');
  if (region === 'USA' && indication !== 'NVAF' && weight !== null && weight > 0 && weight <= 60) reductionReasons.push('WEIGHT_60KG_OR_LESS');

  const euPgp = names.filter(name => EU_PGP_REDUCTION.has(name));
  if (region === 'EU' && euPgp.length) reductionReasons.push('EU_LABEL_PGP_INHIBITOR');
  const usVtePgp = names.filter(name => US_VTE_LABEL_STUDY_PGP.has(name));
  const usVteShortTerm = region === 'USA' && indication !== 'NVAF' &&
    usVtePgp.some(name => US_VTE_LABEL_SHORT_TERM_PGP.has(name));
  if (usVteShortTerm) {
    const verifiedExposure = input.usVteShortTermPgpExposure;
    if (crcl === null || crcl < 30 || input.concomitantMedications?.length !== 1 || usVtePgp.length !== 1 ||
        verifiedExposure?.confirmed !== true || verifiedExposure?.shortTerm !== true ||
        norm(verifiedExposure?.ingredient) !== usVtePgp[0] || norm(verifiedExposure?.route) !== 'oral') {
      review('US_VTE_SHORT_TERM_PGP_UNVERIFIED', 'Confirm CrCl of at least 30 mL/min, the single short-term oral inhibitor, exact ingredient and treatment plan before assessing the study-derived U.S. Savaysa reduction.');
    } else {
      reductionReasons.push('US_VTE_LABEL_STUDY_PGP_AGENT');
    }
  } else if (region === 'USA' && indication !== 'NVAF' && usVtePgp.length) {
    reductionReasons.push('US_VTE_LABEL_STUDY_PGP_AGENT');
  }

  // Do not reduce US NVAF dose for P-gp inhibitors: label section 7.3 says
  // clinical experience did not support dose reduction in NVAF.
  if (region === 'USA' && indication === 'NVAF' && names.some(name => US_VTE_LABEL_STUDY_PGP.has(name))) {
    // Informational only; this does not change the NVAF dose.
    flags.push({ severity: 'INFO', code: 'US_NVAF_PGP_NO_LABEL_DOSE_REDUCTION', message: 'The supplied US SAVAYSA label section 7.3 does not recommend dose reduction for P-gp inhibitor use in NVAF. Review the specific interaction and current label.' });
  }

  // The US label's NVAF reduction is renal-only; weight and P-gp criteria
  // are VTE criteria. EU applies all three criteria to NVAF and VTE.
  let doseMg = null;
  if (crcl !== null && crcl >= 15) {
    if (region === 'USA' && indication === 'NVAF') {
      if (crcl > 50 && crcl <= 95) doseMg = 60;
      else if (crcl >= 15 && crcl <= 50) doseMg = 30;
    } else {
      doseMg = reductionReasons.length ? 30 : 60;
    }
  }

  // Reuse the existing safety engine as an independent fail-closed gate.
  // It expects an explicit medication array and explicit Yes/No safety values.
  const ruleInput = {
    ...input,
    region,
    indication,
    concomitantMedications: input.concomitantMedications,
    age,
    crcl,
    weight
  };
  const ruleResult = evaluateEdoxabanRules(ruleInput);
  const ruleFlags = Array.isArray(ruleResult.flags) ? ruleResult.flags : [];
  const resolvedByCandidateEngine = new Set([
    'RENAL_DOSE_REDUCTION_CHECK',
    'LOW_BODY_WEIGHT_REDUCTION_CHECK'
  ]);
  for (const f of ruleFlags) {
    // These two existing rule alerts are explicitly resolved by the
    // indication/jurisdiction-specific dose-reduction calculation above.
    if (resolvedByCandidateEngine.has(f.code)) continue;
    if (f.severity === 'BLOCK' || f.severity === 'REVIEW') flags.push(f);
  }

  // De-duplicate without discarding different clinical messages.
  const uniqueFlags = [...new Map(flags.map(f => [`${f.severity}|${f.code}`, f])).values()];
  const hasBlocking = uniqueFlags.some(f => f.severity === 'BLOCK');
  const hasReview = uniqueFlags.some(f => f.severity === 'REVIEW');
  if (hasBlocking || hasReview || doseMg === null) {
    if (doseMg === null && !hasBlocking && !hasReview) {
      uniqueFlags.push({ severity: 'REVIEW', code: 'NO_DOSE_PATHWAY', message: 'No supported dose pathway matched the supplied patient data.' });
    }
    return result(hasBlocking ? 'BLOCK_AND_CLINICIAN_REVIEW' : 'MANUAL_REVIEW_REQUIRED',
      uniqueFlags, {
        sourceSet: sourceSetFor(region),
        sourceRuleVersion: ruleResult.ruleVersion,
        reductionReasons,
        disclaimer: 'No candidate is available because one or more required checks remain unresolved. Software output is not clinical validation.'
      });
  }

  const source = region === 'USA'
    ? {
        document: 'Uploaded SAVAYSA US Prescribing Information',
        revision: 'Revised 10/2023 (uploaded copy)',
        sections: indication === 'NVAF' ? ['1.1', '2.1', '2.3', '5.1', '7.3', '8.6'] : ['1.2', '2.2', '2.3', '7.1', '7.2', '7.3', '8.6', '8.8', '14.2'],
        currencyStatus: 'PRODUCT_MATCH_AND_CURRENT_LABEL_CHECK_REQUIRED'
      }
    : {
        document: 'Uploaded EMA Lixiana Summary of Product Characteristics',
        revision: 'EMA English product information updated 27 August 2025',
        sections: ['4.1', '4.2', '4.3', '4.4', '4.5', '5.1'],
        currencyStatus: 'CURRENT_EMA_REVISION_CHECK_REQUIRED'
      };

  return {
    drug: 'edoxaban',
    engineVersion: EDOXABAN_CANDIDATE_ENGINE_VERSION,
    ruleVersion: EDOXABAN_RULE_VERSION,
    candidateGenerated: true,
    status: 'CANDIDATE_REQUIRES_CLINICIAN_REVIEW',
    candidate: {
      dose: `${doseMg} mg`,
      doseMg,
      frequency: 'Once daily',
      route: 'Oral',
      indication: extendedTreatment ? 'EXTENDED_VTE' : indication,
      ...(reductionReasons.includes('EU_LABEL_PGP_INHIBITOR') || reductionReasons.includes('US_VTE_LABEL_STUDY_PGP_AGENT') ? {
        ruleId: usVteShortTerm ? 'EDOXABAN_USA_VTE_SHORT_TERM_PGP_REDUCTION' : `EDOXABAN_${region}_PGP_REDUCTION`,
        sourceReference: region === 'EU'
          ? 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=3'
          : 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66'
      } : input.verifiedNoExtraReduction === true ? {
        ruleId: `EDOXABAN_${region}_PGP_NO_EXTRA_REDUCTION`,
        sourceReference: region === 'EU'
          ? 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=7'
          : 'https://dailymed.nlm.nih.gov/dailymed/getFile.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66#page=16'
      } : extendedTreatment ? {
        ruleId: doseMg === 30 ? 'EDOXABAN_EU_EXTENDED_VTE_REDUCED' : 'EDOXABAN_EU_EXTENDED_VTE_STANDARD',
        sourceReference: 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=3'
      } : euHighCrcl ? {
        ruleId: 'EDOXABAN_EU_NVAF_HIGH_CRCL',
        sourceReference: 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=8'
      } : {}),
      instructions: [
        ...(input.verifiedNoExtraReduction === true ? ['Verified oral P-gp inhibitor requires no extra reduction in this indication. Recheck bleeding and renal function and repeat reconciliation after changes.'] : []),
        'Take with or without food. Review any difficulty swallowing with the prescriber or pharmacist so the verified product and appropriate administration route can be confirmed.',
        ...(usVteShortTerm ? ['Reassess the edoxaban dose when the temporary inhibitor ends. The U.S. label study returned to 60 mg once daily only when no other reduction criterion remained.'] : []),
        ...(region === 'EU' ? [
          'Verify liver function testing before initiation. The EMA label recommends periodic hepatic monitoring for treatment beyond one year.',
          ...(euHighCrcl ? ['The EMA label describes a trend toward decreased efficacy with increasing creatinine clearance. Confirm the individualized decision and reassess renal function and bleeding. Existing label reduction criteria still apply.'] : [])
        ] : [])
      ],
      region,
      reductionReasons,
      treatmentPhase: indication === 'NVAF' ? 'Long-term stroke/systemic embolism prevention'
        : extendedTreatment ? 'Continued prevention of recurrent DVT or PE'
        : 'After required initial parenteral anticoagulation',
      source
    },
    flags: uniqueFlags,
    requiresClinicianReview: true,
    actionable: false,
    sourceSet: sourceSetFor(region),
    disclaimer: 'Provisional label-derived decision-support candidate only. Not a prescription or treatment authorisation. Confirm current local product information, exact product, full DDI assessment, renal function, indication and clinician decision before use.'
  };
}

export default generateEdoxabanDoseCandidate;
