import { assessVascularPlan } from './xareltoVascularPlan.js';
import { assessMedicalProphylaxis, MEDICAL_PROPHYLAXIS } from './xareltoMedicalProphylaxis.js';
/**
 * NOACare - Rivaroxaban clinical reference rules
 *
 * IMPORTANT:
 * - This module is an educational/CDSS reference layer, not a prescription engine.
 * - It does not replace clinician review or the complete current local product label.
 * - Unknown/missing values are not treated as normal or negative.
 * - The rules below are deliberately limited to adult NVAF and adult DVT/PE pathways.
 * - LVT is not included as an approved indication in the regional product information
 *   represented here; it must go to specialist/manual review.
 *
 * Sources used for the initial rule set:
 * INDIA: Rivaxa Indian product information, Version 5.0, 30 May 2024.
 * USA: FDA Xarelto Prescribing Information, revised 03/2026.
 * EU: EMA Xarelto Product Information / SmPC (adult sections 4.1-4.5).
 *
 * Re-check the latest locally marketed product information before clinical deployment.
 */

export const RIVAROXABAN_RULE_VERSION = '1.2.1-review';

export const RIVAROXABAN_SOURCES = {
  INDIA: {
    title: 'RIVAXA (rivaroxaban) India Product Information, Version 5.0',
    version: '30-May-2024; hosted by Abbott SmartPack; product owner/marketing authorisation evidence must be independently confirmed',
    sections: ['4.1', '4.2', '4.3', '4.4', '4.5'],
    documentUrl: 'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf',
    verificationStatus: 'INDIA_BRAND_PI_LOCATED_REGULATORY_STATUS_PENDING',
    note: 'A 15-page Indian Rivaxa product-information document, Version 5.0 dated 30-May-2024, was located and reviewed. It supports the encoded adult NVAF, DVT/PE and elective hip/knee VTE-prophylaxis label-reference pathways. The user-uploaded file named xarelto latest india.pdf is not this document: it is an FDA US label, Reference ID 4299056. The Rivaxa PI is hosted by Abbott SmartPack; confirm the exact marketed brand, current Indian marketing authorisation and latest manufacturer-approved PI before enabling patient-specific recommendations. Keep manual clinician review.'
  },
  USA: {
    title: 'FDA Xarelto (rivaroxaban) Prescribing Information',
    version: 'DailyMed record updated 10-Sep-2026; major label changes 03/2026; re-verify current sections before release',
    sections: ['1', '2.1', '2.3', '4', '5.4', '5.5', '5.9', '7'],
    documentUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610',
    note: 'US FDA prescribing information; do not apply US-only indications to other regions.'
  },
  EU: {
    title: 'EMA Xarelto Product Information / Summary of Product Characteristics',
    version: 'EMA Xarelto Product Information last updated 22-Sep-2026; section-level re-verification required',
    sections: ['4.1', '4.2', '4.3', '4.4', '4.5'],
    documentUrl: 'https://www.ema.europa.eu/en/documents/product-information/xarelto-epar-product-information_en.pdf',
    note: 'EU product information; paediatric dosing is formulation/weight dependent and is not implemented here.'
  }
};

const source = (region, section, detail = '') => ({
  region,
  document: RIVAROXABAN_SOURCES[region].title,
  version: RIVAROXABAN_SOURCES[region].version,
  url: RIVAROXABAN_SOURCES[region].documentUrl,
  section,
  detail
});

