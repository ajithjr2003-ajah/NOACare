import { assessEliquisCardioversion } from './eliquisCardioversion.js';
/**
 * NOACare — Apixaban clinical decision rules
 *
 * Reference profiles are intentionally kept separate:
 *   DR_REDDY_PI = user-supplied Dr. Reddy's Approved Professional Information,
 *                 dated 30-Oct-2023 (Pty Ltd document; not proof of Indian approval).
 *   APIGY_PI     = user-supplied APIGY prescribing information (jurisdiction/current
 *                 Indian marketing authorisation must be independently confirmed).
 *   PFIZER_INDIA_PI = Pfizer India Eliquis PI, revision April 2025;
 *   FDA_US_PI = US FDA Eliquis PI, revised 06/2026, Reference ID 5822317;
 *   EMA_EU_PI = EMA Eliquis SmPC, revision 10-Apr-2026 (revision 40).
 *
 * This is an educational/research CDS prototype, not an autonomous prescriber.
 * It does not replace the current locally approved PI, institutional protocol,
 * prescriber assessment, or pharmacist verification.
 */

export const APIXABAN_RULE_VERSION = "1.4.0-review";

export const APixabanRules = Object.freeze({
  drug: "Apixaban",
  genericName: "apixaban",
  route: "Oral",
  frequency: "Twice daily",
  supportedProfiles: ["DR_REDDY_PI", "APIGY_PI", "PFIZER_INDIA_PI", "FDA_US_PI", "EMA_EU_PI"],
  sources: {
    DR_REDDY_PI: "Dr. Reddy's APIXABAN 2.5/5 DRL Approved Professional Information, dated 30-Oct-2023",
    APIGY_PI: "APIGY Apixaban Tablets Prescribing Information supplied by the user; jurisdiction/version to be confirmed",
    PFIZER_INDIA_PI: "Pfizer Limited India, Eliquis (apixaban) Tablets Prescribing Information, LPDELI042025 (April 2025), sections 4.1-4.6; Indian import permissions in section 11; manufacturer-directed source confirmed 16 December 2026",
    FDA_US_PI: "US FDA Eliquis Prescribing Information, revised 06/2026, Reference ID 5822317; adult dosing sections 2.1, 2.5-2.6; renal/hepatic sections 8.6-8.7",
    EMA_EU_PI: "EMA Eliquis EPAR Product Information, English SmPC, revision 10-Apr-2026, revision 40; adult posology and safety sections 4.2-4.5"
  },
  scope: {
    supported: ["NVAF", "DVT", "PE", "EXTENDED_VTE"],
    specialistReviewOnly: ["LVT"],
    adultOnly: true
  }
});

const VTE_DOSE_SOURCES = {
  FDA_US_PI: {
    section: "2.1",
    version: "June 2026, FDA Reference ID 5822317",
    url: "https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/202155s042lbl.pdf#page=5"
  },
  EMA_EU_PI: {
    section: "4.2",
    version: "10 April 2026, EMA revision 40",
    url: "https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf#page=37"
  },
  PFIZER_INDIA_PI: {
    section: "4.2",
    version: "April 2025, LPDELI042025",
    documentSha256: "a61d98694cf55c1f74e50f4dfc77b1352e922f04cf0fb9733aa1bfb173fda8c0",
    url: "https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=3"
  }
};

const SUPPORTED_PROFILES = APixabanRules.supportedProfiles;
const VALID_CHILD_PUGH = ["A", "B", "C"];

