
/**
 * NOACare - Dabigatran clinical reference rules
 *
 * Adult-only educational/CDSS reference module.
 * Not an autonomous prescribing engine.
 *
 * USA: FDA Pradaxa Prescribing Information.
 * EU: EMA Pradaxa Product Information / SmPC.
 * INDIA: Manual verification required; no verified Indian
 * brand-specific insert has been configured in this version.
 *
 * All dose information is reference information for clinician
 * verification. No treatment is automatically prescribed.
 */

export const DABIGATRAN_RULE_VERSION = "1.0.1-review";

export const DABIGATRAN_SOURCES = {
  INDIA: {
    title: "Indian dabigatran product information",
    version: null,
    sections: ["4.1", "4.2", "4.3", "4.4", "4.5"],
    verificationStatus: "NOT_VERIFIED",
    note: "Confirm the exact Indian marketed product insert before using any dose recommendation."
  },

  USA: {
    title: "FDA Pradaxa Prescribing Information",
    version: "DailyMed label record updated 06-Nov-2026 (generic capsule label; confirm exact marketed product)",
    sections: ["1", "2.2", "2.4", "2.6", "2.7", "2.8", "4", "5", "7"],
    verificationStatus: "SOURCE_IDENTIFIED",
    note: "US-specific recommendations. Do not transfer automatically to India or EU."
  },

  EU: {
    title: "EMA Pradaxa Summary of Product Characteristics",
    version: "EMA Pradaxa Product Information updated 28-Oct-2026",
    sections: ["4.1", "4.2", "4.3", "4.4", "4.5"],
    verificationStatus: "SOURCE_IDENTIFIED",
    note: "EU-specific recommendations. Confirm the latest authorised SmPC."
  }
};

const source = (region, section, detail = "") => ({
  region,
  documentTitle: DABIGATRAN_SOURCES[region].title,
  version: DABIGATRAN_SOURCES[region].version,
  section,
  detail,
  verificationStatus: DABIGATRAN_SOURCES[region].verificationStatus
});

const normalizeRegion = (value) => {
  const region = String(value ?? "").trim().toUpperCase();

  if (["INDIA", "IN"].includes(region)) return "INDIA";
  if (["USA", "US", "UNITED STATES"].includes(region)) return "USA";
  if (["EU", "EEA", "EUROPE", "EUROPEAN UNION"].includes(region)) return "EU";

  return null;
};

const normalizeIndication = (value) => {
  const indication = String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  if (["NVAF", "AF", "ATRIAL_FIBRILLATION", "NON_VALVULAR_AF"].includes(indication)) {
    return "NVAF";
  }

  if (["DVT", "PE", "VTE", "DVT_PE"].includes(indication)) {
    return "DVT_PE";
  }

  if (["LVT", "LV_THROMBUS", "LEFT_VENTRICULAR_THROMBUS"].includes(indication)) {
    return "LVT";
  }

  if (indication === "EXTENDED_VTE") return "EXTENDED_VTE";

  return indication || null;
};

const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const normalizeName = (value) =>
  String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

const containsAny = (name, aliases) => {
  const normalized = normalizeName(name);
  return aliases.some(alias => normalized.includes(normalizeName(alias)));
};

const PGP_INHIBITORS = [
  "dronedarone",
  "ketoconazole",
  "itraconazole",
  "cyclosporine",
  "ciclosporin",
  "verapamil",
  "amiodarone",
  "quinidine",
  "clarithromycin",
  "erythromycin",
  "tacrolimus"
];

const PGP_INDUCERS = [
  "rifampicin",
  "rifampin",
  "carbamazepine",
  "phenytoin",
  "phenobarbital",
  "phenobarbitone",
  "st john's wort",
  "hypericum perforatum"
];

const BLEEDING_RISK_MEDICINES = [
  "aspirin",
  "clopidogrel",
  "prasugrel",
  "ticagrelor",
  "ibuprofen",
  "naproxen",
  "diclofenac",
  "indomethacin",
  "ketorolac",
  "sertraline",
  "fluoxetine",
  "paroxetine",
  "citalopram",
  "escitalopram",
  "venlafaxine",
  "duloxetine"
];

const OTHER_ANTICOAGULANTS = [
  "warfarin",
  "apixaban",
  "rivaroxaban",
  "edoxaban",
  "heparin",
  "enoxaparin",
  "dalteparin",
  "fondaparinux"
];