/** Regional adult reference rules. Doses are label-reference values, not patient prescriptions. */
export const rivaroxabanRules = {
  INDIA: {
    approvedAdultIndications: ['NVAF', 'DVT', 'PE', 'ORTHOPAEDIC_VTE_PROPHYLAXIS'],
    doses: {
      NVAF: {
        standard: { dose: '20 mg once daily', condition: 'Adult NVAF; label dose when renal function does not require the specified reduction.' },
        renal30to49: { dose: '15 mg once daily', condition: 'CrCl 30-49 mL/min.' },
        source: source('INDIA', '4.1-4.2')
      },
      DVT_PE: {
        initial: { dose: '15 mg twice daily for 21 days', condition: 'Initial treatment of acute DVT or PE.' },
        maintenance: { dose: '20 mg once daily from day 22', condition: 'Continued treatment and prevention of recurrence.' },
        extended: { dose: '10 mg once daily', condition: 'After at least 6 months of DVT/PE treatment; 20 mg once daily may be considered for selected patients at high recurrence risk.' },
        renal15to49: { dose: 'Consider 15 mg once daily from day 22', condition: 'Only when bleeding risk outweighs recurrent DVT/PE risk; Indian label states this is based on PK modelling and has not been studied in this clinical setting.' },
        source: source('INDIA', '4.2')
      }
    },
    renal: {
      mild50to80: 'No dose adjustment specified for CrCl 50-80 mL/min.',
      moderate30to49: 'NVAF: 15 mg once daily. DVT/PE: 15 mg twice daily for first 3 weeks; thereafter consider 15 mg once daily only if bleeding risk outweighs recurrence risk.',
      severe15to29: 'Use with caution. DVT/PE: follow the label-specific 15 mg twice-daily initial phase; consider 15 mg once daily thereafter only if bleeding risk outweighs recurrence risk. NVAF dosing is not sufficiently specified for this range in the supplied Indian PI; manual review required.',
      below15: 'Use is not recommended when CrCl <15 mL/min.',
      source: source('INDIA', '4.2')
    },
    hepatic: {
      childPughA: 'No specific dose adjustment stated in the supplied Indian PI; assess clinically.',
      childPughB_C: 'Contraindicated when hepatic disease is associated with coagulopathy and clinically relevant bleeding risk, including Child-Pugh B and C cirrhosis.',
      source: source('INDIA', '4.2-4.3')
    },
    administration: {
      food: 'Take tablets with food. 15 mg and 20 mg doses must be taken with food.',
      missedDose: 'For once-daily treatment, take the missed dose immediately on the same day and continue the next day; do not double the dose on the same day. During the 15 mg twice-daily initial DVT/PE phase, take the missed dose to ensure 30 mg total for that day; two 15 mg tablets may be taken together as stated in the PI.',
      source: source('INDIA', '4.2')
    },
    switching: {
      VKA_TO_RIVAROXABAN: 'For DVT/PE, stop VKA and start rivaroxaban when INR is <=2.5. The supplied Indian PI excerpt does not provide an NVAF INR threshold; manual review required.',
      RIVAROXABAN_TO_VKA: 'Give VKA concurrently until INR >=2.0. During overlap, measure INR no earlier than 24 hours after the previous rivaroxaban dose and before the next dose. INR is reliable at least 24 hours after the last rivaroxaban dose.',
      PARENTERAL_TO_RIVAROXABAN: 'Stop parenteral anticoagulant and start rivaroxaban 0-2 hours before the next scheduled parenteral dose, or at discontinuation of continuous IV UFH.',
      RIVAROXABAN_TO_PARENTERAL: 'Give the first parenteral anticoagulant dose when the next rivaroxaban dose would have been due.',
      source: source('INDIA', '4.2')
    }
  },

  USA: {
    approvedAdultIndications: ['NVAF', 'DVT', 'PE', 'ORTHOPAEDIC_VTE_PROPHYLAXIS', 'ACUTELY_ILL_VTE_PROPHYLAXIS', 'CAD', 'PAD'],
    doses: {
      NVAF: {
        standard: { dose: '20 mg once daily with the evening meal', condition: 'CrCl >50 mL/min.' },
        renal: { dose: '15 mg once daily with the evening meal', condition: 'CrCl <=50 mL/min.' },
        source: source('USA', '2.1')
      },
      DVT_PE: {
        initial: { dose: '15 mg twice daily with food for 21 days', condition: 'Adult acute DVT/PE treatment.' },
        maintenance: { dose: '20 mg once daily with food', condition: 'After the first 21 days.' },
        extended: { dose: '10 mg once daily, with or without food', condition: 'After at least 6 months of standard anticoagulant treatment, if continued prevention is indicated.' },
        source: source('USA', '2.1')
      }
    },
    renal: {
      note: 'Calculate CrCl using actual body weight as directed by the US label. NVAF: 20 mg once daily if CrCl >50; 15 mg once daily if CrCl <=50. For DVT/PE treatment and recurrence prevention, the label dosing table permits use at CrCl >=15 mL/min, but patients with CrCl 15 to <30 were not well studied and require close bleeding surveillance; avoid when CrCl <15 mL/min.',
      below15: 'Avoid use when CrCl <15 mL/min.',
      source: source('USA', '2.1, 5.4, 8.6')
    },
    hepatic: {
      childPughB_C: 'Avoid use in Child-Pugh B or C hepatic impairment, or any hepatic disease associated with coagulopathy.',
      source: source('USA', '5.5, 8.7')
    },
    administration: {
      food: 'NVAF 15 mg and 20 mg doses: take with the evening meal. DVT/PE 15 mg and 20 mg doses: take with food. Extended 10 mg dose: with or without food.',
      source: source('USA', '2.1')
    },
    switching: {
      note: 'Use the complete current US label transition instructions for the indication and formulation. Do not substitute the Indian or EU VKA-to-rivaroxaban INR threshold.',
      source: source('USA', '2.3')
    }
  },

  EU: {
    approvedAdultIndications: ['NVAF', 'DVT', 'PE', 'ORTHOPAEDIC_VTE_PROPHYLAXIS', 'CAD', 'PAD', 'ACS'],
    doses: {
      NVAF: {
        standard: { dose: '20 mg once daily', condition: 'Adult NVAF.' },
        renal15to49: { dose: '15 mg once daily', condition: 'CrCl 15-49 mL/min.' },
        source: source('EU', '4.1-4.2')
      },
      DVT_PE: {
        initial: { dose: '15 mg twice daily for 21 days', condition: 'Initial treatment of acute DVT or PE.' },
        maintenance: { dose: '20 mg once daily from day 22', condition: 'Continued treatment and prevention of recurrence.' },
        extended: { dose: '10 mg once daily', condition: 'After at least 6 months of DVT/PE treatment when extended prevention is indicated.' },
        renal15to49: { dose: 'Consider 15 mg once daily instead of 20 mg once daily after the initial 3 weeks', condition: 'Only if assessed bleeding risk outweighs recurrent DVT/PE risk; this recommendation is based on PK modelling and was not studied in this clinical setting.' },
        source: source('EU', '4.2')
      }
    },
    renal: {
      mild50to80: 'No dose adjustment generally required solely for this renal range.',
      moderate30to49: 'NVAF: 15 mg once daily. DVT/PE: 15 mg twice daily for 3 weeks, then 20 mg once daily; consider 15 mg once daily if bleeding risk outweighs recurrence risk.',
      severe15to29: 'Use with caution. NVAF: 15 mg once daily. DVT/PE: use with caution; consider 15 mg once daily after the initial 3 weeks only if bleeding risk outweighs recurrence risk.',
      below15: 'Use is not recommended when CrCl <15 mL/min.',
      source: source('EU', '4.2, 4.4, 5.2')
    },
    hepatic: {
      childPughB_C: 'Contraindicated in hepatic disease associated with coagulopathy and clinically relevant bleeding risk, including Child-Pugh B and C cirrhosis.',
      source: source('EU', '4.3-4.4')
    },
    administration: {
      food: '15 mg and 20 mg tablets must be taken with food. Follow the formulation-specific product information for other strengths.',
      source: source('EU', '4.2')
    },
    switching: {
      note: 'EU product information has specific VKA and parenteral transition instructions. Use the exact current local SmPC and indication-specific INR threshold; do not import thresholds from another region.',
      source: source('EU', '4.2')
    }
  }
};