const toNumber = (value) => {
  if (!["number", "string"].includes(typeof value) || (typeof value === "string" && value.trim() === "")) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const norm = (value) => String(value ?? "").trim().toLowerCase();

export function normalizeClinicalBoolean(value) {
  if (!["boolean", "number", "string"].includes(typeof value)) return null;
  if (value === true || ["yes", "true", "1"].includes(norm(value))) return true;
  if (value === false || ["no", "false", "0"].includes(norm(value))) return false;
  return null;
}

const uniquePush = (array, message) => {
  if (message && !array.includes(message)) array.push(message);
};

const makeResult = (patient, labelProfile) => ({
  drug: "Apixaban",
  genericName: "apixaban",
  indication: patient?.indication ?? null,
  status: "REVIEW_REQUIRED",
  dose: null,
  frequency: null,
  route: "Oral",
  instructions: [],
  warnings: [],
  information: [],
  interactions: null,
  criteria: {},
  sourceProfile: labelProfile ?? null,
  source: APixabanRules.sources[labelProfile] ?? null,
  requiresPrescriberReview: true,
  doseGenerated: false,
  ruleVersion: APIXABAN_RULE_VERSION
});

const warn = (r, msg) => uniquePush(r.warnings, msg);
const info = (r, msg) => uniquePush(r.information, msg);
const instruction = (r, msg) => uniquePush(r.instructions, msg);

function medicationName(item) {
  if (typeof item === "string") return norm(item);
  if (item && typeof item === "object") {
    return norm(item.genericName ?? item.name ?? item.ingredient ?? "");
  }
  return "";
}

const INTERACTION_GROUPS = {
  strongDualInhibitors: [
    "ketoconazole", "itraconazole", "voriconazole", "posaconazole", "ritonavir"
  ],
  strongDualInducers: [
    "rifampicin", "rifampin", "carbamazepine", "phenytoin",
    "phenobarbital", "phenobarbitone", "st john's wort",
    "st. john's wort", "hypericum perforatum"
  ],
  antiplatelets: [
    "aspirin", "acetylsalicylic acid", "clopidogrel", "prasugrel",
    "ticagrelor", "dipyridamole", "abciximab", "eptifibatide", "tirofiban"
  ],
  nsaids: [
    "ibuprofen", "diclofenac", "naproxen", "ketorolac", "indomethacin",
    "meloxicam", "celecoxib", "etoricoxib", "aceclofenac"
  ],
  ssriSnri: [
    "fluoxetine", "sertraline", "paroxetine", "citalopram", "escitalopram",
    "fluvoxamine", "venlafaxine", "duloxetine", "desvenlafaxine"
  ],
  otherAnticoagulants: [
    "warfarin", "acenocoumarol", "heparin", "unfractionated heparin", "ufh",
    "enoxaparin", "dalteparin", "nadroparin", "fondaparinux",
    "rivaroxaban", "dabigatran", "edoxaban", "betrixaban", "argatroban",
    "bivalirudin", "desirudin"
  ],
  thrombolytics: ["alteplase", "tenecteplase", "reteplase", "streptokinase", "urokinase"]
};

function matchMedicationNames(names, list) {
  return names.filter((name) => list.some((drug) =>
    name === drug || name.startsWith(`${drug} `) || name.includes(` ${drug}`)
  ));
}

/** Screening only. This is not a comprehensive interaction database. */
export function getApixabanInteractions(medications = []) {
  if (!Array.isArray(medications)) {
    return { valid: false, strongDualInhibitors: [], strongDualInducers: [], antiplatelets: [], nsaids: [], ssriSnri: [], otherAnticoagulants: [], thrombolytics: [], unparsedItems: [], strongInhibitors: [], strongInducers: [], bleedingRiskMedicines: [] };
  }
  const names = medications.map(medicationName).filter(Boolean);
  return {
    valid: true,
    strongDualInhibitors: matchMedicationNames(names, INTERACTION_GROUPS.strongDualInhibitors),
    strongDualInducers: matchMedicationNames(names, INTERACTION_GROUPS.strongDualInducers),
    antiplatelets: matchMedicationNames(names, INTERACTION_GROUPS.antiplatelets),
    nsaids: matchMedicationNames(names, INTERACTION_GROUPS.nsaids),
    ssriSnri: matchMedicationNames(names, INTERACTION_GROUPS.ssriSnri),
    otherAnticoagulants: matchMedicationNames(names, INTERACTION_GROUPS.otherAnticoagulants),
    thrombolytics: matchMedicationNames(names, INTERACTION_GROUPS.thrombolytics),
    unparsedItems: medications.filter((m) => !medicationName(m)),
    // Backward-compatible names used by the earlier NOACare prototype.
    strongInhibitors: matchMedicationNames(names, INTERACTION_GROUPS.strongDualInhibitors),
    strongInducers: matchMedicationNames(names, INTERACTION_GROUPS.strongDualInducers),
    bleedingRiskMedicines: [...new Set([
      ...matchMedicationNames(names, INTERACTION_GROUPS.antiplatelets),
      ...matchMedicationNames(names, INTERACTION_GROUPS.nsaids),
      ...matchMedicationNames(names, INTERACTION_GROUPS.ssriSnri)
    ])]
  };
}

/** The NVAF dose-reduction rule is 2 of 3, not 1 of 3. */
export function getNVAFReductionCriteria(patient = {}) {
  const age = toNumber(patient.age);
  const weight = toNumber(patient.weightKg);
  const scr = toNumber(patient.serumCreatinineMgDl);
  const criteria = {
    age: age !== null && age >= 80,
    weight: weight !== null && weight <= 60,
    serumCreatinine: scr !== null && scr >= 1.5
  };
  const missing = [];
  if (age === null) missing.push("age");
  if (weight === null) missing.push("weightKg");
  if (scr === null) missing.push("serumCreatinineMgDl");
  const count = Object.values(criteria).filter(Boolean).length;
  return { criteria, count, missing, complete: missing.length === 0, meetsTwoCriteria: count >= 2 };
}

function validateRequiredSafety(patient, result) {
  const fields = [
    ["activePathologicalBleeding", "active pathological bleeding"],
    ["severeHypersensitivity", "severe hypersensitivity to apixaban/excipients"],
    ["hepaticCoagulopathyWithBleedingRisk", "hepatic coagulopathy with clinically relevant bleeding risk"],
    ["mechanicalHeartValve", "mechanical/prosthetic heart valve"],
    ["triplePositiveAPS", "triple-positive antiphospholipid syndrome"]
  ];
  const values = {};
  const missing = [];
  for (const [key] of fields) {
    values[key] = normalizeClinicalBoolean(patient[key]);
    if (values[key] === null) missing.push(key);
  }
  if (missing.length) {
    warn(result, `Complete these safety fields; unknown must not be treated as No: ${missing.join(", ")}.`);
    return { complete: false, values };
  }
  return { complete: true, values };
}

function setDose(result, dose, frequency = "Twice daily") {
  result.dose = dose;
  result.frequency = frequency;
  result.doseGenerated = true;
}

function finalize(result) {
  // NOACare is clinician-facing decision support, never an autonomous prescriber.
  // Even an otherwise clear reference result must retain mandatory prescriber review.
  result.requiresPrescriberReview = true;
  if (result.sourceProfile === "PFIZER_INDIA_PI" && !result.doseGenerated) {
    result.dose = null;
    result.frequency = null;
  }
  return result;
}

/**
 * Main evaluator.
 * Required input fields:
 *  patient.indication: NVAF | DVT | PE | EXTENDED_VTE | LVT
 *  patient.age, patient.weightKg, patient.crcl, patient.childPughClass
 *  patient.medications: array (can be [])
 *  patient.activePathologicalBleeding, severeHypersensitivity,
 *    hepaticCoagulopathyWithBleedingRisk, mechanicalHeartValve,
 *    triplePositiveAPS: explicit true/false values
 *  options.labelProfile: DR_REDDY_PI | APIGY_PI | PFIZER_INDIA_PI
 *
 * DVT/PE: patient.treatmentDay integer (1-based from start of apixaban regimen).
 * EXTENDED_VTE: patient.completedTreatmentMonths >= 6.
 */
export function evaluateApixaban(patient = {}, options = {}) {
  const profile = options.labelProfile;
  const result = makeResult(patient, profile);

  if (!SUPPORTED_PROFILES.includes(profile)) {
    warn(result, `Select a supported, explicit product-information profile: ${SUPPORTED_PROFILES.join(" or ")}. Do not assume either supplied document proves Indian regulatory approval.`);
    return finalize(result);
  }

  // Enforce jurisdiction inside the evaluator, not only in the UI adapter.
  const rawRegion = norm(options.region);
  const region = ["usa", "us", "united states"].includes(rawRegion) ? "USA"
    : ["india", "in"].includes(rawRegion) ? "INDIA"
    : ["eu", "eea", "europe", "european union"].includes(rawRegion) ? "EU" : "";
  const researchOnlyProfiles = ["DR_REDDY_PI", "APIGY_PI"];
  const requiredRegionByProfile = {
    PFIZER_INDIA_PI: "INDIA",
    FDA_US_PI: "USA",
    EMA_EU_PI: "EU"
  };

  if (researchOnlyProfiles.includes(profile)) {
    info(result, `Research reference retained for attribution only: ${APixabanRules.sources[profile]}.`);
    warn(result, `${profile} is research-only in this build. Product identity, jurisdiction and current authorisation have not been independently verified; no dose can be generated from this profile.`);
    return finalize(result);
  }

  const requiredRegion = requiredRegionByProfile[profile];
  if (!requiredRegion || region !== requiredRegion) {
    warn(result, `Regional profile mismatch or missing region: ${profile} requires region ${requiredRegion ?? "a verified supported region"}; received ${region || "none"}. No dose generated.`);
    return finalize(result);
  }

  const recordedIndication = String(patient.indication ?? "").trim().toUpperCase();
  const requestedPhase = String(patient.treatmentPhase ?? "").trim().toUpperCase();
  const isActiveVte = ["DVT", "PE"].includes(recordedIndication);
  const indication = isActiveVte && requestedPhase === "EXTENDED" ? "EXTENDED_VTE" : recordedIndication;
  result.indication = indication || null;

  if (indication === "LVT") {
    warn(result, "LVT is not an approved apixaban indication in either supplied reference. No dose is generated; specialist-directed treatment and documented evidence review are required.");
    return finalize(result);
  }
  if (!["NVAF", "DVT", "PE", "EXTENDED_VTE", "ORTHO_VTEP"].includes(indication)) {
    warn(result, "Unsupported indication. Select a supported adult indication.");
    return finalize(result);
  }
  if (["DVT", "PE", "EXTENDED_VTE"].includes(indication) && profile === "DR_REDDY_PI") {
    warn(result, "The supplied Dr. Reddy's document Section 4.1 does not explicitly list DVT/PE treatment or extended recurrence prevention as therapeutic indications. Select a product information document that explicitly supports this indication; no dose generated from this profile.");
    return finalize(result);
  }

  const age = toNumber(patient.age);
  const weight = toNumber(patient.weightKg);
  const crcl = toNumber(patient.crcl);
  if (age === null || age < 18 || age > 120) warn(result, "Valid adult age (18–120 years) is required; this module is not validated for paediatric use.");
  if (weight === null || weight <= 0) warn(result, "Valid body weight in kg is required.");
  if (crcl === null || crcl <= 0) warn(result, "Valid Cockcroft–Gault creatinine clearance (CrCl) in mL/min is required.");
  if (result.warnings.length) return finalize(result);

  // Indian profile: reject ambiguous numeric text and invalid clinical measurements
  // before the existing dose-reduction thresholds can be evaluated.
  if (profile === "PFIZER_INDIA_PI") {
    const positiveDecimal = value => (typeof value === "number" ||
      (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim()))) &&
      Number.isFinite(Number(value)) && Number(value) > 0;
    const validInputs = Number.isInteger(age) && positiveDecimal(patient.age) &&
      positiveDecimal(patient.weightKg) && positiveDecimal(patient.crcl) &&
      (indication !== "NVAF" || positiveDecimal(patient.serumCreatinineMgDl));
    if (!validInputs) {
      warn(result, "Indian apixaban review: verify adult age in completed years, positive weight and CrCl, and positive serum creatinine in mg/dL for NVAF. Use unambiguous decimal values; no dose generated.");
      return finalize(result);
    }
  }

  // LPDELI042025 section 4.3, p.6: a documented significant major-bleeding
  // lesion is contraindicated. An explicitly unresolved finding cannot be cleared.
  if (profile === "PFIZER_INDIA_PI" && Object.hasOwn(patient, "majorBleedingLesion")) {
    const lesion = normalizeClinicalBoolean(patient.majorBleedingLesion);
    if (lesion !== false) {
      if (lesion === true) result.status = "CONTRAINDICATED";
      warn(result, lesion === true
        ? "Pfizer India Eliquis PI section 4.3 (p.6): a lesion or condition considered a significant major-bleeding risk is contraindicated. No dose generated."
        : "Resolve the reported major-bleeding lesion assessment before dose generation.");
      return finalize(result);
    }
  }

  const safety = validateRequiredSafety(patient, result);
  if (!safety.complete) return finalize(result);
  const s = safety.values;
  if (s.activePathologicalBleeding) {
    result.status = "CONTRAINDICATED";
    warn(result, "Active clinically significant/pathological bleeding is a contraindication. Do not generate an apixaban dose.");
    return finalize(result);
  }
  if (s.severeHypersensitivity) {
    result.status = "CONTRAINDICATED";
    warn(result, "Severe hypersensitivity to apixaban or an excipient is a contraindication.");
    return finalize(result);
  }
  if (s.hepaticCoagulopathyWithBleedingRisk) {
    result.status = "CONTRAINDICATED";
    warn(result, "Hepatic disease associated with coagulopathy and clinically relevant bleeding risk is a contraindication.");
    return finalize(result);
  }
  if (s.mechanicalHeartValve) {
    warn(result, "Apixaban is not recommended in patients with prosthetic/mechanical heart valves. No dose generated.");
    return finalize(result);
  }
  if (s.triplePositiveAPS) {
    warn(result, "DOACs including apixaban are not recommended in triple-positive antiphospholipid syndrome because of recurrent thrombosis concerns. No dose generated.");
    return finalize(result);
  }

  const pregnancy = normalizeClinicalBoolean(patient.pregnancy);
  const breastfeeding = normalizeClinicalBoolean(patient.breastfeeding);
  if (pregnancy === null) {
    warn(result, "Pregnancy status is missing or unknown. Confirm an explicit Yes or No where pregnancy assessment applies; no dose generated.");
    return finalize(result);
  }
  if (breastfeeding === null) {
    warn(result, "Breastfeeding status is missing or unknown. Confirm an explicit Yes or No where breastfeeding assessment applies; no dose generated.");
    return finalize(result);
  }
  if (pregnancy === true) {
    const pregnancyNote = profile === "FDA_US_PI"
      ? "US FDA Eliquis PI: use during pregnancy is not recommended; assess maternal/fetal bleeding risk and obtain specialist review."
      : profile === "EMA_EU_PI"
        ? "EMA Eliquis SmPC: as a precaution, it is preferable to avoid apixaban during pregnancy; specialist review is required."
        : "The selected product information does not support routine apixaban use during pregnancy; specialist review is required.";
    warn(result, pregnancyNote);
    return finalize(result);
  }
  if (breastfeeding === true) {
    const lactationNote = profile === "FDA_US_PI"
      ? "US FDA Eliquis PI: advise not to breastfeed during apixaban treatment."
      : profile === "EMA_EU_PI"
        ? "EMA Eliquis SmPC: a decision must be made whether to discontinue breastfeeding or discontinue/withhold apixaban, taking account of the benefit of breastfeeding and therapy."
        : "The selected product information does not support routine apixaban use during breastfeeding; specialist review is required.";
    warn(result, lactationNote);
    return finalize(result);
  }

  const rawChildPugh = patient.childPughClass;
  const childPugh = typeof rawChildPugh === "string" ? rawChildPugh.trim().toUpperCase() : "";
  const liverDisease = normalizeClinicalBoolean(patient.liverDisease);
  const cirrhosis = normalizeClinicalBoolean(patient.cirrhosis);
  const liverStatus = norm(patient.liverStatus);
  const reportedHepaticClass = { "mild impairment": "A", "moderate impairment": "B", "severe impairment": "C" }[liverStatus];
  const invalidChildPugh = rawChildPugh != null &&
    (typeof rawChildPugh !== "string" || (childPugh !== "" && !VALID_CHILD_PUGH.includes(childPugh)));

  if (!VALID_CHILD_PUGH.includes(childPugh)) {
    if (liverStatus === "severe impairment") {
      warn(result, "Severe hepatic impairment is reported and Child–Pugh class is not documented. Apixaban is not recommended in severe hepatic impairment; obtain specialist review.");
      return finalize(result);
    }
    if (liverDisease === true || cirrhosis === true || reportedHepaticClass || invalidChildPugh) {
      warn(result, "Chronic liver disease, cirrhosis, or hepatic impairment is reported, but Child–Pugh class A, B or C is missing or incomplete. Document Child–Pugh class A, B or C before completing the hepatic safety assessment.");
      return finalize(result);
    }
    if (liverDisease === false && cirrhosis === false && liverStatus !== "unknown") {
      info(result, "No known chronic liver disease or cirrhosis is reported. A Child–Pugh score is not required solely for this screen; reassess if clinical findings or abnormal liver tests suggest hepatic impairment.");
    } else {
      warn(result, "Hepatic disease/cirrhosis history is missing or unknown and no Child–Pugh class is documented. Clarify hepatic history or document Child–Pugh class A, B or C; do not infer normal hepatic function.");
      return finalize(result);
    }
  } else if (reportedHepaticClass && childPugh !== reportedHepaticClass) {
    warn(result, "Recorded hepatic severity conflicts with the documented Child–Pugh class. Verify both findings and obtain specialist review before selecting a regimen.");
    return finalize(result);
  }
  if (childPugh === "C") {
    warn(result, "Severe hepatic impairment (Child–Pugh C): apixaban is not recommended. No dose generated.");
    return finalize(result);
  }
  if (childPugh === "B" && ["APIGY_PI", "FDA_US_PI"].includes(profile)) {
    warn(result, profile === "FDA_US_PI"
      ? "US FDA Eliquis PI: in Child–Pugh B, intrinsic coagulation abnormalities may be present and clinical experience is limited; dosing recommendations cannot be provided. No dose generated."
      : "APIGY information states that a dosing recommendation cannot be provided in moderate hepatic impairment (Child–Pugh B). No dose generated.");
    return finalize(result);
  }
  if (childPugh === "B" && profile === "EMA_EU_PI") {
    info(result, "EMA Eliquis SmPC: use with caution in Child–Pugh B; no dose adjustment is required in mild or moderate hepatic impairment, provided there is no hepatic coagulopathy with clinically relevant bleeding risk.");
  }
  if (childPugh === "B" && profile === "PFIZER_INDIA_PI") {
    info(result, "Pfizer India Eliquis PI: use with caution in Child–Pugh B; no dose adjustment is required in mild or moderate hepatic impairment. Confirm absence of hepatic coagulopathy and clinically relevant bleeding risk.");
  }
  if ((childPugh === "A" || childPugh === "B") && profile === "DR_REDDY_PI") {
    info(result, `Child–Pugh ${childPugh}: Dr. Reddy's PI advises caution in class A/B and no routine dose adjustment; verify the patient's hepatic status and the full product information.`);
  } else if (childPugh === "A" && profile === "APIGY_PI") {
    info(result, "Child–Pugh A: hepatic status assessed against the selected APIGY document. No dose adjustment is inferred by this module; verify the complete current product information.");
  } else if (childPugh === "A" && profile === "PFIZER_INDIA_PI") {
    info(result, "Pfizer India Eliquis PI: use with caution in Child–Pugh A; no dose adjustment is required in mild hepatic impairment.");
  } else if (childPugh === "A" && profile === "FDA_US_PI") {
    info(result, "US FDA Eliquis PI: no dose adjustment is required in mild hepatic impairment (Child–Pugh A).");
  } else if (childPugh === "A" && profile === "EMA_EU_PI") {
    info(result, "EMA Eliquis SmPC: use with caution in Child–Pugh A; no dose adjustment is required in mild hepatic impairment.");
  }

  if (["EMA_EU_PI", "PFIZER_INDIA_PI"].includes(profile)) {
    const localLabel = profile === "EMA_EU_PI" ? "EMA Eliquis SmPC" : "Pfizer India Eliquis PI";
    const initiating = ["newly diagnosed", "switching anticoagulant"].includes(norm(patient.treatmentStatus));
    const hepaticLabs = [
      ["ALT", patient.alt, patient.altUpperLimitNormal, 2, false],
      ["AST", patient.ast, patient.astUpperLimitNormal, 2, false],
      ["Total bilirubin", patient.bilirubin, patient.bilirubinUpperLimitNormal, 1.5, true]
    ];
    const supplied = value => value != null && (typeof value !== "string" || value.trim() !== "");
    for (const [name, resultValue, upperLimit, threshold, inclusive] of hepaticLabs) {
      if (!initiating && !supplied(resultValue) && !supplied(upperLimit)) continue;
      const value = toNumber(resultValue);
      const maximum = toNumber(upperLimit);
      if (value === null || value < 0 || maximum === null || maximum <= 0) {
        warn(result, `${localLabel} hepatic review: verify ${name} and its laboratory-specific upper limit of normal in matching units before relying on dose assessment.`);
        continue;
      }
      const ratio = value / maximum;
      const boundaryMatch = Math.abs(ratio - threshold) <= threshold * Number.EPSILON;
      const elevated = inclusive ? ratio >= threshold || boundaryMatch : ratio > threshold && !boundaryMatch;
      if (elevated) {
        warn(result, `${localLabel} hepatic review: ${name} ${inclusive ? "≥" : ">"}${threshold}× the laboratory upper limit of normal was a clinical trial exclusion. The label advises caution; an individualized prescriber review is required.`);
      }
    }
    if (result.warnings.length) return finalize(result);
  }

  if (patient.medications === undefined || !Array.isArray(patient.medications)) {
    warn(result, "Medication reconciliation is missing or invalid. Supply medications as an array and document its reconciliation status.");
    return finalize(result);
  }
  const reconciliationStatus = String(patient.medicationReconciliationStatus ?? "").trim().toUpperCase();
  const unresolvedMedicationCount = patient.unresolvedMedicationCount === undefined ? 0 : toNumber(patient.unresolvedMedicationCount);
  if (reconciliationStatus === "NOT_PERFORMED" || reconciliationStatus === "") {
    warn(result, "Medication reconciliation was not performed or its status is missing. Complete reconciliation before dose assessment.");
    return finalize(result);
  }
  if (reconciliationStatus === "INCOMPLETE") {
    warn(result, "Medication reconciliation is incomplete. Resolve the medication list before dose assessment.");
    return finalize(result);
  }
  if (patient.medications.length === 0 && reconciliationStatus !== "EMPTY_CONFIRMED") {
    warn(result, "Empty medication list cannot be marked complete. Confirm EMPTY_CONFIRMED only after reconciliation verifies that no medicines are reported.");
    return finalize(result);
  }
  if (patient.medications.length > 0 && reconciliationStatus === "EMPTY_CONFIRMED") {
    warn(result, "EMPTY_CONFIRMED conflicts with a populated medication list. Correct the reconciliation status before dose assessment.");
    return finalize(result);
  }
  if (patient.medications.length > 0 && reconciliationStatus !== "COMPLETE") {
    warn(result, "A populated medication list requires COMPLETE medication reconciliation before dose assessment.");
    return finalize(result);
  }
  if (!Number.isInteger(unresolvedMedicationCount) || unresolvedMedicationCount < 0 || unresolvedMedicationCount > 0) {
    warn(result, "Unresolved medication entries remain. Resolve all unmatched medicines before dose assessment.");
    return finalize(result);
  }
  result.interactions = getApixabanInteractions(patient.medications);
  if (result.interactions.unparsedItems.length) {
    warn(result, "One or more medication entries could not be interpreted. Complete manual medication reconciliation before relying on interaction screening.");
    return finalize(result);
  }

  const ix = result.interactions;
  if (ix.otherAnticoagulants.length || ix.thrombolytics.length) {
    warn(result, `Potential concomitant anticoagulant/thrombolytic detected: ${[...ix.otherAnticoagulants, ...ix.thrombolytics].join(", ")}. Concomitant use is generally contraindicated/not recommended except protocol-defined transitions or specific procedural circumstances. Do not generate a routine dose until the transition/indication is verified.`);
    return finalize(result);
  }

  if (profile === "PFIZER_INDIA_PI" && ix.strongDualInhibitors.length) {
    warn(result, `Pfizer India Eliquis PI section 4.5 (p.9): concomitant systemic strong CYP3A4/P-gp inhibitors (${ix.strongDualInhibitors.join(", ")}) are not recommended. Confirm systemic exposure; no dose generated.`);
    return finalize(result);
  }

  // India PI section 4.5 (p.9) distinguishes treatment from prevention.
  // Retain the conservative review requirement rather than inventing adjustments.
  if (profile === "PFIZER_INDIA_PI" && ix.strongDualInducers.length) {
    const names = ix.strongDualInducers.join(", ");
    warn(result, ["DVT", "PE"].includes(indication)
      ? `Pfizer India Eliquis PI section 4.5 (p.9): acute DVT/PE treatment with systemic strong CYP3A4/P-gp inducers (${names}) is not recommended; efficacy may be compromised. No dose generated.`
      : `Pfizer India Eliquis PI section 4.5 (p.9): prevention indications require caution with systemic strong CYP3A4/P-gp inducers (${names}); no label dose adjustment is specified. Verify route and clinical suitability before generating a candidate.`);
    return finalize(result);
  }

  // No adult automatic pathway is enabled below CrCl 15 mL/min or on dialysis.
  if (crcl < 15) {
    warn(result, profile === "FDA_US_PI"
      ? "US FDA Eliquis PI: patients with CrCl <15 mL/min were not enrolled in clinical efficacy/safety studies. No automatic dose is generated; specialist review is required."
      : "Selected product information does not support a routine adult pathway below CrCl 15 mL/min. No automatic dose is generated; specialist review is required.");
    return finalize(result);
  }

  const severeRenal = crcl < 30; // The below-15 hold above remains unconditional.
  const needsRenalConfirmation = severeRenal && (
    (indication === "ORTHO_VTEP" && ["FDA_US_PI", "EMA_EU_PI", "PFIZER_INDIA_PI"].includes(profile)) ||
    (["DVT", "PE", "EXTENDED_VTE"].includes(indication) && ["EMA_EU_PI", "PFIZER_INDIA_PI"].includes(profile)) ||
    (indication === "NVAF" && profile === "PFIZER_INDIA_PI")
  );
  if (needsRenalConfirmation && patient.severeRenalReviewConfirmed !== true) {
    warn(result, "At CrCl 15 to below 30 mL/min, verify the exact regional product, stable renal status without dialysis, and bleeding-risk review with the prescriber.");
    return finalize(result);
  }
  const renalSuffix = needsRenalConfirmation ? "_SEVERE_RENAL" : "";
  if (needsRenalConfirmation) {
    instruction(result, profile === "EMA_EU_PI"
      ? "The EMA label advises caution for VTE prevention or treatment in severe renal impairment. Confirm the documented bleeding surveillance plan."
      : "Reassess renal function and monitor bleeding under the documented prescriber plan; verify the applicable product label.");
  }

  if (recordedIndication === "PE") {
    const unstablePE = normalizeClinicalBoolean(patient.hemodynamicallyUnstablePE);
    if (unstablePE === null) {
      warn(result, "Confirm whether PE is haemodynamically unstable or requires thrombolysis/embolectomy.");
      return finalize(result);
    }
    if (unstablePE) {
      warn(result, "Apixaban is not recommended as an alternative to unfractionated heparin for haemodynamically unstable PE or PE requiring thrombolysis/pulmonary embolectomy.");
      return finalize(result);
    }
  }

  if (indication === "ORTHO_VTEP") {
    const plan = patient.orthopaedicPlan;
    const hours = toNumber(plan?.hoursAfterSurgery);
    const hip = plan?.procedure === "HIP";
    if ((!hip && plan?.procedure !== "KNEE") || hours === null || hours < 12 || hours > 24 ||
        plan?.haemostasisConfirmed !== true || plan?.neuraxialSafetyVerified !== true ||
        plan?.initialDoseConfirmed !== true || (severeRenal && !needsRenalConfirmation)) {
      warn(result, "Postoperative first-dose review requires confirmed elective hip or knee replacement, haemostasis and neuraxial safety, a 12–24 hour interval and the applicable confirmed renal pathway.");
      return finalize(result);
    }
    const duration = region === "USA" ? (hip ? "35 days" : "12 days") : (hip ? "32–38 days" : "10–14 days");
    setDose(result, "2.5 mg");
    result.treatmentPhase = "Initial postoperative prophylaxis";
    result.doseRuleId = `APIXABAN_${region}_ORTHO_${plan.procedure}${renalSuffix}`;
    instruction(result, `Oral 2.5 mg twice daily, with the first dose at 12–24 hours after surgery and label duration of ${duration}. Confirm the proposed course with the treating clinician.`);
  }

  // Generate indication-specific regimen.
  if (indication === "NVAF") {
    const reduction = getNVAFReductionCriteria(patient);
    result.criteria = reduction.criteria;
    if (!reduction.complete) {
      warn(result, `NVAF dose-reduction assessment incomplete. Missing: ${reduction.missing.join(", ")}.`);
      return finalize(result);
    }
    if (profile === "EMA_EU_PI" && crcl >= 15 && crcl < 30) {
      setDose(result, "2.5 mg");
      instruction(result, "EMA EU NVAF: CrCl 15–29 mL/min (severe renal impairment) — 2.5 mg orally twice daily, per SmPC section 4.2. Prescriber review remains mandatory.");
    } else if (profile !== "FDA_US_PI" && severeRenal && !needsRenalConfirmation) {
      warn(result, "CrCl 15–29 mL/min: severe renal impairment requires individual prescriber review against the selected product information. No automatic NVAF dose is generated by this module.");
      return finalize(result);
    } else if (reduction.meetsTwoCriteria) {
      if (profile === "PFIZER_INDIA_PI") result.doseRuleId = `APIXABAN_INDIA_NVAF_REDUCED${renalSuffix}`;
      setDose(result, "2.5 mg");
      instruction(result, "NVAF: at least TWO of the THREE criteria are present (age ≥80 years, weight ≤60 kg, serum creatinine ≥1.5 mg/dL), consistent with the selected product information profile.");
      if (profile === "APIGY_PI") {
        info(result, "Source discrepancy: the supplied APIGY PI has broader one-or-more wording. This engine retains the two-of-three criterion and requires verification against the exact current locally approved product information.");
      }
    } else {
      if (profile === "PFIZER_INDIA_PI") result.doseRuleId = `APIXABAN_INDIA_NVAF_STANDARD${renalSuffix}`;
      setDose(result, "5 mg");
      instruction(result, "NVAF standard dose: 5 mg orally twice daily when fewer than two of the three dose-reduction criteria are present.");
      if (profile === "APIGY_PI") info(result, "Source discrepancy: the supplied APIGY PI states one-or-more risk factors, but the Dr. Reddy's PI and established apixaban NVAF rule use two of three age/weight/serum-creatinine criteria. This engine does not implement the APIGY one-or-more wording pending verification against the current locally approved PI.");
    }
  }

  if (indication === "DVT" || indication === "PE") {
    const day = toNumber(patient.treatmentDay);
    if (!["number", "string"].includes(typeof patient.treatmentDay) || !Number.isSafeInteger(day) || day < 1) {
      warn(result, "Enter treatmentDay as an integer (day 1 onward), counted from the start of the apixaban acute-treatment regimen.");
      return finalize(result);
    }
    const phase = day <= 7 ? "INITIAL" : "CONTINUATION";
    if (requestedPhase && requestedPhase !== "TREATMENT" && requestedPhase !== phase) {
      warn(result, "The recorded treatment phase conflicts with the apixaban treatment day. Confirm the regimen timeline before dose assessment.");
      return finalize(result);
    }
    result.treatmentPhase = phase;
    result.doseRuleId = `APIXABAN_${region}_VTE_${phase}${renalSuffix}`;
    if (day <= 7) {
      setDose(result, "10 mg");
      instruction(result, "Acute DVT/PE: 10 mg orally twice daily for the first 7 days.");
    } else {
      setDose(result, "5 mg");
      instruction(result, "Acute DVT/PE: 5 mg orally twice daily after the first 7 days.");
    }
    instruction(result, "Do not apply NVAF age/weight/serum-creatinine dose-reduction criteria to acute DVT/PE treatment.");
  }

  if (indication === "EXTENDED_VTE") {
    const months = toNumber(patient.completedTreatmentMonths);
    if (!["number", "string"].includes(typeof patient.completedTreatmentMonths) || months === null || months < 6) {
      warn(result, "Extended recurrence prevention requires at least 6 completed months of initial DVT/PE anticoagulant treatment. No extended-phase dose generated.");
      return finalize(result);
    }
    if (severeRenal && profile !== "FDA_US_PI" && !needsRenalConfirmation) {
      warn(result, "The selected profile does not support this renal pathway without specialist review.");
      return finalize(result);
    }
    result.treatmentPhase = "EXTENDED";
    result.doseRuleId = `APIXABAN_${region}_VTE_EXTENDED${renalSuffix}`;
    setDose(result, "2.5 mg");
    instruction(result, "Extended prevention of recurrent DVT/PE: 2.5 mg orally twice daily after at least 6 months of initial treatment.");
  }

  if (result.doseRuleId) {
    result.doseSource = { ...VTE_DOSE_SOURCES[profile],
      ...(indication === "ORTHO_VTEP" ? {
        section: region === "USA" ? "2.1" : "4.2",
        url: region === "USA" ? "https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/202155s042lbl.pdf#page=4"
          : region === "EU" ? "https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf#page=2"
          : "https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=2"
      } : {}),
      ...(needsRenalConfirmation ? {
        section: region === "USA" ? "2.1, 8.6" : region === "EU" ? "4.2, 4.4" : "4.2",
        url: region === "USA" ? "https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/202155s042lbl.pdf#page=23"
          : region === "EU" ? "https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf#page=4"
          : "https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=4"
      } : {}),
      document: APixabanRules.sources[profile] };
  }

  // Regional strong dual P-gp/CYP3A4 interaction rules are not interchangeable.
  if (ix.strongDualInhibitors.length) {
    const names = ix.strongDualInhibitors.join(", ");
    const initialVte = ["DVT", "PE"].includes(indication) && result.treatmentPhase === "INITIAL" && result.dose === "10 mg";
    const continuationVte = ["DVT", "PE"].includes(indication) && result.treatmentPhase === "CONTINUATION" &&
      result.dose === "5 mg" && options.usApixabanContinuationFiveConfirmed === true;
    if (profile === "FDA_US_PI" && ((indication === "NVAF" && result.dose === "5 mg") || initialVte || continuationVte) &&
        options.usApixabanAdjustmentConfirmed === true &&
        ix.strongDualInhibitors.length === 1 &&
        ["ketoconazole", "itraconazole", "ritonavir"].includes(norm(ix.strongDualInhibitors[0]))) {
      const usual = result.dose;
      setDose(result, initialVte ? "5 mg" : "2.5 mg");
      result.doseRuleId = initialVte ? "APIXABAN_USA_VTE_INITIAL_CONFIRMED_DUAL_INHIBITOR"
        : continuationVte ? "APIXABAN_USA_VTE_CONTINUATION_CONFIRMED_DUAL_INHIBITOR"
        : "APIXABAN_USA_NVAF_CONFIRMED_DUAL_INHIBITOR";
      if (initialVte) {
        result.instructions = result.instructions.filter(value => !value.startsWith("Acute DVT/PE: 10 mg"));
        instruction(result, "This candidate applies to the documented initial treatment phase only. Reassess the regimen when the phase or inhibitor changes.");
      }
      if (continuationVte) {
        result.instructions = result.instructions.filter(value => !value.startsWith("Acute DVT/PE: 5 mg"));
        instruction(result, "This candidate applies to the verified VTE continuation phase with the current inhibitor. Reassess when the inhibitor or treatment phase changes.");
      }
      result.doseSource = {
        document: APixabanRules.sources.FDA_US_PI, section: "2.6 and 7.1",
        version: "June 2026, FDA Reference ID 5822317",
        url: "https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf#page=6"
      };
      instruction(result, `This candidate reflects the 50% reduction from the confirmed unadjusted ${usual} twice-daily regimen. Confirm bleeding monitoring and reassess when the inhibitor changes.`);
    } else if (profile === "FDA_US_PI") {
      result.dose = null;
      result.doseGenerated = false;
      warn(result, `US FDA Eliquis PI: combined strong P-gp/CYP3A4 inhibitors (${names}) require a 50% dose reduction when the usual dose is 5 mg or 10 mg twice daily; avoid coadministration when the patient is already receiving 2.5 mg twice daily. NOACare does not automatically calculate this interaction adjustment; no dose is displayed and prescriber/pharmacist review is required.`);
      return finalize(result);
    } else if (profile === "EMA_EU_PI") {
      result.dose = null;
      result.doseGenerated = false;
      warn(result, `EMA EU SmPC: concomitant systemic treatment with strong inhibitors of both CYP3A4 and P-gp (${names}) is not recommended. No dose generated.`);
      return finalize(result);
    } else if (profile === "DR_REDDY_PI" || profile === "PFIZER_INDIA_PI") {
      result.dose = null;
      result.doseGenerated = false;
      const sourceName = profile === "PFIZER_INDIA_PI" ? "Pfizer India Eliquis PI" : "Dr. Reddy's supplied PI";
      warn(result, `${sourceName}: strong dual P-gp/CYP3A4 inhibitor (${names}) requires product-specific review; no dose generated.`);
      return finalize(result);
    } else {
      warn(result, `Strong dual P-gp/CYP3A4 inhibitor detected (${names}); verify the selected product information. No automatic interaction adjustment is generated.`);
      return finalize(result);
    }
  }

  if (ix.strongDualInducers.length) {
    const names = ix.strongDualInducers.join(", ");
    if (profile === "FDA_US_PI") {
      result.dose = null;
      result.doseGenerated = false;
      warn(result, `US FDA Eliquis PI: avoid concomitant use with combined strong P-gp/CYP3A4 inducers (${names}) because apixaban exposure is reduced. No dose generated.`);
      return finalize(result);
    }
    if (profile === "EMA_EU_PI") {
      if (indication === "DVT" || indication === "PE") {
        result.dose = null;
        result.doseGenerated = false;
        warn(result, `EMA EU SmPC: apixaban is not recommended for DVT/PE treatment with systemic strong CYP3A4/P-gp inducers (${names}) because efficacy may be compromised. No dose generated.`);
        return finalize(result);
      }
      warn(result, `EMA EU SmPC: use with caution for this prevention indication with strong CYP3A4/P-gp inducer (${names}); exposure and efficacy may be reduced. Prescriber review required.`);
    } else {
      warn(result, `Strong dual P-gp/CYP3A4 inducer detected (${names}); apply only the selected local product information and obtain prescriber review.`);
    }
  }

  if (ix.antiplatelets.length) {
    const nonAspirin = ix.antiplatelets.filter((m) => !["aspirin", "acetylsalicylic acid"].includes(m));
    if (nonAspirin.length && profile === "DR_REDDY_PI") {
      warn(result, `Dr. Reddy's PI states concomitant antiplatelet medicines other than aspirin are not recommended: ${nonAspirin.join(", ")}. Specialist review required.`);
    } else {
      warn(result, `Bleeding risk may increase with antiplatelet co-medication: ${ix.antiplatelets.join(", ")}. Confirm indication and necessity.`);
    }
  }
  if (ix.nsaids.length) warn(result, `Bleeding risk may increase with NSAID co-medication: ${ix.nsaids.join(", ")}. Review necessity and safer alternatives.`);
  if (ix.ssriSnri.length) warn(result, `Potential additional bleeding risk with SSRI/SNRI co-medication: ${ix.ssriSnri.join(", ")}. Monitor and review clinically.`);

  if (normalizeClinicalBoolean(patient.majorBleedingLesion) === true) {
    warn(result, "A lesion/condition associated with major bleeding risk is reported. The APIGY PI lists specified high-risk lesions/conditions as contraindications; urgent prescriber review is required.");
    if (profile === "APIGY_PI") {
      result.dose = null;
      result.doseGenerated = false;
      return finalize(result);
    }
  }

  if (indication === "NVAF" && patient.cardioversion?.cardioversionRequested === "Yes") {
    const plan = patient.cardioversion;
    const supported = ["EMA_EU_PI", "PFIZER_INDIA_PI"].includes(profile);
    const advice = supported && assessEliquisCardioversion(plan, result.dose);
    if (!advice || result.warnings.length) {
      warn(result, "Cardioversion assessment held. Verify regional product, history, imaging without thrombus, dose timing, safety and post-procedure plan.");
      result.dose = null;
      result.doseGenerated = false;
      return finalize(result);
    }
    result.doseRuleId = `APIXABAN_${region}_NVAF_CARDIOVERSION_START`;
    result.treatmentPhase = "Cardioversion plan; displayed dose is maintenance";
    result.doseSource = { ...VTE_DOSE_SOURCES[profile], section: "4.2 (cardioversion)",
      url: region === "EU" ? "https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf#page=5"
        : "https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=5" };
    instruction(result, advice);
    instruction(result, "Follow the documented post-procedure anticoagulation plan and reassess long-term stroke risk. Do not stop anticoagulation based solely on successful rhythm restoration.");
  }

  info(result, `Reference used: ${APixabanRules.sources[profile]}.`);
  if (["DR_REDDY_PI", "APIGY_PI", "PFIZER_INDIA_PI"].includes(profile)) {
    info(result, "Verify the currently applicable Indian-approved product information and institutional protocol before clinical use; the supplied documents do not by themselves establish Indian regulatory approval.");
  } else {
    info(result, `Regional reference profile selected: ${profile}. Verify the exact marketed presentation and current local product information before clinical use.`);
  }
  info(result, "Apixaban has no routine INR-based dose monitoring. PT/INR/aPTT should not be used to quantify its anticoagulant effect; a calibrated apixaban anti-factor Xa assay may be considered in selected exceptional situations where available and clinically appropriate.");
  info(result, "HAS-BLED is not an apixaban dose-calculation tool and must not be used to select 2.5 mg versus 5 mg.");

  result.status = result.doseGenerated
    ? (result.warnings.length ? "REVIEW_REQUIRED" : "DOSE_SUGGESTION_AVAILABLE")
    : "REVIEW_REQUIRED";
  return finalize(result);
}

/** Utility for UI display; does not calculate a dose or replace a transition protocol. */
export function getApixabanAdministrationAdvice() {
  return [
    "May be taken with or without food.",
    "If a dose is missed, take it as soon as possible on the same day and resume twice-daily dosing; do not double the next dose.",
    "Crushing/NG administration instructions are product-specific; follow the exact locally approved tablet information."
  ];
}

/** Per supplied APIGY PI / Dr. Reddy's PI: perioperative interruption is risk-based. */
export function getApixabanPerioperativeAdvice(bleedingRisk) {
  const risk = norm(bleedingRisk);
  if (["low", "minimal"].includes(risk)) return { holdHours: 24, note: "Supplied PI: discontinue at least 24 hours before a low-bleeding-risk elective procedure; restart only after adequate haemostasis and prescriber assessment." };
  if (["moderate", "high"].includes(risk)) return { holdHours: 48, note: "Supplied PI: discontinue at least 48 hours before a moderate/high-bleeding-risk elective procedure; restart only after adequate haemostasis and prescriber assessment." };
  return { holdHours: null, note: "Procedure bleeding risk is required. Neuraxial procedures need a separate specialist anaesthesia protocol; do not use this general perioperative helper." };
}