export const dabigatranRules = {
  INDIA: {
    status: "MANUAL_VERIFICATION_REQUIRED",
    note: "Do not generate regional dose recommendations until the exact current Indian product insert is verified."
  },

  USA: {
    approvedAdultIndications: ["NVAF", "DVT", "PE", "EXTENDED_VTE", "HIP_REPLACEMENT_PROPHYLAXIS"],

    doses: {
      NVAF: {
        standard: "150 mg twice daily when CrCl >30 mL/min.",
        renal15to30: "75 mg twice daily when CrCl is 15-30 mL/min.",
        source: source("USA", "2.2")
      },

      DVT_PE: {
        standard: "150 mg twice daily after 5-10 days of parenteral anticoagulation, when CrCl >30 mL/min.",
        renal: "No dosing recommendation when CrCl is 30 mL/min or below.",
        source: source("USA", "2.2")
      },

      EXTENDED_VTE: {
        standard: "150 mg twice daily after previous DVT/PE treatment, when CrCl >30 mL/min.",
        renal: "No dosing recommendation when CrCl is 30 mL/min or below.",
        source: source("USA", "2.2")
      }
    },

    renal: {
      nvaf: "CrCl >30: 150 mg twice daily. CrCl 15-30: 75 mg twice daily. CrCl below 15 or dialysis: no dosing recommendation.",
      vte: "CrCl >30: 150 mg twice daily after required parenteral treatment. CrCl 30 or below: no dosing recommendation.",
      source: source("USA", "2.2, 2.4")
    },

    hepatic: {
      note: "Assess hepatic disease and bleeding risk against the current US prescribing information.",
      source: source("USA", "5, 8")
    }
  },

  EU: {
    approvedAdultIndications: ["NVAF", "DVT", "PE", "EXTENDED_VTE", "HIP_REPLACEMENT_PROPHYLAXIS"],

    doses: {
      NVAF: {
        standard: "150 mg twice daily is the standard adult regimen.",
        reduced: "110 mg twice daily is recommended for specified patient groups, including age 80 years or older, and with concomitant verapamil. Other individual bleeding-risk situations require label-based assessment.",
        source: source("EU", "4.2")
      },

      DVT_PE: {
        standard: "150 mg twice daily after at least 5 days of parenteral anticoagulation.",
        reduced: "110 mg twice daily may be considered in specified patients with increased bleeding risk, according to the SmPC.",
        source: source("EU", "4.2")
      },

      EXTENDED_VTE: {
        standard: "150 mg twice daily for prevention of recurrent DVT/PE after initial treatment.",
        reduced: "110 mg twice daily may be considered in specified patients with increased bleeding risk.",
        source: source("EU", "4.2")
      }
    },

    renal: {
      below30: "Dabigatran is contraindicated when CrCl is below 30 mL/min.",
      source: source("EU", "4.2, 4.3, 4.4")
    },

    hepatic: {
      note: "Liver disease expected to have an impact on survival is a contraindication. Review hepatic status against the current SmPC.",
      source: source("EU", "4.3, 4.4")
    }
  }
};

/**
 * Interaction screening.
 * This is a limited curated list, not a comprehensive DDI database.
 */
export function getDabigatranInteractions(medications = []) {
  if (!Array.isArray(medications)) {
    return {
      valid: false,
      pgpInhibitors: [],
      pgpInducers: [],
      bleedingRiskMedicines: [],
      otherAnticoagulants: [],
      unparsedItems: []
    };
  }

  const names = medications.map(item => {
    if (typeof item === "string") return item.trim();
    return String(item?.genericName ?? item?.name ?? item?.ingredient ?? "").trim();
  });

  const validNames = names.filter(Boolean);

  return {
    valid: true,

    pgpInhibitors: validNames.filter(name =>
      containsAny(name, PGP_INHIBITORS)
    ),

    pgpInducers: validNames.filter(name =>
      containsAny(name, PGP_INDUCERS)
    ),

    bleedingRiskMedicines: validNames.filter(name =>
      containsAny(name, BLEEDING_RISK_MEDICINES)
    ),

    otherAnticoagulants: validNames.filter(name =>
      containsAny(name, OTHER_ANTICOAGULANTS)
    ),

    unparsedItems: names.filter(name => !name)
  };
}

/**
 * Main dabigatran evaluator.
 *
 * Required:
 * region, indication, age, crcl, medications
 *
 * This module flags label criteria. It does not prescribe or
 * automatically change the patient's anticoagulant dose.
 */