const normalizeRegion = (region) => {
  const value = String(region ?? '').trim().toUpperCase();
  if (['INDIA', 'IN'].includes(value)) return 'INDIA';
  if (['USA', 'US', 'UNITED STATES', 'UNITED STATES OF AMERICA'].includes(value)) return 'USA';
  if (['EU', 'EUROPE', 'EUROPEAN UNION', 'EEA'].includes(value)) return 'EU';
  return null;
};

const normalizeIndication = (indication) => {
  const value = String(indication ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (['NVAF', 'NON_VALVULAR_AF', 'NONVALVULAR_AF', 'ATRIAL_FIBRILLATION', 'AF'].includes(value)) return 'NVAF';
  if (value === 'ORTHO_VTEP') return 'ORTHOPAEDIC_VTE_PROPHYLAXIS';
  if (['DVT', 'PE', 'DVT_PE', 'VTE'].includes(value)) return 'DVT_PE';
  if (['LVT', 'LV_THROMBUS', 'LEFT_VENTRICULAR_THROMBUS'].includes(value)) return 'LVT';
  return value || null;
};

/**
 * Evaluates basic label-alignment flags. It intentionally does not calculate or
 * prescribe a dose. Missing inputs produce manual-review flags.
 *
 * @param {Object} input
 * @param {string} input.region INDIA | USA | EU
 * @param {string} input.indication NVAF | DVT | PE | LVT
 * @param {number|string} input.age Patient age in completed years; mandatory for Release 1 adult-only screening
 * @param {number} input.crcl Cockcroft-Gault CrCl in mL/min
 * @param {string} [input.childPugh] A | B | C
 * @param {string} [input.liverDisease] Yes | No | Unknown
 * @param {string} [input.cirrhosis] Yes | No | Unknown
 * @param {boolean} [input.pregnant]
 * @param {boolean} [input.breastfeeding]
 * @param {boolean} [input.activeBleeding]
 * @param {boolean} [input.hepaticCoagulopathy]
 * @param {string[]} [input.concomitantMedications]
 * @returns {{region: string|null, indication: string|null, status: string, flags: Array}}
 */

const normalizeClinicalBoolean = (value) => {
  if (!['boolean', 'number', 'string'].includes(typeof value)) return null;
  if (value === true || ["yes", "true", "1"].includes(String(value ?? "").trim().toLowerCase())) return true;
  if (value === false || ["no", "false", "0"].includes(String(value ?? "").trim().toLowerCase())) return false;
  return null;
};


function selectRivaroxabanDose({ region, indication, crcl, treatmentPhase, renalContinuationConfirmed, renalStandardConfirmed, usVteSevereRenalConfirmed, regionalSevereContinuation, regionalSevereInitialOrStandardExtended, extendedHighRiskConfirmed }) {
  const profile = rivaroxabanRules[region];
  if (!profile || !profile.doses) return null;

  if (indication === 'NVAF') {
    if (region === 'INDIA') {
      if (crcl >= 50) return { dose: '20 mg', frequency: 'Once daily', instruction: 'Take with food; follow the selected Indian product information.' };
      if (crcl >= 30 && crcl < 50) return { dose: '15 mg', frequency: 'Once daily', instruction: 'Take with food; follow the selected Indian product information.' };
      return null; // Indian NVAF CrCl 15-29 is not sufficiently specified in the configured source.
    }
    if (region === 'USA') {
      if (crcl > 50) return { dose: '20 mg', frequency: 'Once daily with the evening meal', instruction: 'Take with the evening meal.' };
      if (crcl >= 15) return { dose: '15 mg', frequency: 'Once daily with the evening meal', instruction: 'Take with the evening meal.' };
      return null;
    }
    if (region === 'EU') {
      if (crcl >= 50) return { dose: '20 mg', frequency: 'Once daily', instruction: 'Take with food.' };
      if (crcl >= 15) return { dose: '15 mg', frequency: 'Once daily', instruction: 'Take with food.' };
      return null;
    }
  }

  if (indication === 'DVT_PE') {
    if (treatmentPhase === 'INITIAL') {
      return { dose: '15 mg', frequency: 'Twice daily for 21 days', instruction: 'Take with food. Confirm this is the initial treatment phase and document the treatment start date.' };
    }
    if (treatmentPhase === 'CONTINUATION') {
      if (crcl < 30 && !usVteSevereRenalConfirmed && !regionalSevereContinuation) return null;
      if (['EU', 'INDIA'].includes(region) && crcl < 50) {
        if (renalContinuationConfirmed === renalStandardConfirmed) return null;
        if (renalStandardConfirmed) return {
          dose: '20 mg', frequency: 'Once daily', ruleId: `RIVAROXABAN_${region}_VTE_CONTINUATION_${regionalSevereContinuation ? 'SEVERE' : 'MODERATE'}_RENAL_STANDARD`,
          instruction: 'Take with food. The prescriber confirmed that bleeding risk does not outweigh recurrence risk and selected the standard continuation regimen.'
        };
        return {
          dose: '15 mg', frequency: 'Once daily',
          instruction: 'Take with food. The prescriber-confirmed reduction is based on PK modelling and was not studied in this clinical setting.',
          ...(regionalSevereContinuation ? { ruleId: `RIVAROXABAN_${region}_VTE_CONTINUATION_SEVERE_RENAL_PK_REDUCTION` } : {}),
          pkBasedRenalContinuation: true
        };
      }
      return { dose: '20 mg', frequency: 'Once daily', instruction: 'Take with food. This is the continuation phase after the initial 21 days.' };
    }
    if (treatmentPhase === 'EXTENDED') {
      if (extendedHighRiskConfirmed) {
        return {
          dose: '20 mg', frequency: 'Once daily', extendedHighRisk: true,
          ...(crcl < 50 ? { ruleId: `RIVAROXABAN_${region}_VTE_EXTENDED_HIGH_RISK_MODERATE_RENAL_STANDARD` } : {}),
          instruction: crcl < 50
            ? 'Take with food. The prescriber verified moderate renal impairment and confirmed that bleeding risk does not outweigh recurrence risk before selecting 20 mg for extended prevention.'
            : 'Take with food. Extended prevention follows at least six months of treatment. Reassess treatment duration and bleeding risk with the prescriber.'
        };
      }
      if (crcl < 30 && !usVteSevereRenalConfirmed && !regionalSevereInitialOrStandardExtended) return null;
      return { dose: '10 mg', frequency: 'Once daily', instruction: 'May be taken with or without food. Only consider after at least 6 months of standard anticoagulant treatment.' };
    }
  }
  return null;
}

export function evaluateRivaroxabanRules(input = {}) {
  const region = normalizeRegion(input.region);
  const recordedIndication = String(input.indication ?? '').trim().toUpperCase();
  const indication = normalizeIndication(input.indication);
  const flags = [];
  const add = (severity, code, message, evidence = null) => flags.push({ severity, code, message, evidence });

  // NOACare Release 1 supports adults aged 18 years and above only.
  // This gate deliberately returns before any adult indication, renal, hepatic,
  // bleeding or interaction rule can be interpreted for a child or unknown age.
  const ageRaw = input.age;
  const ageText = ageRaw === null || ageRaw === undefined ? '' : String(ageRaw).trim();
  const age = ageText === '' ? null : ['number', 'string'].includes(typeof ageRaw) ? Number(ageText) : NaN;
  const ageIsValid = age !== null && Number.isFinite(age) && Number.isInteger(age) && age >= 0 && age <= 120;

  if (age === null) {
    add('REVIEW', 'AGE_MISSING', 'Patient age is missing. Adult-only Rivaroxaban assessment cannot proceed until age is confirmed.');
  } else if (!ageIsValid) {
    add('BLOCK', 'AGE_INVALID', 'Patient age is invalid. Enter age as a whole number of completed years from 0 to 120; do not continue with adult dosing assessment.');
  } else if (age < 18) {
    add('BLOCK', 'PAEDIATRIC_PATIENT_NOT_SUPPORTED', 'Patient is under 18 years. NOACare Release 1 supports adults only. Adult Rivaroxaban rules and dosing pathways have been stopped; refer for specialist paediatric anticoagulation review.');
  }

  if (flags.length > 0) {
    const hasBlock = flags.some((flag) => flag.severity === 'BLOCK');
    return {
      drug: 'rivaroxaban',
      ruleVersion: RIVAROXABAN_RULE_VERSION,
      age,
      adultAssessmentAllowed: false,
      region,
      indication,
      status: hasBlock ? 'ADULT_ASSESSMENT_BLOCKED_SPECIALIST_REVIEW' : 'ADULT_AGE_CONFIRMATION_REQUIRED',
      flags,
      sourceSet: region ? RIVAROXABAN_SOURCES[region] : null,
      disclaimer: 'NOACare Release 1 is restricted to adults aged 18 years and above. No adult dose assessment has been performed. Confirm demographic data or obtain specialist review as appropriate.'
    };
  }

  if (!region) {
    add('BLOCK', 'REGION_REQUIRED', 'Select India, USA or EU before applying regional rivaroxaban rules.');
  }
  if (!indication) {
    add('REVIEW', 'INDICATION_REQUIRED', 'Indication is missing. Do not infer the indication.');
  }
  const knownIndications = ['NVAF', 'DVT', 'PE', 'DVT_PE', 'EXTENDED_VTE',
    'ORTHOPAEDIC_VTE_PROPHYLAXIS', 'ACUTELY_ILL_VTE_PROPHYLAXIS', 'CAD', 'PAD', 'ACS'];
  if (indication && !knownIndications.includes(indication)) {
    add('REVIEW', 'UNSUPPORTED_INDICATION',
      `Indication "${indication}" is not supported by this ruleset. No indication-specific assessment should be inferred.`);
  }

  if (indication === 'LVT') {
    add('REVIEW', 'LVT_NOT_IN_LABEL_SCOPE', 'LVT is not included in the adult approved indication lists encoded here. Do not apply NVAF or DVT/PE dosing; specialist review and a separate evidence pathway are required.');
  }

  const regionalRules = region ? rivaroxabanRules[region] : null;
  if (region === 'INDIA' && (input.indiaProduct?.profile !== 'RIVAXA' ||
      input.indiaProduct.currentLabelAndAuthorizationConfirmed !== true)) {
    add('REVIEW', 'INDIA_RIVAROXABAN_BRAND_PI_FOUND_REGULATORY_CONFIRMATION_PENDING',
      'RIVAXA India Product Information Version 5.0 dated 30-May-2024 was located (sections 4.1-4.5). The separately uploaded file named xarelto latest india.pdf is an FDA US label, not an Indian PI. Confirm the exact Indian marketed product, current marketing authorisation and latest approved PI before any patient-specific use. This module remains a label-reference screen and does not issue an autonomous dose.',
      source('INDIA', '4.1-4.5'));
  }
  if (regionalRules && indication && indication !== 'LVT') {
    const supported = regionalRules.approvedAdultIndications.includes(indication) ||
      (indication === 'DVT_PE' && regionalRules.approvedAdultIndications.includes('DVT'));
    if (!supported) {
      add('REVIEW', 'INDICATION_NOT_LISTED_FOR_REGION', `The indication ${indication} is not in the adult indication list configured for ${region}. Manual review required.`, source(region, region === 'INDIA' ? '4.1' : region === 'USA' ? '1' : '4.1'));
    }
  }

  const missingCrcl = input.crcl == null || (typeof input.crcl === 'string' && input.crcl.trim() === '');
  const crclValue = ['number', 'string'].includes(typeof input.crcl) && !missingCrcl ? Number(input.crcl) : NaN;
  const nvafSevereRenalConfirmed = ['USA', 'EU'].includes(region) && indication === 'NVAF' &&
    crclValue >= 15 && crclValue < 30 && input.nvafSevereRenalConfirmed === true;
  const usVteSevereRenalConfirmed = region === 'USA' && indication === 'DVT_PE' &&
    crclValue >= 15 && crclValue < 30 && input.usVteSevereRenalConfirmed === true;
  const regionalSevereContinuation = ['EU', 'INDIA'].includes(region) && indication === 'DVT_PE' &&
    crclValue >= 15 && crclValue < 30 &&
    ['TREATMENT', 'CONTINUATION'].includes(String(input.treatmentPhase).trim().toUpperCase()) &&
    Number.isSafeInteger(Number(input.treatmentDay)) && Number(input.treatmentDay) >= 22 &&
    input.regionalSevereContinuationConfirmed === true;
  const requestedVtePhase = String(input.treatmentPhase ?? '').trim().toUpperCase();
  const verifiedTreatmentDay = ['number', 'string'].includes(typeof input.treatmentDay) ? Number(input.treatmentDay) : NaN;
  const regionalSevereInitialOrStandardExtended = ['EU', 'INDIA'].includes(region) && indication === 'DVT_PE' &&
    crclValue >= 15 && crclValue < 30 && input.regionalSevereInitialOrStandardExtended === true &&
    ((['TREATMENT', 'INITIAL', ''].includes(requestedVtePhase) && Number.isSafeInteger(verifiedTreatmentDay) &&
      verifiedTreatmentDay >= 1 && verifiedTreatmentDay <= 21) ||
    (requestedVtePhase === 'EXTENDED' && input.extendedVteRecurrenceRisk === 'NOT_HIGH'));
  const usVascularOrOrthoSevereRenalConfirmed = region === 'USA' &&
    ['CAD', 'PAD', 'ORTHOPAEDIC_VTE_PROPHYLAXIS'].includes(indication) &&
    crclValue >= 15 && crclValue < 30 && input.usVascularOrOrthoSevereRenalConfirmed === true;
  const regionalOrthoSevereRenalConfirmed = ['EU', 'INDIA'].includes(region) &&
    indication === 'ORTHOPAEDIC_VTE_PROPHYLAXIS' && crclValue >= 15 && crclValue < 30 &&
    input.regionalOrthoSevereRenalConfirmed === true;
  const vascularDose = assessVascularPlan({ region, indication, crcl: crclValue,
    usSevereRenalConfirmed: usVascularOrOrthoSevereRenalConfirmed,
    plan: input.vascularPlan, aspirinDose: input.vascularAspirinDose, acsClopidogrel: input.acsClopidogrel });
  if (vascularDose?.reason) add('REVIEW', 'VASCULAR_PLAN_UNVERIFIED', vascularDose.reason,
    source(region, region === 'USA' ? '1.7–1.8, 2.1, 7.4' : '4.1–4.5'));
  const medicalDose = region === 'USA' && indication === MEDICAL_PROPHYLAXIS
    ? assessMedicalProphylaxis({ plan: input.medicalProphylaxis, crcl: crclValue, medications: input.concomitantMedications })
    : null;
  if (medicalDose?.reason) add('REVIEW', 'MEDICAL_PROPHYLAXIS_UNVERIFIED', medicalDose.reason, source('USA', '1.6, 2.1, 5.2, 5.4'));
  if (missingCrcl) {
    add('REVIEW', 'CRCL_MISSING', 'Cockcroft-Gault CrCl is missing. Renal dosing cannot be assessed.');
  } else if (!Number.isFinite(crclValue) || crclValue <= 0) {
    add('BLOCK', 'CRCL_INVALID', 'CrCl must be a finite value greater than zero. Check serum creatinine, age, weight and units.');
  } else {
    if (region === 'USA' && indication === 'NVAF' && crclValue <= 50 && crclValue >= 15) {
      add(crclValue >= 30 || nvafSevereRenalConfirmed ? 'INFO' : 'REVIEW', 'US_NVAF_RENAL_DOSE_CRITERION', 'US NVAF label renal-dose criterion met: CrCl <=50 mL/min. The labelled rivaroxaban dose is 15 mg once daily with the evening meal. Verify Cockcroft-Gault CrCl, indication and current US prescribing information; this flag is decision support, not an automatic prescription.', source('USA', '2.1'));
    }
    if (region && crclValue < 15) {
      add('BLOCK', 'CRCL_BELOW_15', 'CrCl is below 15 mL/min; rivaroxaban use is not recommended/should be avoided under the selected regional label.', regionalRules?.renal?.source ?? null);
    } else if (region && crclValue < 30) {
      add(nvafSevereRenalConfirmed || usVteSevereRenalConfirmed || regionalSevereContinuation || regionalSevereInitialOrStandardExtended || usVascularOrOrthoSevereRenalConfirmed || regionalOrthoSevereRenalConfirmed || medicalDose?.dose ? 'INFO' : 'REVIEW', 'SEVERE_RENAL_IMPAIRMENT', 'CrCl is 15 to <30 mL/min. Apply the selected region and indication-specific label carefully; enhanced bleeding-risk review is required.', regionalRules?.renal?.source ?? null);
    }
  }

  const liverDiseaseStatus = String(input.liverDisease ?? 'Unknown').trim().toLowerCase();
  const cirrhosisStatus = String(input.cirrhosis ?? 'Unknown').trim().toLowerCase();
  const knownHepaticDisease = liverDiseaseStatus === 'yes' || cirrhosisStatus === 'yes';
  const hepaticHistoryConfirmedAbsent = liverDiseaseStatus === 'no' && cirrhosisStatus === 'no';

  const childPugh = typeof input.childPugh === 'string' ? input.childPugh.trim().toUpperCase() : '';
  const invalidChildPugh = input.childPugh != null &&
    (typeof input.childPugh !== 'string' || (childPugh !== '' && !['A', 'B', 'C'].includes(childPugh)));
  if (['B', 'C'].includes(childPugh)) {
    add('BLOCK', 'CHILD_PUGH_B_OR_C', 'Child-Pugh B/C requires avoidance or is contraindicated under the regional product information encoded here. Confirm hepatic disease/coagulopathy and local label.', regionalRules?.hepatic?.source ?? null);
  } else if (invalidChildPugh || (!childPugh && knownHepaticDisease)) {
    add('REVIEW', 'CHILD_PUGH_REQUIRED', 'The Child-Pugh class is incomplete, invalid, or missing in a patient with reported hepatic disease or cirrhosis. Confirm class A, B or C before assessing a routine dose.', regionalRules?.hepatic?.source ?? null);
  } else if (!childPugh && !hepaticHistoryConfirmedAbsent) {
    add('REVIEW', 'HEPATIC_HISTORY_NOT_ASSESSED', 'Liver disease/cirrhosis history is unknown or incomplete. Clarify hepatic history; do not infer normal hepatic function.');
  } else if (!childPugh && hepaticHistoryConfirmedAbsent) {
    add('INFO', 'NO_KNOWN_CHRONIC_LIVER_DISEASE_REPORTED', 'No significant chronic liver disease or cirrhosis is reported. A Child-Pugh score is not required solely for this screen; reassess if clinical findings suggest hepatic impairment.');
  }

  const hepaticCoagulopathy = normalizeClinicalBoolean(input.hepaticCoagulopathy);
  if (hepaticCoagulopathy === true) {
    add('BLOCK', 'HEPATIC_COAGULOPATHY', 'Hepatic disease associated with coagulopathy and clinically relevant bleeding risk is a contraindication/avoid-use condition in the regional information encoded here.', regionalRules?.hepatic?.source ?? null);
  } else if (input.hepaticCoagulopathy != null && hepaticCoagulopathy === null) {
    add('REVIEW', 'HEPATIC_COAGULOPATHY_UNVERIFIED', 'Verify the recorded hepatic coagulopathy finding before assessing a dose.', regionalRules?.hepatic?.source ?? null);
  }
  const activeBleeding = normalizeClinicalBoolean(input.activeBleeding);
  if (activeBleeding === true) {
    add('BLOCK', 'ACTIVE_BLEEDING', 'Active clinically significant/pathological bleeding is a contraindication under the product information.');
  } else if (activeBleeding === null) {
    add('REVIEW', 'BLEEDING_STATUS_MISSING', 'Active pathological bleeding status is missing or unknown. Confirm an explicit Yes or No before completing assessment; no automated recommendation is permitted.');
  }
  if (normalizeClinicalBoolean(input.pregnant) === true || normalizeClinicalBoolean(input.breastfeeding) === true) {
    const pregnancySeverity = region === 'USA' ? 'REVIEW' : 'BLOCK';
    const pregnancyMessage = region === 'USA'
      ? 'Pregnancy or breastfeeding is present. The US label warns about pregnancy-related hemorrhage and requires individualized benefit-risk review; do not use this tool to recommend treatment.'
      : 'Pregnancy or breastfeeding is present. The supplied Indian PI and EU product information treat pregnancy/lactation as contraindicated; stop automated assessment and obtain clinician review.';
    add(pregnancySeverity, 'PREGNANCY_OR_BREASTFEEDING', pregnancyMessage, region ? source(region, region === 'INDIA' ? '4.3' : region === 'USA' ? '5.7, 8.1' : '4.3') : null);
  }

  // Normalize strings and medication objects consistently. String(object)
  // produces "[object Object]" and can silently bypass interaction screening.
  const meds = Array.isArray(input.concomitantMedications)
    ? input.concomitantMedications.map((medicine) => {
        if (typeof medicine === 'string') return medicine.trim().toLowerCase();
        if (!medicine || typeof medicine !== 'object') return '';
        return String(
          medicine.genericName ||
          medicine.ingredient ||
          medicine.name ||
          medicine.displayName ||
          ''
        ).trim().toLowerCase();
      }).filter(Boolean)
    : [];
  const strongDualInhibitors = ['ketoconazole', 'itraconazole', 'voriconazole', 'posaconazole', 'ritonavir'];
  const strongInducers = ['rifampicin', 'rifampin', 'phenytoin', 'carbamazepine', 'phenobarbital', 'phenobarbitone', "st john's wort", 'hypericum'];
  const interactingInhibitors = meds.filter((m) => strongDualInhibitors.some((drug) => m.includes(drug)));
  const interactingInducers = meds.filter((m) => strongInducers.some((drug) => m.includes(drug)));

  if (interactingInhibitors.length) {
    add('BLOCK', 'STRONG_PGP_CYP3A_INHIBITOR', `Potential strong combined P-gp/CYP3A inhibitor detected: ${interactingInhibitors.join(', ')}. Check the selected regional label; concomitant use is not recommended/should be avoided.`, region ? source(region, region === 'INDIA' ? '4.5' : region === 'USA' ? '7.2' : '4.5') : null);
  }
  if (interactingInducers.length) {
    add('BLOCK', 'STRONG_INDUCER', `Potential strong enzyme/P-gp inducer detected: ${interactingInducers.join(', ')}. May reduce rivaroxaban exposure and increase thrombotic risk; avoid or obtain specialist review under the selected label.`, region ? source(region, region === 'INDIA' ? '4.5' : region === 'USA' ? '7.3' : '4.5') : null);
  }

  if (!Array.isArray(input.concomitantMedications)) {
    add('REVIEW', 'MEDICATION_LIST_MISSING', 'Concomitant medication list was not supplied. Interaction screening is incomplete.');
  }

  if (flags.length === 0) {
    add('INFO', 'NO_CONFIGURED_FLAG', 'No configured rule flag was triggered. This does NOT establish that rivaroxaban is safe or appropriate; complete clinical review is still required.');
  }

  if (indication === 'DVT_PE' && recordedIndication !== 'DVT') {
    const unstablePE = normalizeClinicalBoolean(input.hemodynamicallyUnstablePE);
    if (unstablePE !== false) {
      add('REVIEW', 'PE_STABILITY_REVIEW', unstablePE
        ? 'Acute initiation is not recommended as an alternative to unfractionated heparin in haemodynamically unstable PE or when thrombolysis or embolectomy may be required.'
        : 'Document haemodynamic stability and whether thrombolysis or embolectomy is required before routine PE dose assessment.',
      region ? source(region, region === 'USA' ? '5.9' : '4.4') : null);
    }
  }

  const extendedRenalScope = crclValue >= 50 ||
    (crclValue >= 30 && crclValue < 50 && input.extendedModerateRiskBalanced === true);
  const extendedHighRiskConfirmed = ['EU', 'INDIA'].includes(region) &&
    input.extendedVteRecurrenceRisk === 'HIGH' && input.extendedHighRiskSelected === true && extendedRenalScope;
  let treatmentPhase = String(input.treatmentPhase ?? '').trim().toUpperCase();
  if (indication === 'DVT_PE') {
    if (treatmentPhase === 'EXTENDED') {
      const months = Number(input.completedTreatmentMonths);
      if (!['number', 'string'].includes(typeof input.completedTreatmentMonths) || !Number.isFinite(months) || months < 6) {
        add('REVIEW', 'EXTENDED_VTE_TREATMENT_INCOMPLETE', 'Confirm at least six months of completed standard anticoagulant treatment before selecting the recurrence-prevention regimen.');
      }
      if (['EU', 'INDIA'].includes(region) && input.extendedVteRecurrenceRisk !== 'NOT_HIGH' && !extendedHighRiskConfirmed) {
        add('REVIEW', `${region}_EXTENDED_VTE_RECURRENCE_RISK_REVIEW`, 'Document clinician assessment of recurrence risk. The high-risk 20 mg option requires explicit prescriber selection and a supported renal pathway.', source(region, '4.2'));
      }
    } else {
      const day = Number(input.treatmentDay);
      if (!['number', 'string'].includes(typeof input.treatmentDay) || !Number.isSafeInteger(day) || day < 1) {
        add('REVIEW', 'VTE_TREATMENT_DAY_REQUIRED', 'Enter a confirmed whole-number treatment day from the start of the rivaroxaban regimen.');
      } else {
        const derivedPhase = day <= 21 ? 'INITIAL' : 'CONTINUATION';
        if (treatmentPhase && treatmentPhase !== 'TREATMENT' && treatmentPhase !== derivedPhase) {
          add('REVIEW', 'VTE_TREATMENT_PHASE_CONFLICT', 'The treatment day conflicts with the selected rivaroxaban phase. Confirm the regimen timeline.');
        }
        treatmentPhase = derivedPhase;
      }
    }
  }

  let orthopaedicDose = null;
  if (indication === 'ORTHOPAEDIC_VTE_PROPHYLAXIS') {
    const plan = input.orthopaedicPlan;
    const recordedHours = plan?.hoursAfterSurgery;
    const hours = ['number', 'string'].includes(typeof recordedHours) ? Number(recordedHours) : NaN;
    const hip = plan?.procedure === 'HIP';
    if ((!hip && plan?.procedure !== 'KNEE') || !Number.isFinite(hours) || hours < 6 || hours > 10 ||
        plan?.haemostasisConfirmed !== true || plan?.neuraxialSafetyVerified !== true ||
        plan?.initialDoseConfirmed !== true || (crclValue < 30 && !usVascularOrOrthoSevereRenalConfirmed && !regionalOrthoSevereRenalConfirmed)) {
      add('REVIEW', 'ORTHO_FIRST_DOSE_UNVERIFIED', 'Verify elective replacement, haemostasis, neuraxial safety, initial dose at 6–10 hours and the supported renal pathway.');
    } else {
      const duration = region === 'USA' ? (hip ? '35 days' : '12 days') : (hip ? '5 weeks' : '2 weeks');
      orthopaedicDose = { dose: '10 mg', frequency: 'Once daily', ruleId: `RIVAROXABAN_${region}_ORTHO_${plan.procedure}${(usVascularOrOrthoSevereRenalConfirmed || regionalOrthoSevereRenalConfirmed) ? '_SEVERE_RENAL' : ''}`,
        instruction: `Take orally with or without food. First dose at 6–10 hours after surgery once haemostasis is established. Label duration: ${duration}. Confirm the course with the treating clinician.` };
    }
  }
  const hasBlock = flags.some((f) => f.severity === 'BLOCK');
  const hasReview = flags.some((f) => f.severity === 'REVIEW');
  const doseSelection = (!hasBlock && !hasReview)
    ? vascularDose ?? medicalDose ?? orthopaedicDose ?? selectRivaroxabanDose({
        region, indication, crcl: crclValue, treatmentPhase,
        renalContinuationConfirmed: input.renalContinuationConfirmed === true,
        renalStandardConfirmed: input.renalStandardConfirmed === true, usVteSevereRenalConfirmed, regionalSevereContinuation, regionalSevereInitialOrStandardExtended, extendedHighRiskConfirmed
      })
    : null;
  const doseGenerated = Boolean(doseSelection);
  if (!doseGenerated && !hasBlock && !hasReview) {
    add('REVIEW', 'DOSE_PATHWAY_NOT_RESOLVED', indication === 'DVT_PE'
      ? 'A confirmed DVT/PE treatment phase (INITIAL, CONTINUATION or EXTENDED) and supported renal pathway are required. No dose candidate was generated.'
      : 'No dose candidate is configured for this region, indication and renal-function combination. Manual clinician review is required.');
  }
  const finalHasReview = flags.some((f) => f.severity === 'REVIEW');
  return {
    drug: 'rivaroxaban',
    ruleVersion: RIVAROXABAN_RULE_VERSION,
    age,
    adultAssessmentAllowed: true,
    region,
    indication,
    status: hasBlock ? 'BLOCK_AND_CLINICIAN_REVIEW' : finalHasReview ? 'MANUAL_REVIEW_REQUIRED' : doseGenerated ? 'DOSE_SUGGESTION_AVAILABLE' : 'MANUAL_REVIEW_REQUIRED',
    dose: doseSelection?.dose ?? null,
    frequency: doseSelection?.frequency ?? null,
    doseGenerated,
    instructions: doseSelection ? [doseSelection.instruction, ...(nvafSevereRenalConfirmed ? [
      region === 'USA'
        ? 'The US label relies on pharmacokinetic extrapolation for NVAF below CrCl 30 mL/min. Verify the documented renal and bleeding surveillance plan with the prescriber.'
        : 'The EMA label advises caution because clinical data at CrCl 15 to below 30 mL/min are limited. Verify the documented renal and bleeding surveillance plan with the prescriber.'
    ] : []), ...(regionalOrthoSevereRenalConfirmed ? [
      'The applicable regional label advises caution in severe renal impairment because of increased exposure. Confirm the recorded renal and bleeding surveillance plan with the prescriber.'
    ] : []), ...(usVascularOrOrthoSevereRenalConfirmed ? [
      'The U.S. label has limited clinical data in this renal band. Verify the recorded renal and bleeding surveillance plan with the prescriber and evaluate signs of blood loss promptly.'
    ] : []), ...(usVteSevereRenalConfirmed || regionalSevereContinuation || regionalSevereInitialOrStandardExtended
      ? ['Clinical data at CrCl 15 to below 30 are limited. Observe closely and promptly evaluate signs or symptoms of blood loss. Reassess renal function and urgently review acute renal failure.'] : [])] : [],
    doseSource: doseGenerated ? source(region, nvafSevereRenalConfirmed ? (region === 'USA' ? '2.1, 5.4, 8.6' : '4.2, 4.4')
      : regionalOrthoSevereRenalConfirmed ? '4.2, 4.4'
      : usVascularOrOrthoSevereRenalConfirmed ? '2.1, 5.4, 8.6'
      : medicalDose?.dose ? '1.6, 2.1, 5.2, 5.4' : region === 'USA' ? '2.1' : '4.2') : null,
    doseRuleId: doseSelection?.ruleId ?? (doseSelection?.extendedHighRisk ? `RIVAROXABAN_${region}_VTE_EXTENDED_HIGH_RISK`
      : doseSelection?.pkBasedRenalContinuation ? `RIVAROXABAN_${region}_VTE_CONTINUATION_PK_REDUCTION`
      : doseGenerated && nvafSevereRenalConfirmed ? `RIVAROXABAN_${region}_NVAF_SEVERE_RENAL`
      : doseGenerated && indication === 'DVT_PE' ? `RIVAROXABAN_${region}_VTE_${treatmentPhase}${(usVteSevereRenalConfirmed || regionalSevereInitialOrStandardExtended) ? '_SEVERE_RENAL' : ''}`
      : doseGenerated && region === 'USA' && indication === 'NVAF' && crclValue <= 50 ? 'RIVAROXABAN_USA_NVAF_MODERATE_RENAL'
      : doseGenerated && region === 'INDIA' && indication === 'NVAF'
        ? (crclValue < 50 ? 'RIVAROXABAN_INDIA_NVAF_MODERATE_RENAL' : 'RIVAROXABAN_INDIA_NVAF_STANDARD') : null),
    treatmentPhase: doseGenerated && vascularDose ? vascularDose.treatmentPhase : doseGenerated && medicalDose ? medicalDose.treatmentPhase : doseGenerated && orthopaedicDose ? 'Initial postoperative prophylaxis' : indication === 'DVT_PE' ? treatmentPhase || null : null,
    flags,
    sourceSet: region ? RIVAROXABAN_SOURCES[region] : null,
    disclaimer: 'Decision-support reference only. Not a prescription or a substitute for clinician judgement. A missing alert is not proof of safety. Verify the latest local product information before use.'
  };
}

export default rivaroxabanRules;
