/**
 * NOACare — Edoxaban reference rules (review candidate)
 *
 * Adult-only, label-reference / screening module. It is NOT a prescription engine.
 * It intentionally does not calculate or issue a patient-specific dose.
 *
 * USA: DailyMed SAVAYSA label record updated 10-Jul-2025.
 * EU: EMA Lixiana SmPC; uploaded user copy and EMA RMP v18.0 (31-Mar-2026)
 *     are supporting documents, but the RMP is NOT a substitute for the SmPC.
 * INDIA: approved Indian product information not verified — manual review only.
 *
 * LVT is outside the routine indication pathways configured here.
 */

export const EDOXABAN_RULE_VERSION = "0.1.0-review";

export const EDOXABAN_SOURCES = Object.freeze({
  INDIA: {
    title: "Indian edoxaban product information",
    version: null,
    verificationStatus: "NOT_VERIFIED",
    sections: ["4.1", "4.2", "4.3", "4.4", "4.5"],
    note: "No approved Indian product information has been verified. Do not apply US/EU dosing in India."
  },
  USA: {
    title: "DailyMed SAVAYSA (edoxaban) prescribing information",
    version: "Updated 10-Jul-2025",
    verificationStatus: "CURRENT_LABEL_LOCATED_PRODUCT_MATCH_REQUIRED",
    sections: ["1", "2", "4", "5", "7", "8"],
    note: "US label-specific adult NVAF and DVT/PE pathways. Confirm exact marketed product."
  },
  EU: {
    title: "EMA Lixiana Product Information / SmPC",
    version: "EMA product information located; verify current revision before release",
    verificationStatus: "SOURCE_LOCATED_VERIFY_CURRENT_PI",
    sections: ["4.1", "4.2", "4.3", "4.4", "4.5"],
    note: "EU label-specific adult NVAF and DVT/PE pathways. User's RMP v18.0 is not a substitute for the SmPC."
  }
});

export const edoxabanRules = Object.freeze({
  INDIA: Object.freeze({
    approvedAdultIndications: [],
    doseReference: null,
    status: "MANUAL_REVIEW_ONLY"
  }),
  USA: Object.freeze({
    approvedAdultIndications: ["NVAF", "DVT", "PE"],
    doseReference: Object.freeze({
      NVAF: Object.freeze({
        standard: "60 mg once daily when CrCl >50 to <=95 mL/min",
        reduced: "30 mg once daily when CrCl 15-50 mL/min",
        exclusion: "Do not use for NVAF when CrCl >95 mL/min",
        renalBelow15: "No dosing recommendation when CrCl <15 mL/min"
      }),
      DVT_PE: Object.freeze({
        standard: "60 mg once daily after 5-10 days of initial parenteral anticoagulation",
        reduced: "30 mg once daily if CrCl 15-50 mL/min, body weight <=60 kg, or a label-specified P-gp inhibitor is used",
        renalBelow15: "No dosing recommendation when CrCl <15 mL/min"
      })
    })
  }),
  EU: Object.freeze({
    approvedAdultIndications: ["NVAF", "DVT", "PE"],
    doseReference: Object.freeze({
      NVAF: Object.freeze({
        standard: "60 mg once daily",
        reduced: "30 mg once daily if ANY one applies: CrCl 15-50 mL/min, body weight <=60 kg, or a label-specified P-gp inhibitor"
      }),
      DVT_PE: Object.freeze({
        standard: "60 mg once daily after at least 5 days of parenteral anticoagulation",
        reduced: "30 mg once daily if ANY one applies: CrCl 15-50 mL/min, body weight <=60 kg, or a label-specified P-gp inhibitor"
      }),
      renalBelow15: "Not recommended when CrCl <15 mL/min"
    })
  })
});

