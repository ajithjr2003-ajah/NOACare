/**
 * NOACare — Apixaban clinical decision rules
 *
 * Reference profiles are intentionally kept separate:
 *   DR_REDDY_PI = user-supplied Dr. Reddy's Approved Professional Information,
 *                 dated 30-Oct-2023 (Pty Ltd document; not proof of Indian approval).
 *   APIGY_PI     = user-supplied APIGY prescribing information (jurisdiction/current
 *                 Indian marketing authorisation must be independently confirmed).
 *
 * This is an educational/research CDS prototype, not an autonomous prescriber.
 * It does not replace the current locally approved PI, institutional protocol,
 * prescriber assessment, or pharmacist verification.
 */

export const APIXABAN_RULE_VERSION = "1.0.1-review";

export const APixabanRules = Object.freeze({
  drug: "Apixaban",
  genericName: "apixaban",
  route: "Oral",
  frequency: "Twice daily",
  supportedProfiles: ["DR_REDDY_PI", "APIGY_PI"],
  sources: {
    DR_REDDY_PI: "Dr. Reddy's APIXABAN 2.5/5 DRL Approved Professional Information, dated 30-Oct-2023",
    APIGY_PI: "APIGY Apixaban Tablets Prescribing Information supplied by the user; jurisdiction/version to be confirmed"
  },
  scope: {
    supported: ["NVAF", "DVT", "PE", "EXTENDED_VTE"],
    specialistReviewOnly: ["LVT"],
    adultOnly: true
  }
});

const SUPPORTED_PROFILES = APixabanRules.supportedProfiles;
const VALID_CHILD_PUGH = ["A", "B", "C"];

const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const norm = (value) => String(value ?? "").trim().toLowerCase();

