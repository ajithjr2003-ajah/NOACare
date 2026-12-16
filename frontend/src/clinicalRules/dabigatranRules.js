/**
 * NOACare - Dabigatran clinical reference rules
 *
 * Adult-only educational/CDSS reference module.
 * Not an autonomous prescribing engine.
 *
 * USA: FDA Pradaxa Prescribing Information.
 * EU: EMA Pradaxa Product Information / SmPC.
 * INDIA: Pradaxa India Product Information, revision 03-Jan-2020,
 * supplied by the user; current Indian marketing authorisation and
 * exact currently marketed presentation still require confirmation.
 *
 * All dose information is reference information for clinician
 * verification. No treatment is automatically prescribed.
 */

export const DABIGATRAN_RULE_VERSION = "1.1.0-review";

export const DABIGATRAN_SOURCES = {
  INDIA: {
    title: "PRADAXA (dabigatran etexilate) India Product Information; product owner Boehringer Ingelheim International GmbH",
    version: "Revision 03-Jan-2020; 37-page India Product Information supplied by the user",
    sections: ["4.1", "4.2", "4.3", "4.4", "4.5"],
    verificationStatus: "SOURCE_IDENTIFIED_REGULATORY_STATUS_PENDING",
    note: "Source identity is the supplied 37-page PRADAXA India Product Information, revision 03-Jan-2020. Its product owner is Boehringer Ingelheim International GmbH. Confirm current Indian marketing authorisation, exact marketed presentation and latest approved PI before enabling patient-specific recommendations. US renal dosing must not be imported."
  },

  USA: {
    title: "FDA Pradaxa Prescribing Information",
    version: "DailyMed label record updated 06-Nov-2026 (generic capsule label; confirm exact marketed product)",
    sections: ["1", "2.2", "2.4", "2.6", "2.7", "2.8", "4", "5", "7"],
    verificationStatus: "SOURCE_IDENTIFIED",
    note: "US-specific recommendations. Do not transfer automatically to India or EU."
  },

  EU: {
  title: "EMA Pradaxa SmPC — adult 110 mg and 150 mg hard-capsule annexes",
  version: "EMA English product information updated 28 October 2026 (VR/0000347421); sections 4.1–4.5 of the adult hard-capsule annexes",
  sections: ["4.1", "4.2", "4.3", "4.4", "4.5"],
  verificationStatus: "SOURCE_IDENTIFIED",
  note: "Candidate generation requires explicit verification of the exact adult EU product and current SmPC. Clinical validation remains pending."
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
};// Only these indication pathways are configured in this release.
// LVT is recognised but always requires specialist review.
const CONFIGURED_DABIGATRAN_INDICATIONS = [
  "NVAF",
  "DVT_PE",
  "EXTENDED_VTE",
  "LVT"
];

const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};


// Accept explicit UI values while preserving unknown as null.
const normalizeClinicalBoolean = (value) => {
  if (value === true || ["yes", "true", "1"].includes(String(value ?? "").trim().toLowerCase())) return true;
  if (value === false || ["no", "false", "0"].includes(String(value ?? "").trim().toLowerCase())) return false;
  return null;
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
  "tacrolimus",
  "glecaprevir",
  "pibrentasvir"
];

