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
    version: "Revised 10/2023; 43-page SAVAYSA US PI supplied in this project",
    verificationStatus: "UPLOADED_SOURCE_IDENTIFIED_PRODUCT_MATCH_AND_CURRENCY_CHECK_REQUIRED",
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

// Safety fields must be explicitly confirmed. Missing, blank and unrecognised
// values remain unknown; they must never be interpreted as a negative finding.
const clinicalBoolean = (value) => {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  const normalized = String(value ?? "").trim().toLowerCase();
  if (["yes", "y", "true", "1"].includes(normalized)) return true;
  if (["no", "n", "false", "0"].includes(normalized)) return false;
  return null;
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
  if (!["NVAF", "DVT", "PE", "DVT_PE", "LVT"].includes(indication) &&
      !(region === "EU" && indication === "EXTENDED_VTE")) {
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
  } else if (input.concomitantMedications.length === 0 &&
      String(input.medicationReconciliationStatus ?? "").trim().toUpperCase() !== "EMPTY_CONFIRMED") {
    add("REVIEW", "MEDICATION_LIST_EMPTY_CONFIRM", "Medication list is empty. Confirm that reconciliation was completed rather than assuming no interacting medicines. Use EMPTY_CONFIRMED only after explicitly confirming no concomitant medicines.");
  }
  // Direct-engine safety gates. These are intentionally enforced here as well
  // as in the shared adapter so this module cannot be mistaken for a complete
  // assessment when called independently.
  const safety = {
    activeBleeding: clinicalBoolean(input.activeBleeding),
    mechanicalHeartValve: clinicalBoolean(input.mechanicalHeartValve),
    moderateSevereMitralStenosis: clinicalBoolean(input.moderateSevereMitralStenosis),
    triplePositiveAPS: clinicalBoolean(input.triplePositiveAPS),
    pregnant: clinicalBoolean(input.pregnant),
    breastfeeding: clinicalBoolean(input.breastfeeding),
    hepaticCoagulopathy: clinicalBoolean(input.hepaticCoagulopathy),
    severeHypersensitivity: clinicalBoolean(input.severeHypersensitivity)
  };

  // Hepatic assessment: preserve jurisdiction-specific evidence boundaries.
  const childPughClass = String(input.childPughClass ?? "").trim().toUpperCase();
  const liverDisease = clinicalBoolean(input.liverDisease);
  const cirrhosis = clinicalBoolean(input.cirrhosis);
  const hepaticHistoryPresent = liverDisease === true || cirrhosis === true;
  const validChildPugh = ["A", "B", "C"].includes(childPughClass);

  // US SAVAYSA prescribing information, section 8.7.
  if (region === "USA") {
    if (validChildPugh && ["B", "C"].includes(childPughClass)) {
      add("BLOCK", "US_CHILD_PUGH_BC_NOT_RECOMMENDED",
        "US SAVAYSA prescribing information section 8.7: use in moderate or severe hepatic impairment (Child-Pugh B or C) is not recommended. Stop the routine edoxaban pathway and obtain clinician review.");
    } else if (hepaticHistoryPresent && !validChildPugh) {
      add("REVIEW", "US_CHILD_PUGH_ASSESSMENT_REQUIRED",
        "Liver disease or cirrhosis is reported, but a valid Child-Pugh class is unavailable. Complete and clinically verify hepatic assessment before interpreting edoxaban suitability.");
    }
  }

  if (region === "EU") {
    const tests = [
      ["ALT", input.alt, input.altUpperLimitNormal, (value, limit) => value > 2 * limit],
      ["AST", input.ast, input.astUpperLimitNormal, (value, limit) => value > 2 * limit],
      ["Total bilirubin", input.bilirubin, input.bilirubinUpperLimitNormal, (value, limit) => value >= 1.5 * limit]
    ];
    for (const [test, measured, upperLimit, exceeds] of tests) {
      if (measured == null || String(measured).trim() === '') continue;
      const result = typeof measured === "boolean" ? null : num(measured);
      const limit = typeof upperLimit === "boolean" ? null : num(upperLimit);
      if (result === null || result < 0 || limit === null || limit <= 0) {
        add("REVIEW", "EU_HEPATIC_TEST_UNINTERPRETABLE", `${test}: verify the measured result and its laboratory upper limit before interpreting EMA Lixiana eligibility.`);
      } else if (exceeds(result, limit)) {
        add("REVIEW", "EU_HEPATIC_TRIAL_EXCLUSION_REVIEW", `${test} meets the EMA Lixiana clinical study exclusion criterion. Confirm hepatic assessment before considering a dose.`);
      }
    }
  }

  // EU: conservative review only. Do not equate Child-Pugh classes
  // automatically with the SmPC's hepatic-impairment severity categories.
  if (region === "EU") {
    if (hepaticHistoryPresent && !validChildPugh) {
      add("REVIEW", "EU_HEPATIC_ASSESSMENT_INCOMPLETE",
        "Liver disease or cirrhosis is reported, but the hepatic assessment is incomplete. Confirm hepatic severity against the current EU product information.");
    } else if (validChildPugh) {
      add("REVIEW", "EU_CHILD_PUGH_REQUIRES_SEVERITY_REVIEW",
        "A Child-Pugh class is recorded. Confirm the actual hepatic-impairment severity against the current EU product information. Do not infer an SmPC severity category directly from the Child-Pugh class.");
    }
  }

  const regionalSafetyNote = region === "INDIA"
    ? "No Indian edoxaban product information is verified in this build; manual review is required."
    : region === "USA"
      ? "Verify against the current US FDA SAVAYSA prescribing information (label currency check required)."
      : region === "EU"
        ? "Verify against the current EU EMA Lixiana SmPC (revision check required)."
        : "Verify against the applicable current regional product information.";

  if (safety.activeBleeding === true) {
    add("BLOCK", "ACTIVE_PATHOLOGICAL_BLEEDING", `Active clinically significant/pathological bleeding is a contraindication. Stop routine assessment and obtain urgent clinician review. ${regionalSafetyNote}`);
  } else if (safety.activeBleeding === null) {
    add("REVIEW", "BLEEDING_STATUS_MISSING", "Active pathological bleeding status is missing or unknown. Confirm an explicit Yes or No before interpreting edoxaban suitability.");
  }

  if (safety.mechanicalHeartValve === true || safety.moderateSevereMitralStenosis === true) {
    add("REVIEW", "VALVE_DISEASE_NOT_RECOMMENDED", `Edoxaban is not recommended in patients with prosthetic mechanical heart valves or moderate-to-severe mitral stenosis. Specialist review is required. ${regionalSafetyNote}`);
  }
  if (safety.mechanicalHeartValve === null) {
    add("REVIEW", "MECHANICAL_HEART_VALVE_STATUS_UNKNOWN", "Mechanical/prosthetic heart-valve status is missing or unknown. Confirm an explicit Yes or No.");
  }
  if (safety.moderateSevereMitralStenosis === null) {
    add("REVIEW", "MITRAL_STENOSIS_STATUS_UNKNOWN", "Moderate/severe rheumatic mitral-stenosis status is missing or unknown. Confirm an explicit Yes or No.");
  }

  if (safety.triplePositiveAPS === true) {
    add("REVIEW", "TRIPLE_POSITIVE_APS", "DOACs including edoxaban are not recommended in patients with thrombotic antiphospholipid syndrome, particularly triple-positive APS. Specialist anticoagulation review is required.");
  } else if (safety.triplePositiveAPS === null) {
    add("REVIEW", "TRIPLE_POSITIVE_APS_STATUS_UNKNOWN", "Triple-positive antiphospholipid syndrome status is missing or unknown. Confirm the antibody profile; do not infer a negative result from a general APS history.");
  }

  if (safety.pregnant === true) {
    add("BLOCK", "PREGNANCY_CONTRAINDICATED", `Pregnancy requires stopping routine NOAC assessment and obtaining specialist review. ${regionalSafetyNote}`);
  } else if (safety.pregnant === null) {
    add("REVIEW", "PREGNANCY_STATUS_UNKNOWN", "Pregnancy status is missing or unknown. Confirm an explicit Yes or No where pregnancy assessment applies.");
  }

  if (safety.breastfeeding === true) {
    add("BLOCK", "BREASTFEEDING_CONTRAINDICATED", `Breastfeeding requires stopping routine NOAC assessment and obtaining specialist review. ${regionalSafetyNote}`);
  } else if (safety.breastfeeding === null) {
    add("REVIEW", "BREASTFEEDING_STATUS_UNKNOWN", "Breastfeeding status is missing or unknown. Confirm an explicit Yes or No where breastfeeding assessment applies.");
  }

  if (safety.hepaticCoagulopathy === true) {
    add("BLOCK", "HEPATIC_COAGULOPATHY", `Hepatic disease associated with coagulopathy and clinically relevant bleeding risk is a contraindication/exclusion. Stop routine assessment and obtain clinician review. ${regionalSafetyNote}`);
  } else if (safety.hepaticCoagulopathy === null) {
    add("REVIEW", "HEPATIC_COAGULOPATHY_STATUS_UNKNOWN", "Hepatic coagulopathy with clinically relevant bleeding risk is missing or unknown. Confirm an explicit Yes or No.");
  }

  if (safety.severeHypersensitivity === true) {
    add("BLOCK", "SEVERE_HYPERSENSITIVITY", `Severe hypersensitivity to edoxaban or formulation ingredients is a contraindication. Stop routine assessment and obtain clinician review. ${regionalSafetyNote}`);
  } else if (safety.severeHypersensitivity === null) {
    add("REVIEW", "SEVERE_HYPERSENSITIVITY_STATUS_UNKNOWN", "Severe hypersensitivity to edoxaban or formulation ingredients is missing or unknown. Confirm an explicit Yes or No.");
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