export function normalizeClinicalBoolean(value) {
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
  doseGenerated: false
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
  result.requiresPrescriberReview = result.status !== "DOSE_SUGGESTION_AVAILABLE" || result.warnings.length > 0;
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
 *  options.labelProfile: DR_REDDY_PI | APIGY_PI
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

  const indication = String(patient.indication ?? "").trim().toUpperCase();
  result.indication = indication || null;

  if (indication === "LVT") {
    warn(result, "LVT is not an approved apixaban indication in either supplied reference. No dose is generated; specialist-directed treatment and documented evidence review are required.");
    return finalize(result);
  }
  if (!["NVAF", "DVT", "PE", "EXTENDED_VTE"].includes(indication)) {
    warn(result, "Unsupported indication. Select NVAF, DVT, PE or EXTENDED_VTE. Orthopaedic postoperative VTE prophylaxis is not enabled in this patient-assessment pathway.");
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
  if (pregnancy === true) {
    warn(result, "Apixaban is not recommended during pregnancy in the Dr. Reddy's PI; urgent specialist review and an appropriate anticoagulation plan are required.");
    return finalize(result);
  }
  if (breastfeeding === true) {
    warn(result, "Apixaban is not recommended during breastfeeding in the Dr. Reddy's PI; specialist review is required.");
    return finalize(result);
  }

  const childPugh = String(patient.childPughClass ?? "").trim().toUpperCase();
  if (!VALID_CHILD_PUGH.includes(childPugh)) {
    warn(result, "Document Child–Pugh class A, B or C before completing the hepatic safety assessment.");
    return finalize(result);
  }
  if (childPugh === "C") {
    warn(result, "Severe hepatic impairment (Child–Pugh C): apixaban is not recommended. No dose generated.");
    return finalize(result);
  }
  if (childPugh === "B" && profile === "APIGY_PI") {
    warn(result, "APIGY information states that a dosing recommendation cannot be provided in moderate hepatic impairment (Child–Pugh B). No dose generated.");
    return finalize(result);
  }
  if (childPugh === "A" || childPugh === "B") {
    info(result, `Child–Pugh ${childPugh}: use hepatic impairment guidance from the selected product information; Dr. Reddy's PI advises caution in class A/B and no routine dose adjustment.`);
  }

  if (patient.medications === undefined || !Array.isArray(patient.medications)) {
    warn(result, "Medication reconciliation is missing or invalid. Supply medications as an array; an empty array means reconciliation was completed and no medicines were reported.");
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

  // Renal limits: both supplied PI documents do not recommend use below CrCl 15 mL/min.
  if (crcl < 15) {
    warn(result, "CrCl <15 mL/min: apixaban is not recommended in the Dr. Reddy's PI; no automatic dose is generated.");
    return finalize(result);
  }

  if (indication === "PE") {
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

  // Generate indication-specific regimen.
  if (indication === "NVAF") {
    const reduction = getNVAFReductionCriteria(patient);
    result.criteria = reduction.criteria;
    if (!reduction.complete) {
      warn(result, `NVAF dose-reduction assessment incomplete. Missing: ${reduction.missing.join(", ")}.`);
      return finalize(result);
    }
    if (crcl < 30) {
  warn(
    result,
    "CrCl 15–29 mL/min: severe renal impairment requires individual prescriber review against the selected product information. No automatic NVAF dose is generated by this module."
  );
  return finalize(result);
} else if (reduction.meetsTwoCriteria) {
      setDose(result, "2.5 mg");
      instruction(result, "NVAF: at least TWO of the THREE criteria are present (age ≥80 years, weight ≤60 kg, serum creatinine ≥1.5 mg/dL). The APIGY document's broader one-or-more wording is flagged as a source discrepancy and is not used by this rule engine.");
    } else {
      setDose(result, "5 mg");
      instruction(result, "NVAF standard dose: 5 mg orally twice daily when fewer than two of the three dose-reduction criteria are present.");
      if (profile === "APIGY_PI") info(result, "Source discrepancy: the supplied APIGY PI states one-or-more risk factors, but the Dr. Reddy's PI and established apixaban NVAF rule use two of three age/weight/serum-creatinine criteria. This engine does not implement the APIGY one-or-more wording pending verification against the current locally approved PI.");
    }
  }

  if (indication === "DVT" || indication === "PE") {
    if (crcl < 30) {
      warn(result, "CrCl 15–29 mL/min: the Dr. Reddy's PI advises caution for VTE treatment. Specialist review is required before using the regimen generated below.");
    }
    const day = toNumber(patient.treatmentDay);
    if (day === null || !Number.isInteger(day) || day < 1) {
      warn(result, "Enter treatmentDay as an integer (day 1 onward), counted from the start of the apixaban acute-treatment regimen.");
      return finalize(result);
    }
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
    if (months === null || months < 6) {
      warn(result, "Extended recurrence prevention requires at least 6 completed months of initial DVT/PE anticoagulant treatment. No extended-phase dose generated.");
      return finalize(result);
    }
    if (crcl < 30) warn(result, "CrCl 15–29 mL/min: use apixaban with caution for recurrent DVT/PE prevention; specialist review is required.");
    setDose(result, "2.5 mg");
    instruction(result, "Extended prevention of recurrent DVT/PE: 2.5 mg orally twice daily after at least 6 months of initial treatment.");
  }

  // Profile-specific strong dual inhibitor handling.
  if (ix.strongDualInhibitors.length) {
    const names = ix.strongDualInhibitors.join(", ");
    if (profile === "DR_REDDY_PI") {
      result.dose = null;
      result.doseGenerated = false;
      warn(result, `Dr. Reddy's PI: concomitant systemic strong dual P-gp/CYP3A4 inhibitors (${names}) are not recommended. No dose generated.`);
      return finalize(result);
    }
    if (profile === "APIGY_PI") {
      if (result.dose === "2.5 mg") {
        result.dose = null;
        result.doseGenerated = false;
        warn(result, `APIGY PI: avoid a strong dual P-gp/CYP3A4 inhibitor (${names}) when the patient is already receiving 2.5 mg twice daily. No dose generated.`);
        return finalize(result);
      }
      if (result.dose === "5 mg") {
        result.dose = "2.5 mg";
        instruction(result, `APIGY PI interaction adjustment: reduce 5 mg twice-daily dose by 50% because of ${names}; prescriber verification is required.`);
      } else if (result.dose === "10 mg") {
        result.dose = "5 mg";
        instruction(result, `APIGY PI interaction adjustment: reduce 10 mg twice-daily dose by 50% because of ${names}; prescriber verification is required.`);
      }
      warn(result, "Strong dual inhibitor interaction requires prescriber/pharmacist verification before any dose is used.");
    }
  }

  // Strong dual inducers: different recommendations in the two supplied PIs.
  if (ix.strongDualInducers.length) {
    const names = ix.strongDualInducers.join(", ");
    if (profile === "APIGY_PI") {
      result.dose = null;
      result.doseGenerated = false;
      warn(result, `APIGY PI: avoid concomitant strong dual P-gp/CYP3A4 inducers (${names}) because apixaban exposure may fall. No dose generated.`);
      return finalize(result);
    }
    if (profile === "DR_REDDY_PI") {
      if (indication === "DVT" || indication === "PE") {
        result.dose = null;
        result.doseGenerated = false;
        warn(result, `Dr. Reddy's PI: do not use apixaban for DVT/PE treatment with strong dual P-gp/CYP3A4 inducers (${names}); efficacy may be compromised. No dose generated.`);
        return finalize(result);
      }
      warn(result, `Dr. Reddy's PI: use caution with strong dual P-gp/CYP3A4 inducer (${names}) for this indication; specialist review is required.`);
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

  info(result, `Reference used: ${APixabanRules.sources[profile]}.`);
  info(result, "Verify the currently applicable Indian-approved product information and institutional protocol before clinical use; the supplied documents do not by themselves establish Indian regulatory approval.");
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