// The EU SmPC section 4.3 / section 4.5 table 7 explicitly lists these
// combinations as contraindicated. Do not promote all P-gp inhibitors to
// this category: tacrolimus is not recommended, while amiodarone,
// quinidine and verapamil require precautions rather than this block.
const EU_CONTRAINDICATED_STRONG_PGP_INHIBITORS = [
  "dronedarone",
  "ketoconazole",
  "itraconazole",
  "cyclosporine",
  "ciclosporin"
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
    approvedAdultIndicationsInSuppliedPI: ["NVAF", "DVT_PE", "EXTENDED_VTE"],
    doseReference: {
      NVAF: "150 mg twice daily as standard in the supplied PRADAXA India Product Information; 110 mg twice daily recommended for age >=80 years or concomitant verapamil; consider 110 mg twice daily in age 75-80 years, CrCl 30-50 mL/min, GI conditions or other increased bleeding risk after individual assessment.",
      DVT_PE: "150 mg twice daily after at least 5 days of parenteral anticoagulation; 110 mg twice daily in selected higher-bleeding-risk groups is described as based on PK/PD analyses and not studied in this clinical setting.",
      renal: "The supplied Indian PI states CrCl <30 mL/min is severe renal impairment and should be excluded; assess CrCl with Cockcroft-Gault. Do not use the US 75 mg twice-daily NVAF pathway as an Indian recommendation."
    },
    note: "Reference extraction only. Patient-specific dose output remains disabled pending confirmation of current Indian marketing authorisation, exact product match and independent clinical sign-off."
  },

  USA: {
    approvedAdultIndications: ["NVAF", "DVT_PE", "EXTENDED_VTE"],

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
   approvedAdultIndications: ["NVAF", "DVT_PE", "EXTENDED_VTE"],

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
      euContraindicatedStrongPgpInhibitors: [],
      glecaprevirWithoutPibrentasvir: false,
      pgpInducers: [],
      bleedingRiskMedicines: [],
      otherAnticoagulants: [],
      unparsedItems: []
    };
  }

  const entries = medications.map(item => ({
    name: (typeof item === "string"
      ? item
      : String(item?.genericName ?? item?.name ?? item?.ingredient ?? "")).trim(),
    route: typeof item === "object" && item !== null
      ? String(item.route ?? item.dosageForm ?? "").trim().toLowerCase()
      : ""
  }));
  const names = entries.map(entry => entry.name);
  const validNames = names.filter(Boolean);
  const hasGlecaprevir = validNames.some(name => containsAny(name, ["glecaprevir"]));
  const hasPibrentasvir = validNames.some(name => containsAny(name, ["pibrentasvir"]));
  const hasFixedDoseCombination = validNames.some(name => {
    const normalized = normalizeName(name);
    return normalized.includes("glecaprevirpibrentasvir") ||
      (normalized.includes("glecaprevir") && normalized.includes("pibrentasvir"));
  });
  const isSystemicKetoconazole = entry =>
    containsAny(entry.name, ["ketoconazole"]) &&
    !/(topical|cream|gel|shampoo|cutaneous)/i.test(`${entry.route} ${entry.name}`);
  const euContraindicated = entries
    .filter(entry => EU_CONTRAINDICATED_STRONG_PGP_INHIBITORS.some(alias =>
      containsAny(entry.name, [alias]) && (alias !== "ketoconazole" || isSystemicKetoconazole(entry))
    ))
    .map(entry => entry.name);
  if (hasFixedDoseCombination) euContraindicated.push(
    ...validNames.filter(name => normalizeName(name).includes("glecaprevir") || normalizeName(name).includes("pibrentasvir"))
  );

  return {
    valid: true,

    pgpInhibitors: validNames.filter(name =>
      containsAny(name, PGP_INHIBITORS)
    ),
    euContraindicatedStrongPgpInhibitors: [...new Set(euContraindicated)],
    glecaprevirWithoutPibrentasvir: hasGlecaprevir && !hasPibrentasvir,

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
  const medicationReconciliationStatus = String(input.medicationReconciliationStatus ?? "").trim().toUpperCase() || "NOT_PERFORMED";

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
if (
  indication &&
  !CONFIGURED_DABIGATRAN_INDICATIONS.includes(indication) &&
  !(indication === "ORTHO_VTEP" && ["USA", "EU"].includes(region))
) {
  add(
    "REVIEW",
    "INDICATION_NOT_CONFIGURED",
    `The indication "${indication}" does not have a configured Dabigatran assessment pathway in this NOACare release. Do not apply another indication's dosing rules. Obtain clinician review and verify the relevant regional product information.`
  );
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
      medicationReconciliationStatus,
      status: "BLOCK_AND_CLINICIAN_REVIEW",
      flags,
      doseGenerated: false
    };
  }

  if (["INDIA", "EU"].includes(region)) {
    const liverDisease = String(input.liverDisease ?? "Unknown").trim().toLowerCase();
    const cirrhosis = String(input.cirrhosis ?? "Unknown").trim().toLowerCase();
    const survivalImpact = input.liverDiseaseExpectedImpactOnSurvival === true ||
      String(input.liverDiseaseExpectedImpactOnSurvival ?? "").trim().toLowerCase() === "yes";
    if (survivalImpact) {
      add("BLOCK", region === "INDIA" ? "INDIA_LIVER_DISEASE_SURVIVAL_IMPACT" : "EU_HEPATIC_DISEASE_CONTRAINDICATION",
        "The selected India/EU Pradaxa product information treats liver disease expected to have an impact on survival as a contraindication. Stop routine assessment and obtain clinician review.",
        source(region, region === "INDIA" ? "4.3, 4.4" : "4.3, 4.4"));
    } else if (["yes", "true", "1"].includes(liverDisease) ||
      (region === "EU" && ["yes", "true", "1"].includes(cirrhosis))) {
      add("REVIEW", "HEPATIC_DISEASE_REVIEW",
        "Liver disease is reported. Verify the diagnosis, severity, hepatic coagulopathy, ALT/AST and current regional product information before proceeding.",
        source(region, region === "INDIA" ? "4.3, 4.4" : "4.3, 4.4"));
    } else if (!["no", "false", "0"].includes(liverDisease)) {
      add("REVIEW", "HEPATIC_STATUS_UNKNOWN",
        "Hepatic disease status is missing or unknown. Clarify history and complete liver assessment; do not infer normal hepatic function.",
        source(region, region === "INDIA" ? "4.3, 4.4" : "4.3, 4.4"));
    }
    const alt = toNumber(input.alt);
    const ast = toNumber(input.ast);
    const altUln = toNumber(input.altUpperLimitNormal);
    const astUln = toNumber(input.astUpperLimitNormal);
    if ((alt !== null && altUln !== null && altUln > 0 && alt > 2 * altUln) ||
        (ast !== null && astUln !== null && astUln > 0 && ast > 2 * astUln)) {
      add("REVIEW", region === "INDIA" ? "INDIA_TRANSAMINASE_ABOVE_2X_ULN" : "EU_TRANSAMINASE_ABOVE_2X_ULN",
        "ALT or AST is greater than 2 times the supplied ULN. The supplied product information notes that this population was excluded from clinical trials; require clinician review and verify current local label.",
        source(region, region === "INDIA" ? "4.4; hepatic impairment" : "4.4"));
    }
  }

  if (region === "INDIA") {
    add(
      "REVIEW",
      "INDIA_PRADAXA_SOURCE_VERIFICATION_PENDING",
      "Pradaxa India Product Information (revision 03-Jan-2020) is identified and its adult NVAF, DVT/PE, renal, age, P-gp and switching provisions are encoded as review flags. Confirm that this remains the current approved Indian PI and verify the exact marketed strength/presentation. No automatic dose is generated.",
      source("INDIA", "All relevant sections")
    );
  }

  if (region === "INDIA") {
    if (crcl !== null && crcl < 30 && ["NVAF", "DVT_PE", "EXTENDED_VTE"].includes(indication)) {
      add("BLOCK", "INDIA_CRCL_BELOW_30", "Supplied India Pradaxa PI: dabigatran is contraindicated when CrCl is below 30 mL/min for adult NVAF and DVT/PE pathways. Confirm Cockcroft–Gault CrCl and current local PI.", source("INDIA", "Renal impairment; 4.3"));
    } else if (crcl !== null && crcl >= 30 && crcl <= 50 && ["NVAF", "DVT_PE", "EXTENDED_VTE"].includes(indication)) {
      add("REVIEW", "INDIA_CRCL_30_TO_50_BLEEDING_REVIEW", "Supplied India Pradaxa PI: at CrCl 30–50 mL/min, standard 150 mg twice daily is described for NVAF/DVT/PE; consider 110 mg twice daily only for high bleeding risk after individual assessment. Close clinical surveillance is specified. This is not an automatic dose reduction.", source("INDIA", "2; renal impairment"));
    }
    const weightKg = toNumber(input.weightKg);
    if (weightKg !== null && weightKg < 50 && ["NVAF", "DVT_PE", "EXTENDED_VTE"].includes(indication)) {
      add("REVIEW", "INDIA_LOW_BODY_WEIGHT_BELOW_50KG",
        "Supplied India Pradaxa PI: clinical experience is very limited below 50 kg; no dose adjustment is specified, but close clinical surveillance is recommended.",
        source("INDIA", "2; body weight"));
    }

    if (age !== null && ["NVAF", "DVT_PE", "EXTENDED_VTE"].includes(indication)) {
      if (age >= 80) {
        add("REVIEW", "INDIA_AGE_80_PLUS_110MG_CONSIDERATION", "Supplied India Pradaxa PI: age 80 years or above is associated with the 110 mg twice-daily regimen for SPAF/DVT/PE. Confirm current exact product and assess renal function/bleeding risk; NOACare does not select or prescribe this dose.", source("INDIA", "2; elderly"));
      } else if (age >= 75 && age < 80) {
        add("REVIEW", "INDIA_AGE_75_TO_79_INDIVIDUAL_ASSESSMENT", "Supplied India Pradaxa PI: for ages 75–80, 300 mg/day versus 220 mg/day requires individual thromboembolic/bleeding-risk assessment. No dose is selected by NOACare.", source("INDIA", "2; elderly"));
      }
    }
    if (indication === "DVT_PE" || indication === "EXTENDED_VTE") {
      add("REVIEW", "INDIA_VTE_PARENTERAL_LEAD_IN_CONFIRMATION", "Supplied India Pradaxa PI: adult DVT/PE treatment is after at least 5 days of parenteral anticoagulant. Confirm the actual lead-in and treatment phase before relying on the pathway.", source("INDIA", "4.2"));
    }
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

   if (region === "EU" && ["NVAF", "DVT_PE", "EXTENDED_VTE"].includes(indication) && input.euPradaxaLabelVerified !== true) {
    add(
      "REVIEW",
      "EU_ADULT_PRODUCT_VERIFICATION_REQUIRED",
      "The supplied EMA product-information PDF contains separate 75 mg and 150 mg product-information annexes. The 150 mg annex includes adult NVAF and adult DVT/PE treatment and recurrence prevention. The 75 mg annex has a different indication profile. Confirm the exact marketed EMA Pradaxa 110 mg or 150 mg hard capsules and the applicable current SmPC before relying on this pathway.",
      source("EU", "4.1, 4.2")
    );
  }

  const unresolvedMedicationCount = input.unresolvedMedicationCount === undefined
    ? 0
    : toNumber(input.unresolvedMedicationCount);
  if (unresolvedMedicationCount === null || !Number.isInteger(unresolvedMedicationCount) || unresolvedMedicationCount < 0) {
    add("REVIEW", "UNRESOLVED_MEDICATION_COUNT_INVALID", "Unresolved medication count is invalid. Reconcile all medicines before relying on DDI screening.");
  } else if (unresolvedMedicationCount > 0) {
    add("REVIEW", "UNRESOLVED_MEDICATION_INGREDIENTS", `${unresolvedMedicationCount} medication entr${unresolvedMedicationCount === 1 ? "y remains" : "ies remain"} unresolved. Complete ingredient reconciliation before relying on interaction screening.`);
  }

  if (input.medications === undefined || !Array.isArray(input.medications)) {
    add(
      "REVIEW",
      "MEDICATION_LIST_REQUIRED",
      "Medication reconciliation is missing or invalid. Supply an array; an empty array means reconciliation was completed."
    );
  } else {
    if (medicationReconciliationStatus === "NOT_PERFORMED") {
      add("REVIEW", "MEDICATION_RECONCILIATION_NOT_PERFORMED", "Medication reconciliation has not been performed or its status is missing. Complete reconciliation before relying on DDI screening.");
    } else if (medicationReconciliationStatus === "INCOMPLETE") {
      add("REVIEW", "MEDICATION_RECONCILIATION_INCOMPLETE", "Medication reconciliation is incomplete. Resolve the list before relying on DDI screening.");
    } else if (input.medications.length === 0 && medicationReconciliationStatus !== "EMPTY_CONFIRMED") {
      add("REVIEW", "MEDICATION_RECONCILIATION_INCOMPLETE", "An empty medication list requires explicit EMPTY_CONFIRMED status after reconciliation.");
    } else if (input.medications.length > 0 && medicationReconciliationStatus === "EMPTY_CONFIRMED") {
      add("REVIEW", "MEDICATION_RECONCILIATION_INCOMPLETE", "Medication list contains entries but reconciliation status is EMPTY_CONFIRMED. Correct the status.");
    } else if (input.medications.length > 0 && medicationReconciliationStatus !== "COMPLETE") {
      add("REVIEW", "MEDICATION_RECONCILIATION_INCOMPLETE", "A populated medication list requires COMPLETE reconciliation status.");
    }
    const interactions = getDabigatranInteractions(input.medications);
    if (interactions.unparsedItems.length) {
      add("REVIEW", "UNPARSED_MEDICATION_ITEMS",
        `${interactions.unparsedItems.length} medication item(s) could not be interpreted. Resolve these entries manually before relying on interaction screening.`);
    }

    if (interactions.pgpInducers.length) {
      add(
        "HIGH",
        "PGP_INDUCER",
        `Potential P-gp inducer detected: ${interactions.pgpInducers.join(", ")}. These medicines may reduce dabigatran exposure. Review the selected regional label.`,
        region ? source(region, region === "EU" ? "4.5" : "5.5, 7") : null
      );
    }

    if (region === "INDIA" && interactions.pgpInducers.length) {
      add("HIGH", "INDIA_PGP_INDUCER_AVOID", `Supplied India Pradaxa PI advises avoiding P-gp inducers because dabigatran exposure may be reduced: ${interactions.pgpInducers.join(", ")}.`, source("INDIA", "4.4, 4.5"));
    }

    if (interactions.pgpInhibitors.length) {
      add(
        "REVIEW",
        "PGP_INHIBITOR",
        `Potential P-gp inhibitor detected: ${interactions.pgpInhibitors.join(", ")}. Management depends on region, indication and CrCl.`,
        region ? source(region, region === "EU" ? "4.2, 4.3, 4.5" : "2.4, 7") : null
      );

      if (region === "INDIA") {
        const indiaMeds = interactions.pgpInhibitors.map(name => String(name).toLowerCase());
        if (indiaMeds.some(name => name.includes("ketoconazole"))) {
          add("BLOCK", "INDIA_SYSTEMIC_KETOCONAZOLE_CONTRAINDICATED", "Supplied India Pradaxa PI: concomitant systemic ketoconazole is contraindicated.", source("INDIA", "4.3, 4.5"));
        }
        if (indiaMeds.some(name => name.includes("dronedarone"))) {
          add("REVIEW", "INDIA_DRONEDARONE_NOT_RECOMMENDED", "Supplied India Pradaxa PI: concomitant dronedarone is not recommended because dabigatran exposure increases substantially.", source("INDIA", "4.4, 4.5"));
        }
        if (indiaMeds.some(name => name.includes("verapamil")) && ["NVAF", "DVT_PE", "EXTENDED_VTE"].includes(indication)) {
          add("REVIEW", "INDIA_VERAPAMIL_110MG_CONSIDERATION", "Supplied India Pradaxa PI: 110 mg twice daily is specified with concomitant verapamil for NVAF/DVT/PE; take dabigatran and verapamil at the same time. Verify formulation/timing and clinician decision; no dose is generated.", source("INDIA", "2; 4.5"));
        }
        if (indiaMeds.some(name => name.includes("amiodarone") || name.includes("quinidine"))) {
          add("REVIEW", "INDIA_AMIODARONE_QUINIDINE_INTERACTION", "Supplied India Pradaxa PI: no dose adjustment is specified for amiodarone or quinidine in SPAF/DVT/PE, but these are P-gp inhibitors and bleeding-risk review is required. Do not extrapolate orthopaedic prophylaxis dose rules.", source("INDIA", "2; 4.5"));
        }
      }

      if (region === "EU" && interactions.euContraindicatedStrongPgpInhibitors.length) {
        add(
          "BLOCK",
          "EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR",
          `EU Pradaxa SmPC contraindicates concomitant use with the listed strong P-gp inhibitor(s): ${interactions.euContraindicatedStrongPgpInhibitors.join(", ")}. Do not generate a routine dabigatran recommendation; obtain prescriber review.`,
          source("EU", "4.3, 4.5 (Table 7)")
        );
      }

      if (region === "EU" && interactions.glecaprevirWithoutPibrentasvir) {
        add(
          "REVIEW",
          "EU_GLECAPREVIR_PIBRENTASVIR_IDENTITY_UNCONFIRMED",
          "Glecaprevir was identified without a confirmed glecaprevir/pibrentasvir fixed-dose combination. Verify the exact product ingredients; do not apply the combination contraindication from an incomplete medicine name.",
          source("EU", "4.3, 4.5 (Table 7)")
        );
      }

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

  const activeBleeding = normalizeClinicalBoolean(input.activeBleeding);
    // EU NVAF: age-related and verapamil label considerations.
  // Review flags only; never generate or alter a dose.
  if (region === "EU" && indication === "NVAF") {
    if (age !== null && age >= 80) {
      add(
        input.euPradaxaLabelVerified === true ? "INFO" : "REVIEW",
        "EU_NVAF_AGE_80_PLUS_110MG_CONSIDERATION",
        "EU Pradaxa SmPC: 110 mg twice daily is recommended for NVAF patients aged 80 years or older. Confirm the exact capsule strength and the complete clinical context.",
        source("EU", "4.2")
      );
    } else if (age !== null && age >= 75 && age < 80) {
      add(
        "REVIEW",
        "EU_NVAF_AGE_75_TO_79_INDIVIDUAL_ASSESSMENT",
        "EU Pradaxa SmPC: for NVAF patients aged 75-79 years, assess the individual benefit-risk balance when considering 300 mg/day versus 220 mg/day. Clinician assessment is required; no dose is generated.",
        source("EU", "4.2")
      );
    }

    if (Array.isArray(input.medications)) {
      const euNvafInteractions = getDabigatranInteractions(input.medications);

      if (euNvafInteractions.pgpInhibitors.some(name =>
        String(name).toLowerCase().includes("verapamil")
      )) {
        add(
          "REVIEW",
          "EU_NVAF_VERAPAMIL_110MG_CONSIDERATION",
          "EU Pradaxa SmPC: 110 mg twice daily is recommended for NVAF patients receiving concomitant verapamil. Verify the exact medicine, route and product information with the prescriber; no dose is generated.",
          source("EU", "4.2, 4.5")
        );
      }
    }
  }
  if (activeBleeding === true) {
    add(
      "BLOCK",
      "ACTIVE_PATHOLOGICAL_BLEEDING",
      "Active pathological bleeding is a contraindication. Stop automated assessment and obtain urgent clinician review.",
      region ? source(region, region === "EU" ? "4.3" : "4") : null
    );
  } else if (activeBleeding === null) {
    add(
      "REVIEW",
      "BLEEDING_STATUS_MISSING",
      "Active pathological bleeding status is missing or unknown. Confirm an explicit Yes or No before completing assessment; no automated recommendation is permitted.",
      region ? source(region, region === "EU" ? "4.3" : "4") : null
    );
  }

  if (input.severeHypersensitivity === true) {
    add("BLOCK", "DABIGATRAN_SERIOUS_HYPERSENSITIVITY",
      "Serious hypersensitivity to dabigatran etexilate or product components is a contraindication. Stop routine assessment and obtain clinician review.",
      region ? source(region, region === "EU" ? "4.3" : "4") : null);
  } else if (input.severeHypersensitivity !== false) {
    add("REVIEW", "SEVERE_HYPERSENSITIVITY_STATUS_UNKNOWN",
      "Serious hypersensitivity status is missing or unknown. Confirm an explicit Yes or No before completing assessment.",
      region ? source(region, region === "EU" ? "4.3" : "4") : null);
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
    medicationReconciliationStatus: flags.some(flag => ["MEDICATION_RECONCILIATION_INCOMPLETE", "MEDICATION_RECONCILIATION_INCOMPLETE"].includes(flag.code))
      ? "INCOMPLETE"
      : medicationReconciliationStatus,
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
 * Historical India PI switching references are exposed for provenance only.
 * They are deliberately not rendered as timing instructions or a protocol.
 * Current Indian authorisation/product match and independent clinical review
 * remain pending. US/EU switching is not implemented by this helper.
 */
export function getDabigatranSwitchingAdvice({ region: requestedRegion } = {}) {
  const region = normalizeRegion(requestedRegion);
  const indiaReferenceOnly = region === "INDIA";

  return {
    status: "MANUAL_PROTOCOL_REQUIRED",
    region,
    actionable: false,
    automaticStartTime: false,
    automaticDose: false,
    bridgingInstruction: false,
    message: indiaReferenceOnly
      ? "Historical India PRADAXA PI switching sections are identified for source review only (revision 03-Jan-2020). This is not a current verified switching protocol. Confirm current Indian marketing authorisation, exact product/strength, latest approved PI and institutional protocol; a qualified clinician must determine the transition. No timing or start instruction is generated."
      : "No switching protocol is configured by this helper for the selected region. Verify the exact current regional product information and institutional protocol. A qualified clinician must determine the transition. No timing, dose or bridging instruction is generated.",
    sourceAuthority: indiaReferenceOnly
      ? "HISTORICAL_PRODUCT_INFORMATION_REFERENCE_ONLY"
      : "NO_CONFIGURED_SWITCHING_PROTOCOL",
    sources: {
      USA: source("USA", "2.6-2.7"),
      EU: source("EU", "4.2"),
      INDIA: source("INDIA", "2; switching from/to anticoagulants")
    },
    transitions: indiaReferenceOnly
      ? [
          {
            from: "VKA",
            to: "DABIGATRAN",
            availability: "REFERENCE_ONLY",
            evidence: source("INDIA", "Switching from Vit. K antagonists to PRADAXA")
          },
          {
            from: "PARENTERAL_ANTICOAGULANT",
            to: "DABIGATRAN",
            availability: "REFERENCE_ONLY",
            evidence: source("INDIA", "Switching from parenteral anticoagulants to PRADAXA")
          },
          {
            from: "DABIGATRAN",
            to: "PARENTERAL_ANTICOAGULANT",
            availability: "REFERENCE_ONLY",
            evidence: source("INDIA", "Switching from PRADAXA treatment to parenteral anticoagulant")
          },
          {
            from: "DABIGATRAN",
            to: "VKA",
            availability: "REFERENCE_ONLY",
            evidence: source("INDIA", "Switching from PRADAXA to VKA")
          }
        ]
      : []
  };
}

export default dabigatranRules;