export function evaluateDabigatranRules(input = {}) {
  const region = normalizeRegion(input.region);
  const indication = normalizeIndication(input.indication);
  const age = toNumber(input.age);
  const crcl = toNumber(input.crcl);

  const flags = [];

  const add = (severity, code, message, evidence = null) => {
    flags.push({ severity, code, message, evidence });
  };

  if (age === null || !Number.isInteger(age) || age < 18 || age > 120) {
    add(
      "BLOCK",
      "ADULT_AGE_REQUIRED",
      "Valid adult age of 18-120 years is required. This release does not assess paediatric patients."
    );
  }

  if (!region) {
    add("BLOCK", "REGION_REQUIRED", "Select India, USA or EU.");
  }

  if (!indication) {
    add("REVIEW", "INDICATION_REQUIRED", "Select the confirmed clinical indication.");
  }

  if (indication === "LVT") {
    add(
      "REVIEW",
      "LVT_SPECIALIST_REVIEW",
      "LVT is not included in the routine approved adult indication pathways configured here. Do not apply NVAF or VTE dosing."
    );
  }

  if (crcl === null || crcl <= 0) {
    add(
      "REVIEW",
      "CRCL_REQUIRED",
      "Valid Cockcroft-Gault CrCl in mL/min is required."
    );
  }

  if (flags.some(flag => flag.severity === "BLOCK")) {
    return {
      drug: "dabigatran",
      ruleVersion: DABIGATRAN_RULE_VERSION,
      region,
      indication,
      status: "BLOCK_AND_CLINICIAN_REVIEW",
      flags,
      doseGenerated: false
    };
  }

  if (region === "INDIA") {
    add(
      "REVIEW",
      "INDIAN_LABEL_NOT_VERIFIED",
      "The Indian dabigatran product insert has not yet been verified. Do not use US or EU dose instructions as Indian recommendations.",
      source("INDIA", "All relevant sections")
    );
  }

  if (region === "USA" && crcl !== null) {
    if (indication === "NVAF") {
      if (crcl > 30) {
        add(
          "INFO",
          "US_NVAF_STANDARD_RENAL_RANGE",
          "US label reference: 150 mg twice daily for CrCl above 30 mL/min.",
          source("USA", "2.2")
        );
      } else if (crcl >= 15) {
        add(
          "REVIEW",
          "US_NVAF_RENAL_DOSE_REVIEW",
          "US label reference: 75 mg twice daily for CrCl 15-30 mL/min. Confirm all relevant label conditions and interactions.",
          source("USA", "2.2")
        );
      } else {
        add(
          "BLOCK",
          "US_NVAF_CRCL_BELOW_15",
          "No US dosing recommendation is provided for CrCl below 15 mL/min or dialysis.",
          source("USA", "2.2")
        );
      }
    }

    if (["DVT_PE", "EXTENDED_VTE"].includes(indication)) {
      if (crcl > 30) {
        add(
          "INFO",
          "US_VTE_RENAL_RANGE",
          "US label reference: 150 mg twice daily after the required initial parenteral anticoagulation for treatment; verify the relevant treatment phase.",
          source("USA", "1.2, 1.3, 2.2")
        );
      } else {
        add(
          "BLOCK",
          "US_VTE_CRCL_LIMIT",
          "US label: no dosing recommendation for DVT/PE treatment or recurrence prevention at CrCl 30 mL/min or below.",
          source("USA", "2.2, 2.4")
        );
      }
    }
  }

  if (region === "EU" && crcl !== null && crcl < 30) {
    add(
      "BLOCK",
      "EU_CRCL_BELOW_30",
      "EU product information contraindicates dabigatran when CrCl is below 30 mL/min.",
      source("EU", "4.2, 4.3")
    );
  }

  if (input.medications === undefined || !Array.isArray(input.medications)) {
    add(
      "REVIEW",
      "MEDICATION_LIST_REQUIRED",
      "Medication reconciliation is missing or invalid. Supply an array; an empty array means reconciliation was completed."
    );
  } else {
    const interactions = getDabigatranInteractions(input.medications);

    if (interactions.pgpInducers.length) {
      add(
        "HIGH",
        "PGP_INDUCER",
        `Potential P-gp inducer detected: ${interactions.pgpInducers.join(", ")}. These medicines may reduce dabigatran exposure. Review the selected regional label.`,
        region ? source(region, region === "EU" ? "4.5" : "5.5, 7") : null
      );
    }

    if (interactions.pgpInhibitors.length) {
      add(
        "REVIEW",
        "PGP_INHIBITOR",
        `Potential P-gp inhibitor detected: ${interactions.pgpInhibitors.join(", ")}. Management depends on region, indication and CrCl.`,
        region ? source(region, region === "EU" ? "4.2, 4.3, 4.5" : "2.4, 7") : null
      );

      if (region === "USA" && crcl !== null) {
        if (indication === "NVAF" && crcl >= 30 && crcl <= 50 &&
            interactions.pgpInhibitors.some(name =>
              containsAny(name, ["dronedarone", "ketoconazole"])
            )) {
          add(
            "HIGH",
            "US_NVAF_SPECIFIC_PGP_PATHWAY",
            "US NVAF label: with CrCl 30-50 mL/min, dronedarone or systemic ketoconazole requires the specific 75 mg twice-daily label pathway. Prescriber verification is essential.",
            source("USA", "2.4, 7.1")
          );
        }

        if (indication === "NVAF" && crcl < 30) {
          add(
            "HIGH",
            "US_NVAF_PGP_RENAL_RESTRICTION",
            "US label: avoid concomitant P-gp inhibitors in patients with CrCl 15-30 mL/min.",
            source("USA", "2.4, 7.1")
          );
        }

        if (["DVT_PE", "EXTENDED_VTE"].includes(indication) && crcl < 50) {
          add(
            "HIGH",
            "US_VTE_PGP_RENAL_RESTRICTION",
            "US label: avoid concomitant P-gp inhibitors for DVT/PE treatment or recurrence prevention when CrCl is below 50 mL/min.",
            source("USA", "2.4, 7.2")
          );
        }
      }
    }

    if (interactions.bleedingRiskMedicines.length) {
      add(
        "WARNING",
        "ADDITIVE_BLEEDING_RISK",
        `Potential additive bleeding risk medicines detected: ${interactions.bleedingRiskMedicines.join(", ")}. Review indication, necessity and bleeding risk.`,
        region ? source(region, region === "EU" ? "4.4, 4.5" : "5.2, 7") : null
      );
    }

    if (interactions.otherAnticoagulants.length) {
      add(
        "HIGH",
        "ANTICOAGULANT_OVERLAP",
        `Another anticoagulant detected: ${interactions.otherAnticoagulants.join(", ")}. Confirm whether this is a supervised transition and verify exact dose timing.`,
        region ? source(region, region === "EU" ? "4.2" : "2.6, 2.7") : null
      );
    }
  }

  if (input.activeBleeding === true) {
    add(
      "BLOCK",
      "ACTIVE_PATHOLOGICAL_BLEEDING",
      "Active pathological bleeding is a contraindication. Stop automated assessment and obtain urgent clinician review.",
      region ? source(region, region === "EU" ? "4.3" : "4") : null
    );
  }

  if (input.mechanicalHeartValve === true) {
    add(
      "BLOCK",
      "MECHANICAL_HEART_VALVE",
      "Dabigatran is contraindicated in patients with mechanical prosthetic heart valves requiring anticoagulation.",
      region ? source(region, region === "EU" ? "4.3" : "4") : null
    );
  }

  if (input.triplePositiveAPS === true) {
    add(
      "REVIEW",
      "TRIPLE_POSITIVE_APS",
      "DOACs are not recommended in triple-positive antiphospholipid syndrome. Specialist anticoagulation review is required.",
      region ? source(region, region === "EU" ? "4.4" : "5.6") : null
    );
  }

  if (input.pregnant === true || input.breastfeeding === true) {
    add(
      "REVIEW",
      "PREGNANCY_OR_BREASTFEEDING",
      "Pregnancy or breastfeeding requires specialist review. Do not use this module to select anticoagulation."
    );
  }

  if (region && DABIGATRAN_SOURCES[region].verificationStatus !== "SOURCE_IDENTIFIED") {
    add(
      "REVIEW",
      "SOURCE_VERIFICATION_REQUIRED",
      "The selected regional product information has not been verified for this rule set."
    );
  }

  const hasBlock = flags.some(flag => flag.severity === "BLOCK");
  const hasHigh = flags.some(flag => flag.severity === "HIGH");
  const hasReview = flags.some(flag =>
    ["REVIEW", "WARNING"].includes(flag.severity)
  );

  return {
    drug: "dabigatran",
    ruleVersion: DABIGATRAN_RULE_VERSION,
    region,
    indication,
    crcl,
    flags,
    status: hasBlock
      ? "BLOCK_AND_CLINICIAN_REVIEW"
      : hasHigh
        ? "HIGH_PRIORITY_CLINICIAN_REVIEW"
        : hasReview
          ? "MANUAL_REVIEW_REQUIRED"
          : "REFERENCE_CHECK_COMPLETED",
    doseGenerated: false,
    sourceSet: region ? DABIGATRAN_SOURCES[region] : null,
    disclaimer:
      "Educational clinical decision support only. No automatic dose is prescribed or changed. Verify the current local product information, patient factors, renal function, medicine list and institutional protocol. No configured interaction match does not establish safety."
  };
}

/**
 * Switching advice is intentionally not automated in this initial version.
 * Exact timing depends on indication, renal function and the anticoagulant pair.
 */
export function getDabigatranSwitchingAdvice() {
  return {
    status: "MANUAL_PROTOCOL_REQUIRED",
    message:
      "Verify the exact regional Pradaxa product information and the relevant anticoagulant-pair transition protocol. Confirm the last dose, next dose, renal function and indication. Do not infer switching times from another NOAC.",
    sources: {
      USA: source("USA", "2.6-2.7"),
      EU: source("EU", "4.2"),
      INDIA: source("INDIA", "4.2")
    }
  };
}

export default dabigatranRules;
