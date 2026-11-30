
const express = require("express");
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// All patient routes require authentication.
router.use(authMiddleware);

// ==========================================
// REGISTER PATIENT
// POST /api/patients
// ==========================================

router.post("/", async (req, res) => {
  const { patientCode, patientData } = req.body || {};

  // Validate patient code
  if (
    typeof patientCode !== "string" ||
    !patientCode.trim() ||
    patientCode.trim().length > 30
  ) {
    return res.status(400).json({
      success: false,
      message: "A valid patient ID is required (maximum 30 characters).",
    });
  }

  // Validate patient data
  if (
    !patientData ||
    typeof patientData !== "object" ||
    Array.isArray(patientData)
  ) {
    return res.status(400).json({
      success: false,
      message: "Valid patient information is required.",
    });
  }

  const professionalId = req.user.id;
  const cleanPatientCode = patientCode.trim();

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Create patient under the logged-in professional
    const patientResult = await client.query(
      `INSERT INTO patients (
        professional_id,
        patient_code
      )
      VALUES ($1, $2)
      RETURNING id, patient_code, created_at`,
      [professionalId, cleanPatientCode]
    );

    const patient = patientResult.rows[0];

    // Create the first draft assessment
    const assessmentResult = await client.query(
      `INSERT INTO assessments (
        patient_id,
        professional_id,
        status,
        current_step,
        patient_data
      )
      VALUES ($1, $2, 'draft', 1, $3::jsonb)
      RETURNING id, status, current_step, created_at`,
      [
        patient.id,
        professionalId,
        JSON.stringify(patientData),
      ]
    );

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      message: "Patient registered successfully.",
      patient: {
        id: patient.id,
        patientCode: patient.patient_code,
        createdAt: patient.created_at,
      },
      assessment: assessmentResult.rows[0],
    });

  } catch (error) {
    await client.query("ROLLBACK");

    console.error("PATIENT REGISTRATION ERROR:", error.message);

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "This patient ID already exists in your patient list.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to register patient. Please try again.",
    });

  } finally {
    client.release();
  }
});


// ==========================================
// UPDATE PATIENT DETAILS IN AN EXISTING DRAFT
// PATCH /api/patients/:patientId/assessment/:assessmentId
// ==========================================

router.patch("/:patientId/assessment/:assessmentId", async (req, res) => {
  const { patientId, assessmentId } = req.params;
  const { patientCode, patientData } = req.body || {};

  if (!/^\d+$/.test(patientId) || !/^\d+$/.test(assessmentId)) {
    return res.status(400).json({ success: false, message: "Invalid patient or assessment ID." });
  }

  if (typeof patientCode !== "string" || !patientCode.trim() || patientCode.trim().length > 30) {
    return res.status(400).json({ success: false, message: "A valid patient ID is required (maximum 30 characters)." });
  }

  if (!patientData || typeof patientData !== "object" || Array.isArray(patientData)) {
    return res.status(400).json({ success: false, message: "Valid patient information is required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Confirm that both records belong to the signed-in professional and that
    // the assessment is still a draft. This prevents cross-account edits and
    // accidental changes to completed assessments.
    const existing = await client.query(
      `SELECT p.id AS patient_id, a.id AS assessment_id, a.status
       FROM patients p
       JOIN assessments a
         ON a.patient_id = p.id
        AND a.professional_id = p.professional_id
       WHERE p.id = $1
         AND a.id = $2
         AND p.professional_id = $3
         AND p.archived_at IS NULL
       FOR UPDATE OF p, a`,
      [patientId, assessmentId, req.user.id]
    );

    if (existing.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false, message: "Patient or assessment not found, or access denied." });
    }

    if (existing.rows[0].status !== "draft") {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, message: "This assessment is already completed. Start a new assessment to record updated clinical information." });
    }

    const updatedPatient = await client.query(
      `UPDATE patients
       SET patient_code = $1, updated_at = NOW()
       WHERE id = $2 AND professional_id = $3
       RETURNING id, patient_code, updated_at`,
      [patientCode.trim(), patientId, req.user.id]
    );

    const updatedAssessment = await client.query(
      `UPDATE assessments
       SET patient_data = COALESCE(patient_data, '{}'::jsonb) || $1::jsonb,
           updated_at = NOW()
       WHERE id = $2 AND patient_id = $3 AND professional_id = $4
       RETURNING id, status, current_step, updated_at`,
      [JSON.stringify(patientData), assessmentId, patientId, req.user.id]
    );

    await client.query("COMMIT");
    return res.status(200).json({
      success: true,
      message: "Existing patient details updated successfully.",
      patient: updatedPatient.rows[0],
      assessment: updatedAssessment.rows[0]
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("UPDATE PATIENT DETAILS ERROR:", error.message);
    if (error.code === "23505") {
      return res.status(409).json({ success: false, message: "This patient ID already belongs to another patient in your list." });
    }
    return res.status(500).json({ success: false, message: "Unable to update patient details. Please try again." });
  } finally {
    client.release();
  }
});


