/**
 * NOACare server-side assessment completion checks.
 *
 * These are workflow/data-integrity checks, not clinical decision rules.
 * They do not approve a prescription, validate a dose, or establish clinical validity.
 */
const { lvtDocumentationIssues } = require("./indiaLvtDocumentation.cjs");
const { indiaIndicationAllowed, INDIA_SCOPE_MESSAGE } = require("./indiaScope.cjs");
const { normalizeRegulatoryRegion } = require("./regulatoryRegion");
const { reviewInputBindingIssue } = require("./reviewInputBinding.cjs");
const { pendingMedicationEntryIssue } = require("./pendingMedicationEntry.cjs");
const { validateAndNormalizeClinicalInputs } = require("./universalClinicalUnits.cjs");

const ALLOWED_INDICATIONS = new Set(["NVAF", "DVT", "PE", "EXTENDED_VTE"]);
const REGIONAL_ASSESSMENTS = {
  ORTHO_VTEP: {
    USA: ["Apixaban", "Dabigatran", "Rivaroxaban"],
    EU: ["Apixaban", "Dabigatran", "Rivaroxaban"]
  },
  CAD: { USA: ["Rivaroxaban"], EU: ["Rivaroxaban"] },
  PAD: { USA: ["Rivaroxaban"], EU: ["Rivaroxaban"] },
  ACS: { EU: ["Rivaroxaban"] },
  ACUTELY_ILL_VTE_PROPHYLAXIS: { USA: ["Rivaroxaban"] }
};
const ALLOWED_NOACS = new Set(["Apixaban", "Dabigatran", "Edoxaban", "Rivaroxaban"]);
const ALLOWED_TREATMENT_STATUSES = new Set([
  "Newly diagnosed",
  "Already on NOAC",
  "Switching anticoagulant"
]);
const RECONCILIATION_STATES = new Set(["COMPLETE", "EMPTY_CONFIRMED"]);

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function numeric(value) {
  if (typeof value === "number") return value;
  const input = text(value);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(input)) return NaN;
  return Number(input);
}

// The database may store a completed assessment, but a malformed medicine entry
// must never be represented as a completed medication review. An unresolved,
// accurately named medicine may still be documented; the separate DDI engine
// must retain its unresolved-interaction hold.
function validRecordedMedication(item) {
  if (typeof item === "string") return Boolean(text(item));
  if (!isPlainObject(item)) return false;

  const identityFields = ["name", "genericName", "ingredient", "activeIngredient", "active_ingredient", "displayName"];
  if (identityFields.some(key => item[key] != null && typeof item[key] !== "string")) return false;
  if (!identityFields.some(key => text(item[key]))) return false;

  if (item.ingredientResolutionStatus != null && typeof item.ingredientResolutionStatus !== "string") return false;
  if (item.ingredients != null) {
    if (!Array.isArray(item.ingredients) || !item.ingredients.every(ingredient =>
      isPlainObject(ingredient) && text(ingredient.name) &&
      (ingredient.genericName == null || typeof ingredient.genericName === "string")
    )) return false;
  }
  if (item.ingredientResolutionStatus === "resolved" &&
      (!Array.isArray(item.ingredients) || item.ingredients.length === 0)) return false;
  return true;
}


// Stored dose/DDI screens are clinician review artifacts; after earlier steps
// change, their original drug, indication and jurisdiction must still match.
// An unsupported/malformed saved context is not evidence of a clean review.
function normalizedCandidateRegion(value) {
  const v = text(value).toUpperCase();
  if (["USA", "US", "UNITED STATES"].includes(v)) return "USA";
  if (["EU", "EEA", "EUROPE", "EUROPEAN UNION"].includes(v)) return "EU";
  if (["INDIA", "IN"].includes(v)) return "India";
  return null;
}
function normalizedReviewIndication(value) {
  const v = text(value).toUpperCase();
  if (["DVT_PE", "VTE", "EXTENDED_VTE"].includes(v)) return "VTE";
  if (["ORTHOPAEDIC_VTE_PROPHYLAXIS", "ORTHO_VTEP"].includes(v)) return "ORTHO_VTEP";
  return v || null;
}
function indicationAgrees(a, b) {
  const left = normalizedReviewIndication(a);
  const right = normalizedReviewIndication(b);
  return Boolean(left && right && (left === right ||
    left === "VTE" && ["DVT", "PE"].includes(right) ||
    right === "VTE" && ["DVT", "PE"].includes(left)));
}
function savedContextAgrees(source, { drug, region, indication, isDDI = false }) {
  if (!isPlainObject(source)) return false;
  const identity = isDDI ? source.checkedAnticoagulant : source.drug;
  return Boolean(text(identity) && text(drug) &&
    text(identity).toLowerCase() === text(drug).toLowerCase() &&
    region && normalizedCandidateRegion(source.regulatoryRegion ?? source.region) === region &&
    indicationAgrees(source.indication, indication));
}

