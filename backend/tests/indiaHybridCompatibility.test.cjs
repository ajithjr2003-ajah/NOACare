const test = require("node:test");
const assert = require("node:assert/strict");
const { validateAssessmentForCompletion } = require("../validation/assessmentCompletion");

function baseValidDraft(extraMedication = {}) {
  return {
    patientId: "P_HYB_01",
    regulatoryRegion: "India",
    age: "70",
    sex: "male",
    height: "170",
    weight: "75",
    creatinine: "1.1",
    clinicalInfo: {
      indication: "NVAF",
      diagnosisDate: "2026-10-01",
      treatmentStatus: "Newly diagnosed",
      currentAnticoagulant: "None",
      activeMajorBleeding: "No",
      majorBleedingLesion: "No",
      mechanicalValve: "No",
      rheumaticMitralStenosis: "No",
      antiphospholipidSyndrome: "No",
      pregnancy: "No"
    },
    laboratoryVitals: {
      serumCreatinine: "1.1",
      serumCreatinineRaw: "1.1",
      serumCreatinineUnit: "mg/dL",
      crcl: 66.28787878787878,
      activeBleeding: "No"
    },
    medicationDetails: {
      noacUnderAssessment: "Apixaban",
      isSwitching: "No",
      medicationReconciliationStatus: "EMPTY_CONFIRMED",
      medicationReviewCompleted: true,
      medications: [],
      apixabanProfile: "PFIZER_INDIA_PI",
      indiaPackMode: "exact",
      confirmedIndiaProfile: "PFIZER_INDIA_PI",
      doseCandidateReview: {
        status: "MANUAL_REVIEW_REQUIRED",
        candidate: null,
        requiresClinicianApproval: true,
        automatedPrescribing: false,
        actionable: false,
        flags: []
      },
      ...extraMedication
    }
  };
}

test("Backend completion validation keeps backward compatibility and enforces hybrid approval safeguards", () => {
  const withoutHybrid = validateAssessmentForCompletion(baseValidDraft());
  assert.equal(withoutHybrid.valid, true, `Unexpected errors: ${JSON.stringify(withoutHybrid.errors)}`);

  const validHybrid = validateAssessmentForCompletion(
    baseValidDraft({
      hybridAdaptiveReview: {
        engineVersion: "1.0.0-india-hybrid",
        requiresClinicianApproval: true,
        automatedPrescribing: false,
        cards: []
      }
    })
  );
  assert.equal(validHybrid.valid, true, `Unexpected errors: ${JSON.stringify(validHybrid.errors)}`);

  const tamperedHybrid = validateAssessmentForCompletion(
    baseValidDraft({
      hybridAdaptiveReview: {
        engineVersion: "1.0.0-india-hybrid",
        requiresClinicianApproval: false,
        automatedPrescribing: true
      }
    })
  );
  assert.equal(tamperedHybrid.valid, false);
  assert.ok(tamperedHybrid.errors.some((e) => e.includes("clinician approval and non-automated prescribing")));
});