// ==========================================
// GET PATIENT LIST
// GET /api/patients
// ==========================================

router.get("/", async (req, res) => {
  try {
    const professionalId = req.user.id;

    const result = await pool.query(
      `SELECT
        p.id,
        p.patient_code,
        p.created_at,
        p.updated_at,

        COUNT(a.id)::INTEGER AS assessment_count,

        latest.id AS latest_assessment_id,
        latest.status AS latest_assessment_status,
        latest.current_step AS latest_assessment_step,
        latest.updated_at AS latest_assessment_updated_at,
        latest.patient_data

      FROM patients p

      LEFT JOIN assessments a
        ON a.patient_id = p.id
        AND a.professional_id = p.professional_id

      LEFT JOIN LATERAL (
        SELECT
          id,
          status,
          current_step,
          updated_at,
          patient_data
        FROM assessments
        WHERE patient_id = p.id
          AND professional_id = p.professional_id
        ORDER BY updated_at DESC, id DESC
        LIMIT 1
      ) latest ON TRUE

      WHERE p.professional_id = $1
        AND p.archived_at IS NULL

      GROUP BY
        p.id,
        p.patient_code,
        p.created_at,
        p.updated_at,
        latest.id,
        latest.status,
        latest.current_step,
        latest.updated_at,
        latest.patient_data

      ORDER BY p.created_at DESC`,
      [professionalId]
    );


const summaryResult = await pool.query(
  `SELECT
     COUNT(*) FILTER (WHERE status = 'draft')::INTEGER
       AS draft_assessments,
     COUNT(*) FILTER (WHERE status = 'completed')::INTEGER
       AS completed_assessments,
     COUNT(*)::INTEGER AS total_assessments
   FROM assessments
   WHERE professional_id = $1`,
  [professionalId]
);

return res.status(200).json({
  success: true,
  count: result.rows.length,
  patients: result.rows,
  summary: summaryResult.rows[0]
});


  } catch (error) {
    console.error("GET PATIENTS ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve patients.",
    });
  }
});

// ==========================================
// SAVE CLINICAL INFORMATION
// PATCH /api/patients/assessment/:assessmentId
// ==========================================

router.patch("/assessment/:assessmentId", async (req, res) => {
  const { assessmentId } = req.params;
  const { clinicalInfo } = req.body || {};

  if (
    !clinicalInfo ||
    typeof clinicalInfo !== "object" ||
    Array.isArray(clinicalInfo)
  ) {
    return res.status(400).json({
      success: false,
      message: "Valid clinical information is required."
    });
  }

  if (!/^\d+$/.test(assessmentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID."
    });
  }

  try {
    const result = await pool.query(
      `UPDATE assessments
       SET
         patient_data = COALESCE(patient_data, '{}'::jsonb)
           || jsonb_build_object('clinicalInfo', $1::jsonb),
         current_step = 3,
         updated_at = NOW()
       WHERE id = $2
         AND professional_id = $3
       RETURNING id, status, current_step, updated_at`,
      [
        JSON.stringify(clinicalInfo),
        assessmentId,
        req.user.id
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Assessment not found or access denied."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Clinical information saved successfully.",
      assessment: result.rows[0]
    });

  } catch (error) {
    console.error("SAVE CLINICAL INFORMATION ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to save clinical information."
    });
  }
});

// ==========================================
// SAVE LABORATORY AND VITALS
// PATCH /api/patients/assessment/:assessmentId/laboratory
// ==========================================

router.patch("/assessment/:assessmentId/laboratory", async (req, res) => {
  const { assessmentId } = req.params;
  const { laboratoryVitals } = req.body || {};

  if (
    !laboratoryVitals ||
    typeof laboratoryVitals !== "object" ||
    Array.isArray(laboratoryVitals)
  ) {
    return res.status(400).json({
      success: false,
      message: "Valid laboratory and vitals information is required."
    });
  }

  if (!/^\d+$/.test(assessmentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID."
    });
  }

  try {
    const result = await pool.query(
      `UPDATE assessments
       SET
         patient_data = COALESCE(patient_data, '{}'::jsonb)
           || jsonb_build_object('laboratoryVitals', $1::jsonb),
         current_step = 4,
         updated_at = NOW()
       WHERE id = $2
         AND professional_id = $3
       RETURNING id, status, current_step, updated_at`,
      [
        JSON.stringify(laboratoryVitals),
        assessmentId,
        req.user.id
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Assessment not found or access denied."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Laboratory and vitals saved successfully.",
      assessment: result.rows[0]
    });

  } catch (error) {
    console.error("SAVE LABORATORY ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to save laboratory and vitals."
    });
  }
});