const norm = (v) => String(v ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
const num = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function evaluateEdoxabanRules(input = {}) {
  const region = norm(input.region);
  const indication = norm(input.indication);
  const age = num(input.age);
  const crcl = num(input.crcl);
  const weight = num(input.weight);
  const flags = [];
  const add = (severity, code, message) => flags.push({ severity, code, message });

  if (!["INDIA", "USA", "EU"].includes(region)) {
    add("BLOCK", "REGION_REQUIRED", "Select India, USA or EU. No regional edoxaban rules have been applied.");
  }
  if (age === null || !Number.isInteger(age) || age < 18 || age > 120) {
    add("BLOCK", "ADULT_AGE_REQUIRED", "A valid adult age (18-120 years) is required. This release does not assess paediatric patients.");
  }
  if (!["NVAF", "DVT", "PE", "DVT_PE", "LVT"].includes(indication)) {
    add("REVIEW", "UNSUPPORTED_OR_MISSING_INDICATION", "Select a supported indication (NVAF, DVT or PE). Do not infer the indication.");
  }
  if (indication === "LVT") {
    add("REVIEW", "LVT_SPECIALIST_REVIEW", "LVT is outside the configured routine edoxaban indication pathways. Do not extrapolate NVAF or VTE dosing.");
  }
  if (region === "INDIA") {
    add("REVIEW", "INDIA_PI_NOT_VERIFIED", "No approved Indian edoxaban product information is configured. Do not use US/EU dose references for an Indian patient.");
  }
  if (crcl === null || crcl <= 0) {
    add("REVIEW", "CRCL_INVALID_OR_MISSING", "A valid positive Cockcroft-Gault CrCl is required. Do not treat missing, zero or invalid CrCl as normal renal function.");
  } else if (region === "USA" && indication === "NVAF" && crcl > 95) {
    add("BLOCK", "US_NVAF_CRCL_ABOVE_95", "US SAVAYSA labeling says not to use edoxaban for NVAF when CrCl is >95 mL/min because of reduced efficacy.");
  } else if ((region === "USA" || region === "EU") && crcl < 15) {
    add("BLOCK", "CRCL_BELOW_15", "The selected US/EU label does not provide a recommended dose below CrCl 15 mL/min (EU: not recommended).");
  } else if (region === "USA" && crcl >= 15 && crcl <= 50) {
    add("REVIEW", "RENAL_DOSE_REDUCTION_CHECK", "CrCl 15-50 mL/min is a label dose-reduction criterion. Verify indication-specific US dosing and all other reduction criteria.");
  } else if (region === "EU" && crcl >= 15 && crcl <= 50) {
    add("REVIEW", "RENAL_DOSE_REDUCTION_CHECK", "CrCl 15-50 mL/min is one EU dose-reduction criterion. Verify all reduction criteria.");
  }
  if (weight === null || weight <= 0) {
    add("REVIEW", "WEIGHT_MISSING", "Current body weight is required to assess edoxaban dose-reduction criteria.");
  } else if ((region === "USA" || region === "EU") && weight <= 60 && (indication === "DVT" || indication === "PE" || indication === "DVT_PE" || region === "EU")) {
    add("REVIEW", "LOW_BODY_WEIGHT_REDUCTION_CHECK", "Body weight <=60 kg is a dose-reduction criterion in the relevant US VTE / EU pathways. Verify the exact regional label and indication.");
  }
  if (!Array.isArray(input.concomitantMedications)) {
    add("REVIEW", "MEDICATION_LIST_MISSING", "Provide a complete medication list. P-gp inhibitor/inducer and bleeding-risk interaction screening is incomplete.");
  } else if (input.concomitantMedications.length === 0) {
    add("REVIEW", "MEDICATION_LIST_EMPTY_CONFIRM", "Medication list is empty. Confirm that reconciliation was completed rather than assuming no interacting medicines.");
  }
  if (input.activeBleeding === true) {
    add("BLOCK", "ACTIVE_PATHOLOGICAL_BLEEDING", "Active pathological bleeding is a contraindication in the US label; urgent clinician assessment is required.");
  } else if (input.activeBleeding !== false) {
    add("REVIEW", "BLEEDING_STATUS_MISSING", "Confirm active pathological bleeding status.");
  }
  if (input.mechanicalHeartValve === true || input.moderateSevereMitralStenosis === true) {
    add("REVIEW", "VALVE_DISEASE_NOT_RECOMMENDED", "US labeling does not recommend edoxaban in mechanical heart valves or moderate-to-severe mitral stenosis; clinician review required.");
  }
  if (input.triplePositiveAPS === true) {
    add("REVIEW", "TRIPLE_POSITIVE_APS", "Edoxaban is not recommended in triple-positive antiphospholipid syndrome under the US label; specialist review required.");
  }
  if (input.pregnant === true || input.breastfeeding === true) {
    add("REVIEW", "PREGNANCY_OR_BREASTFEEDING", "Pregnancy or breastfeeding requires specialist review; do not generate a dose recommendation.");
  }
  if (input.hepaticCoagulopathy === true) {
    add("BLOCK", "HEPATIC_COAGULOPATHY", "Hepatic disease associated with coagulopathy and clinically relevant bleeding risk requires exclusion/clinician assessment under the applicable label.");
  }
  if (flags.length === 0) {
    add("INFO", "NO_CONFIGURED_FLAG", "No configured flag was triggered. This does NOT establish that edoxaban is safe or appropriate; clinician review remains mandatory.");
  }
  const hasBlock = flags.some(f => f.severity === "BLOCK");
  const hasReview = flags.some(f => f.severity === "REVIEW");
  return {
    drug: "edoxaban",
    ruleVersion: EDOXABAN_RULE_VERSION,
    region: ["INDIA", "USA", "EU"].includes(region) ? region : null,
    indication: indication || null,
    status: hasBlock ? "BLOCK_AND_CLINICIAN_REVIEW" : hasReview ? "MANUAL_REVIEW_REQUIRED" : "NO_CONFIGURED_FLAG_CLINICAL_REVIEW_STILL_REQUIRED",
    flags,
    doseRecommendation: null,
    sourceSet: EDOXABAN_SOURCES[region] || null,
    disclaimer: "Reference-only decision support. No patient-specific dose is generated. Verify the current local product information, full medication list, renal function and clinician assessment. A missing alert is not proof of safety."
  };
}

export default edoxabanRules;