function validateAssessmentForCompletion(patientData) {
  const errors = [];

  if (!isPlainObject(patientData)) {
    return { valid: false, errors: ["Patient assessment data is missing or invalid."] };
  }

  const clinicalInfo = patientData.clinicalInfo;
  const laboratoryVitals = patientData.laboratoryVitals;
  const medicationDetails = patientData.medicationDetails;
  const continuityIssue = require("./indiaContinuityRecord.cjs").continuityIssue(patientData);
  if (continuityIssue) errors.push(continuityIssue);

  if (!isPlainObject(clinicalInfo) || Object.keys(clinicalInfo).length === 0) {
    errors.push("Clinical information section is missing.");
  }
  if (!isPlainObject(laboratoryVitals) || Object.keys(laboratoryVitals).length === 0) {
    errors.push("Laboratory and vitals section is missing.");
  }
  if (!isPlainObject(medicationDetails) || Object.keys(medicationDetails).length === 0) {
    errors.push("Medication details section is missing.");
  }

  // Patient demographic/measurement integrity. NOACare Release 1 is adult-only.
  const age = numeric(patientData.age);
  const height = numeric(patientData.height);
  const weight = numeric(patientData.weight);
  // The latest measured creatinine in Step 3 is authoritative for renal assessment.
  const serumCreatinine = numeric(laboratoryVitals?.serumCreatinine);

  if (!Number.isInteger(age) || age < 18 || age > 120) {
    errors.push("Patient age must be a valid adult age (18–120 years).");
  }
  if (!["male", "female"].includes(text(patientData.sex).toLowerCase())) {
    errors.push("Patient sex must be recorded as male or female for the current adult workflow.");
  }
  if (!Number.isFinite(height) || height <= 0 || height > 250) {
    errors.push("Patient height must be a valid positive value in centimetres.");
  }
  if (!Number.isFinite(weight) || weight <= 0 || weight > 500) {
    errors.push("Patient weight must be a valid positive value in kilograms.");
  }
  if (!Number.isFinite(serumCreatinine) || serumCreatinine <= 0) {
    errors.push("Latest laboratory serum creatinine (mg/dL) must be recorded as a valid positive value in Laboratory & Vitals.");
  }

  const hasExplicitUnitMetadata = (
    Object.hasOwn(patientData, "weightUnit") || Object.hasOwn(patientData, "weightRaw") ||
    Object.hasOwn(patientData, "heightUnit") || Object.hasOwn(patientData, "heightRaw") ||
    Object.hasOwn(patientData, "creatinineUnit") || Object.hasOwn(patientData, "creatinineRaw") ||
    (isPlainObject(laboratoryVitals) && (
      Object.hasOwn(laboratoryVitals, "serumCreatinineUnit") || Object.hasOwn(laboratoryVitals, "serumCreatinineRaw")
    ))
  );
  if (hasExplicitUnitMetadata) {
    const unitCheck = validateAndNormalizeClinicalInputs({
      patient: patientData,
      laboratoryVitals: isPlainObject(laboratoryVitals) ? laboratoryVitals : {},
    });
    if (!unitCheck.valid) {
      errors.push(...unitCheck.errors);
    } else {
      if (unitCheck.weightResult?.ok && Number.isFinite(weight) &&
          Math.abs(weight - unitCheck.weightResult.valueKg) > 1e-4) {
        errors.push("Normalized patient weight disagrees with recorded raw weight and unit.");
      }
      if (unitCheck.heightResult?.ok && Number.isFinite(height) &&
          Math.abs(height - unitCheck.heightResult.valueCm) > 1e-4) {
        errors.push("Normalized patient height disagrees with recorded raw height and unit.");
      }
      if (unitCheck.labCreatinineResult?.ok && Number.isFinite(serumCreatinine) &&
          Math.abs(serumCreatinine - unitCheck.labCreatinineResult.valueMgDl) > 1e-4) {
        errors.push("Normalized laboratory serum creatinine disagrees with recorded raw value and unit.");
      }
    }
  }

  const region = normalizeRegulatoryRegion(patientData.regulatoryRegion);
  const medicationRegion = normalizeRegulatoryRegion(medicationDetails?.regulatoryRegion);
  // The top-level region is the authoritative product-label jurisdiction.
  // Missing legacy regions may remain in saved drafts, but may not complete.
  // If a step stores its own region, it must agree with the selected region.
  const clinicalRegion = normalizeRegulatoryRegion(clinicalInfo?.regulatoryRegion);
  const laboratoryRegion = normalizeRegulatoryRegion(laboratoryVitals?.regulatoryRegion);
  if (!region || [medicationRegion, clinicalRegion, laboratoryRegion].some(
    savedRegion => savedRegion === false || (savedRegion && savedRegion !== region)
  )) {
    errors.push("Confirm one supported prescribing reference region (India, USA or EU) consistently across the assessment.");
  }

  if (isPlainObject(clinicalInfo) && Object.keys(clinicalInfo).length > 0) {
    const indication = text(clinicalInfo.indication);
    const drug = text(medicationDetails?.noacUnderAssessment);
    const regionalAssessment = Object.hasOwn(REGIONAL_ASSESSMENTS, indication) && REGIONAL_ASSESSMENTS[indication];
    if (region === "India" && !indiaIndicationAllowed(clinicalInfo.indication)) {
      errors.push(INDIA_SCOPE_MESSAGE);
    } else if (!ALLOWED_INDICATIONS.has(indication) && !regionalAssessment?.[region]?.includes(drug)) {
      errors.push("Select a supported clinical indication for the recorded anticoagulant and prescribing region.");
    }
    if (region === "India" && indication === "LVT") {
      errors.push(...lvtDocumentationIssues(clinicalInfo));
      const review = medicationDetails?.doseCandidateReview;
      const transition = medicationDetails?.switchingReview;
      if (review?.candidate != null || review?.dose != null || review?.frequency != null || review?.doseGenerated === true || review?.actionable === true || review?.automatedPrescribing === true || transition?.actionable === true || transition?.automatedPrescribing === true || transition?.assessmentCompleteness === 'COMPLETE_SUBMITTED_PLAN_REVIEW') {
        errors.push("Indian LVT requires specialist review; an automated dose or switching plan cannot be completed.");
      }
    }
    if (!ALLOWED_TREATMENT_STATUSES.has(text(clinicalInfo.treatmentStatus))) {
      errors.push("Record the treatment status in Clinical Information.");
    } else if (isPlainObject(medicationDetails) &&
      (clinicalInfo.treatmentStatus === "Switching anticoagulant") !==
      (medicationDetails.isSwitching === "Yes") &&
      ["Yes", "No"].includes(medicationDetails.isSwitching)) {
      errors.push("Reconcile switching intent between Clinical Information and Medication Details before completing the assessment.");
    }

    // Match the frontend resolveActiveBleeding contract:
    // - a positive answer from either source is known-positive (the clinical
    //   engine must block/refer; completion is not clinical approval);
    // - a negative result is confirmed only when BOTH sources explicitly say No;
    // - partial, missing, or unknown negative input must not become No.
    const clinicalBleeding = text(clinicalInfo.activeMajorBleeding);
    const laboratoryBleeding = text(laboratoryVitals?.activeBleeding);
    const anyPositive = clinicalBleeding === "Yes" || laboratoryBleeding === "Yes";
    const confirmedNegative = clinicalBleeding === "No" && laboratoryBleeding === "No";
    if (!anyPositive && !confirmedNegative) {
      errors.push("Confirm active bleeding status in both Clinical Information and Laboratory & Vitals. Unknown or partial negative information cannot be treated as No.");
    }
  }

  if (isPlainObject(medicationDetails) && Object.keys(medicationDetails).length > 0) {
    if (!ALLOWED_NOACS.has(text(medicationDetails.noacUnderAssessment))) {
      errors.push("Select the NOAC under assessment.");
    }

    const reconciliation = text(medicationDetails.medicationReconciliationStatus).toUpperCase();
    const medications = medicationDetails.medications;
    if (!RECONCILIATION_STATES.has(reconciliation)) {
      errors.push("Medication reconciliation must be COMPLETE or EMPTY_CONFIRMED.");
    } else if (!Array.isArray(medications) || (reconciliation === "EMPTY_CONFIRMED") !== (medications.length === 0)) {
      errors.push("Record the medication list and ensure it agrees with the confirmed reconciliation status.");
    } else if (medications.some(item => !validRecordedMedication(item))) {
      errors.push("Remove invalid entries from the reconciled medication list before completing the assessment.");
    }

    // A name or RxNorm medicine selected in the entry form is not in the
    // reconciled `medications` array until explicitly added. Its DDI has not
    // been screened even when the stored reconciliation status says COMPLETE.
    if (pendingMedicationEntryIssue(medicationDetails.medicationEntry,
        medicationDetails.selectedRxNormId, medicationDetails.selectedDrugDetails)) {
      errors.push('A medication entry is pending and has not been added to the reconciled medicine list. Add or clear the entry and repeat screening.');
    }

    // Avoid completing a record with a previously calculated candidate or DDI
    // screen that applies to a different medication, jurisdiction or diagnosis.
    // A manual-review record with no candidate is still valid documentation;
    // this check does not require the system to prescribe a regimen.
    const doseReview = medicationDetails.doseCandidateReview;
    const savedCandidate = isPlainObject(doseReview) ? doseReview.candidate : null;
    const context = {
      drug: medicationDetails.noacUnderAssessment,
      region,
      indication: clinicalInfo?.indication
    };
    if (region === "India") {
      const productIssue = require("./indiaProductSelection.cjs").indiaProductSelectionIssue(medicationDetails);
      if (productIssue) errors.push(productIssue);
      // Matching input binding is not a clinical signature. Preserve manual-review documentation.
      const expectedProfile = context.drug === "Apixaban" ? "PFIZER_INDIA_PI" : context.drug === "Rivaroxaban" ? "RIVAXA" : null;
      if (isPlainObject(medicationDetails.hybridAdaptiveReview)) {
        const hyb = medicationDetails.hybridAdaptiveReview;
        if (hyb.requiresClinicianApproval !== true || hyb.automatedPrescribing !== false) {
          errors.push("Hybrid clinical engine outputs must preserve clinician approval and non-automated prescribing safeguards.");
        }
      }
      const info = value => typeof value === "string" && ["INFO", "INFORMATIONAL"].includes(value.trim().toUpperCase());
      const ddi = medicationDetails.interactionReview;
      if (doseReview?.reference != null || doseReview?.referenceOnly === true || savedCandidate?.referenceOnly === true) {
        errors.push("Indian hypothetical reference calculations cannot be saved as clinical dose reviews.");
      }
      if (context.drug === 'Apixaban' && Object.hasOwn(clinicalInfo ?? {}, 'majorBleedingLesion') && !['Yes','No','Unknown'].includes(clinicalInfo.majorBleedingLesion)) {
        errors.push('Record a valid major-bleeding lesion finding (Yes, No or Unknown).');
      }
      if (savedCandidate != null) {
        if (context.drug === 'Apixaban' && clinicalInfo?.majorBleedingLesion !== 'No') {
          errors.push('Indian apixaban clinical safety contract requires explicit No for the significant major-bleeding lesion finding. Document manual review without a candidate when positive, unknown or missing.');
        }
        const contract = expectedProfile && medicationDetails.confirmedIndiaProfile === expectedProfile &&
          ["NVAF", "DVT", "PE"].includes(context.indication) &&
          ["DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL", "CANDIDATE_REQUIRES_CLINICIAN_REVIEW"].includes(doseReview.status) &&
          doseReview.ddiScreeningStatus === "COMPLETED" && doseReview.requiresClinicianApproval === true &&
          doseReview.automatedPrescribing === false && doseReview.actionable === false &&
          Array.isArray(doseReview.flags) && doseReview.flags.every(f => info(f?.severity) && (f?.clinicalSeverity == null || info(f.clinicalSeverity))) &&
          savedCandidate.notAnOrder === true && savedCandidate.requiresClinicianApproval === true &&
          [savedCandidate.dose, savedCandidate.frequency].every(v => typeof v === "string" && v.trim()) &&
          clinicalInfo?.activeMajorBleeding === "No" && laboratoryVitals?.activeBleeding === "No" &&
          ddi?.screeningStatus === "COMPLETED" && ddi?.screeningCompleted === true && Array.isArray(ddi.alerts) &&
          ddi.alerts.every(a => info(a?.clinicalSeverity ?? a?.severity) && (a?.severity == null || info(a.severity)));
        if (!contract) errors.push("Indian saved dose candidate fails product evidence or clinical safety contract. Repeat assessment or document manual review without a candidate.");
        if (medicationDetails.isSwitching === "Yes") {
          const transition = medicationDetails.switchingReview;
          // Update 66: the four Indian fondaparinux comparisons deliberately remain partial.
          // A submitted COMPLETE label must not turn them into a persisted numerical candidate.
          if (text(medicationDetails.currentAnticoagulant).toLowerCase() === "fondaparinux" ||
              text(medicationDetails.newAnticoagulant).toLowerCase() === "fondaparinux" ||
              text(transition?.ruleCode).startsWith("IN_FONDA_")) {
            errors.push("Indian fondaparinux transition is a timing comparison only; document manual review without a saved dose candidate.");
          }
          // Normalize the exact UI names as well as short ingredient tokens.
          // A client-supplied COMPLETE marker is not an authorization token.
          const normalizeAgent = value => {
            const agent = text(value).toLowerCase();
            return agent === 'unfractionated heparin (ufh)' ? 'ufh' : agent === 'low-molecular-weight heparin (lmwh)' ? 'lmwh' : agent;
          };
          const sourceDrug = normalizeAgent(medicationDetails.currentAnticoagulant);
          const targetDrug = normalizeAgent(medicationDetails.newAnticoagulant);
          const completeRules = {
            'warfarin:apixaban': 'INDIA_ELIQUIS_VKA_INR_MET',
            'warfarin:rivaroxaban': 'IN_VKA_TO_RIVAXA_VTE_INR_MET',
            'lmwh:apixaban': 'IN_TO_ELIQUIS_LMWH_MET',
            'lmwh:rivaroxaban': 'IN_LMWH_TO_RIVAXA_MET',
            'ufh:rivaroxaban': 'IN_UFH_TO_RIVAXA_MET'
          };
          const expectedRule = completeRules[`${sourceDrug}:${targetDrug}`];
          if (!expectedRule || transition?.ruleCode !== expectedRule || targetDrug !== normalizeAgent(context.drug) ||
              (sourceDrug === 'warfarin' && targetDrug === 'rivaroxaban' && context.indication === 'NVAF') ||
              transition?.followUpChronologyVerified !== true || (sourceDrug === 'warfarin' && transition?.inrChronologyVerified !== true)) {
            errors.push("Indian saved switching candidate does not match a supported complete-review direction, indication, target and chronology. Repeat the assessment or document manual review.");
          }
          if (text(transition?.ruleCode).startsWith("IN_EXPERT_UFH_") || (sourceDrug === "ufh" && targetDrug === "apixaban")) {
            errors.push("Indian expert-guidance IV UFH transition is a partial comparison only; document manual review without a saved dose candidate.");
          }
          const oralGuidanceAgents = ["apixaban", "rivaroxaban", "dabigatran"];
          if (text(transition?.ruleCode).startsWith("IN_EXPERT_ORAL_") || (sourceDrug !== targetDrug && oralGuidanceAgents.includes(sourceDrug) && oralGuidanceAgents.includes(targetDrug))) {
            errors.push("Indian expert-guidance oral transition is a partial comparison only; document manual review without a saved dose candidate.");
          }
          if (text(transition?.ruleCode).startsWith("IN_SUPEXA_") || sourceDrug === "edoxaban" || targetDrug === "edoxaban") {
            errors.push("Indian edoxaban transition remains a partial comparison only; document manual review without a saved dose candidate.");
          }
          if (text(transition?.ruleCode).startsWith("IN_AFOGATRAN_") ||
              (targetDrug === "dabigatran" && ["warfarin", "ufh", "lmwh"].includes(sourceDrug)) ||
              (sourceDrug === "dabigatran" && ["ufh", "lmwh", "warfarin"].includes(targetDrug))) {
            errors.push("Indian AFOGATRAN transition is a partial comparison only; document manual review without a saved dose candidate.");
          }
          if (transition?.status !== "REVIEW_REQUIRED" || transition?.severity !== "REVIEW" ||
              transition?.actionable !== false || transition?.automatedPrescribing !== false ||
              transition?.requiresClinicianApproval !== true || transition?.assessmentCompleteness !== "COMPLETE_SUBMITTED_PLAN_REVIEW") {
            errors.push("Indian saved switching candidate requires a complete clinician-submitted transition review.");
          }
        }
      }
    }
    if (savedCandidate != null && !savedContextAgrees(savedCandidate, context)) {
      errors.push("Saved dose candidate is out of date for the selected NOAC, indication or prescribing region. Repeat the medication assessment.");
    }
    const inputContext = { patient: patientData, clinicalInfo, laboratoryVitals, medicationDetails };
    if (savedCandidate != null && reviewInputBindingIssue(doseReview?.reviewInputBinding, inputContext)) {
      errors.push("Saved dose candidate does not match the current clinical, renal or medication inputs. Repeat the medication assessment.");
    }
    if (medicationDetails.interactionReview != null &&
        !savedContextAgrees(medicationDetails.interactionReview, { ...context, isDDI: true })) {
      errors.push("Saved interaction screening is out of date for the selected NOAC, indication or prescribing region. Repeat interaction screening.");
    }
    if (medicationDetails.interactionReview != null &&
        reviewInputBindingIssue(medicationDetails.interactionReview.reviewInputBinding, inputContext)) {
      errors.push("Saved interaction screening does not match the current clinical, renal or medication inputs. Repeat interaction screening.");
    }

    if (['rivaroxabanReview', 'additionalClinicalRuleReview', 'switchingReview'].some(key => medicationDetails[key] != null)) {
      const auxiliary = medicationDetails.auxiliaryReviewContext;
      if (!savedContextAgrees(auxiliary, context) || reviewInputBindingIssue(auxiliary?.reviewInputBinding, inputContext)) {
        errors.push("Saved drug-specific or switching review is out of date or unbound. Repeat the medication assessment.");
      }
    }

    if (medicationDetails.medicationReviewCompleted !== true) {
      errors.push("Medication review must be completed in the medication workflow.");
    }

    if (medicationDetails.isSwitching === "Yes") {
      const from = text(medicationDetails.currentAnticoagulant);
      const target = text(medicationDetails.newAnticoagulant);
      if (!from || from.toLowerCase() === "none") {
        errors.push("Select the current anticoagulant for a switching assessment.");
      } else if (from.toLowerCase() === target.toLowerCase()) {
        errors.push("The current anticoagulant and switching target must be different.");
      } else if (!text(medicationDetails.currentDose)) {
        errors.push("Record the current anticoagulant dose for a switching assessment.");
      }
      if (!ALLOWED_NOACS.has(target)) {
        errors.push("Select the intended new NOAC for a switching assessment.");
      }
      if (text(medicationDetails.noacUnderAssessment) !== target) {
        errors.push("The NOAC under assessment must match the intended new NOAC.");
      }
      if (!text(medicationDetails.switchReason)) {
        errors.push("Record the reason for switching.");
      }
    } else if (medicationDetails.isSwitching !== "No") {
      errors.push("Confirm whether this is a switching assessment (Yes or No).");
    }
  }

  return { valid: errors.length === 0, errors };
}

module.exports = {
  validateAssessmentForCompletion,
  ALLOWED_INDICATIONS,
  ALLOWED_NOACS
};