// ==========================================
// SAVE MEDICATION DETAILS
// PATCH /api/patients/assessment/:assessmentId/medications
// ==========================================

router.patch("/assessment/:assessmentId/medications", async (req, res) => {
  const { assessmentId } = req.params;
  const { medicationDetails } = req.body || {};

  if (
    !medicationDetails ||
    typeof medicationDetails !== "object" ||
    Array.isArray(medicationDetails)
  ) {
    return res.status(400).json({
      success: false,
      message: "Valid medication information is required."
    });
  }

  if (!/^\d+$/.test(assessmentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID."
    });
  }

  try {
    const result = await pool.query(
      `UPDATE assessments
       SET
         patient_data = COALESCE(patient_data, '{}'::jsonb)
           || jsonb_build_object('medicationDetails', $1::jsonb),
         current_step = 5,
         updated_at = NOW()
       WHERE id = $2
         AND professional_id = $3
       RETURNING id, status, current_step, updated_at`,
      [
        JSON.stringify(medicationDetails),
        assessmentId,
        req.user.id
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Assessment not found or access denied."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Medication details saved successfully.",
      assessment: result.rows[0]
    });

  } catch (error) {
    console.error("SAVE MEDICATION DETAILS ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to save medication details."
    });
  }
});


// ==========================================
// COMPLETE PATIENT ASSESSMENT
// PATCH /api/patients/assessment/:assessmentId/complete
// ==========================================

router.patch("/assessment/:assessmentId/complete", async (req, res) => {
  const { assessmentId } = req.params;

  if (!/^\d+$/.test(assessmentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID."
    });
  }

  try {
    const result = await pool.query(
      `UPDATE assessments
       SET
         status = 'completed',
         current_step = 5,
         updated_at = NOW()
       WHERE id = $1
         AND professional_id = $2
         AND status = 'draft'

         -- Patient details are stored directly in patient_data
         AND jsonb_typeof(patient_data) = 'object'
         AND patient_data <> '{}'::jsonb

         -- All three remaining sections must exist
         AND jsonb_typeof(patient_data->'clinicalInfo') = 'object'
         AND patient_data->'clinicalInfo' <> '{}'::jsonb

         AND jsonb_typeof(patient_data->'laboratoryVitals') = 'object'
         AND patient_data->'laboratoryVitals' <> '{}'::jsonb

         AND jsonb_typeof(patient_data->'medicationDetails') = 'object'
         AND patient_data->'medicationDetails' <> '{}'::jsonb

       RETURNING id, status, current_step, updated_at`,
      [assessmentId, req.user.id]
    );

    if (result.rowCount === 0) {
      return res.status(400).json({
        success: false,
        message: "Assessment cannot be completed. Verify all four sections and ensure the assessment is still a draft."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Assessment completed successfully.",
      assessment: result.rows[0]
    });

  } catch (error) {
    console.error("COMPLETE ASSESSMENT ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to complete the assessment."
    });
  }
});

// ==========================================
// GET INDIVIDUAL PATIENT PROFILE
// GET /api/patients/profile/:patientId
// ==========================================

router.get("/profile/:patientId", async (req, res) => {
  const { patientId } = req.params;

  if (!/^\d+$/.test(patientId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid patient ID."
    });
  }

  try {
    const patientResult = await pool.query(
      `SELECT
         id,
         patient_code,
         created_at,
         updated_at
       FROM patients
       WHERE id = $1
         AND professional_id = $2
         AND archived_at IS NULL`,
      [patientId, req.user.id]
    );

    if (patientResult.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Patient not found or access denied."
      });
    }

    const assessmentResult = await pool.query(
      `SELECT
         id,
         status,
         current_step,
         patient_data,
         created_at,
         updated_at
       FROM assessments
       WHERE patient_id = $1
         AND professional_id = $2
       ORDER BY created_at DESC, id DESC`,
      [patientId, req.user.id]
    );

    return res.status(200).json({
      success: true,
      patient: patientResult.rows[0],
      assessments: assessmentResult.rows
    });

  } catch (error) {
    console.error("GET PATIENT PROFILE ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve patient profile."
    });
  }
});


module.exports = router;
