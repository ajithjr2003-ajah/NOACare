const { appendEvent, loadConfiguredAuthorizationKey, summarizeAuthorization, verifyHistory } = require("../security/clinicalAuthorization");
const { logSafeError } = require("../security/safeLogger");

const express = require("express");
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const { createCookieCsrfProtection } = require("../security/csrfProtection");
const { validateAssessmentForCompletion } = require("../validation/assessmentCompletion");
const { currentIndiaReviewIssues } = require("../validation/indiaCurrentReview104.cjs");
const { validateIndiaCandidateRecomputation } = require("../validation/indiaCandidateRecompute.cjs");
const { validateIndiaHybridPayload } = require("../validation/indiaHybridServerVerifier.cjs");
const { signAssessmentSnapshot, signCorrectionSnapshot } = require("../security/assessmentSnapshot");
const { indiaIndicationAllowed, INDIA_SCOPE_MESSAGE, draftScopeAllowed, stepScopeSql, historicalIndiaApprovalAllowed, resolveDraftRegion, indiaRegionBoundaryAllowed, sectionRegionAgrees, INDIA_REGION_MESSAGE } = require("../validation/indiaScope.cjs");
const { indiaOnly, deploymentRegionAllowed, deploymentStoredSql, DEPLOYMENT_SCOPE_MESSAGE } = require("../validation/deploymentScope.cjs");
const { normalizeRegulatoryRegion } = require("../validation/regulatoryRegion");
const { validateAndNormalizeClinicalInputs } = require("../validation/universalClinicalUnits.cjs");

function normalizeSubmittedPatientUnits(patientData = {}) {
  const check = validateAndNormalizeClinicalInputs({ patient: patientData });
  if (!check.valid) return { ok: false, errors: check.errors, data: null };
  const next = { ...patientData };
  if (check.weightResult?.ok) {
    next.weight = String(check.weightResult.valueKg);
    next.weightUnit = check.weightResult.canonicalUnit;
  }
  if (check.heightResult?.ok) {
    next.height = String(check.heightResult.valueCm);
    next.heightUnit = check.heightResult.canonicalUnit;
  }
  if (check.patientCreatinineResult?.ok) {
    next.creatinine = check.patientCreatinineResult.valueText;
    next.creatinineUnit = check.patientCreatinineResult.canonicalUnit;
  }
  return { ok: true, errors: [], data: next };
}

function normalizeSubmittedLabUnits(laboratoryVitals = {}) {
  const check = validateAndNormalizeClinicalInputs({ laboratoryVitals });
  if (!check.valid) return { ok: false, errors: check.errors, data: null };
  const next = { ...laboratoryVitals };
  if (check.labCreatinineResult?.ok) {
    next.serumCreatinine = check.labCreatinineResult.valueText;
    next.serumCreatinineUnit = check.labCreatinineResult.canonicalUnit;
  }
  return { ok: true, errors: [], data: next };
}

const { isPostgresIdentity, isWritableAssessmentVersion } = require("../validation/postgresIdentifiers");

const router = express.Router();
const { createPatientApiLimiter } = require("../security/patientApiLimiter");

// Authentication must run before account-based rate limiting.
router.use(authMiddleware);
router.use(createCookieCsrfProtection());
router.use(createPatientApiLimiter());

// Stateless synthetic verification only. No assessment or database writes.
router.post("/synthetic-india89", async (req,res)=>{
  res.set("Cache-Control","no-store");
  try {
    const verified=await require("../validation/india89.cjs").verifySynthetic89(req.body);
    return res.status(verified?200:422).json({verified,actionable:false});
  } catch { return res.status(422).json({verified:false,actionable:false}); }
});

// The U96 comparisons use the same authentication, CSRF and rate-limit middleware.
router.post("/synthetic-india96", async (req,res)=>{
  res.set("Cache-Control","no-store");
  try {
    const verified=await require("../validation/indiaSubmittedFields97.cjs").verifySynthetic96(req.body);
    return res.status(verified?200:422).json({verified,actionable:false});
  } catch { return res.status(422).json({verified:false,actionable:false}); }
});

// Never return an unclean transaction connection to the pool.
async function rollbackOrDiscard(client) {
  if (!client) return null;
  try {
    await client.query("ROLLBACK");
    return null;
  } catch (error) {
    logSafeError("PATIENT TRANSACTION ROLLBACK ERROR:", error);
    return error;
  }
}

// ==========================================
// REGISTER PATIENT
// POST /api/patients
// ==========================================

router.post("/", async (req, res) => {
  const { patientCode, patientData, regulatoryRegion, expectedVersion } = req.body || {};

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

  const normalizedRegion = normalizeRegulatoryRegion(regulatoryRegion);
  if (normalizedRegion === false) {
    return res.status(400).json({
      success: false,
      message: "Prescribing reference region must be India, USA or EU."
    });
  }

  const professionalId = req.user.id;
  const cleanPatientCode = patientCode.trim();
  const resolvedRegion = resolveDraftRegion(regulatoryRegion, patientData);
  if (!resolvedRegion.valid) {
    return res.status(400).json({ success: false, code: "REGULATORY_REGION_CONFLICT", message: INDIA_REGION_MESSAGE });
  }
  if (!deploymentRegionAllowed(resolvedRegion.region)) {
    return res.status(400).json({ success: false, code: "DEPLOYMENT_REGION_SCOPE", message: DEPLOYMENT_SCOPE_MESSAGE });
  }
  const rawPatientDataWithRegion = resolvedRegion.data;
  delete rawPatientDataWithRegion._workspaceDraft;
  if (resolvedRegion.region === "India") delete rawPatientDataWithRegion.indiaRiskSnapshot;
  const patientUnitNormalization = normalizeSubmittedPatientUnits(rawPatientDataWithRegion);
  if (!patientUnitNormalization.ok) {
    return res.status(400).json({
      success: false,
      code: "INVALID_CLINICAL_UNITS",
      message: patientUnitNormalization.errors[0] || "Invalid patient measurement or unsupported unit.",
    });
  }
  const patientDataWithRegion = patientUnitNormalization.data;
  if (!draftScopeAllowed(patientDataWithRegion)) {
    return res.status(400).json({ success: false, code: "INDIA_INDICATION_SCOPE", message: INDIA_SCOPE_MESSAGE });
  }

  let client;
  let releaseError;

  try {
    client = await pool.connect();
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
      RETURNING id, patient_id, status, current_step, version, patient_data, created_at, updated_at`,
      [
        patient.id,
        professionalId,
        JSON.stringify(patientDataWithRegion),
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
    releaseError = await rollbackOrDiscard(client);

    logSafeError("PATIENT REGISTRATION ERROR:", error);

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
    client?.release(releaseError);
  }
});


// ==========================================
// UPDATE PATIENT DETAILS IN AN EXISTING DRAFT
// PATCH /api/patients/:patientId/assessment/:assessmentId
// ==========================================

router.patch("/:patientId/assessment/:assessmentId", async (req, res) => {
  const { patientId, assessmentId } = req.params;
  const { patientCode, patientData, regulatoryRegion, expectedVersion } = req.body || {};

  if (!isPostgresIdentity(patientId) || !isPostgresIdentity(assessmentId)) {
    return res.status(400).json({ success: false, message: "Invalid patient or assessment ID." });
  }

  if (!isWritableAssessmentVersion(expectedVersion)) {
    return res.status(400).json({
      success: false,
      code: "ASSESSMENT_VERSION_REQUIRED",
      message: "A valid assessment version is required. Reload the draft before saving."
    });
  }

  if (typeof patientCode !== "string" || !patientCode.trim() || patientCode.trim().length > 30) {
    return res.status(400).json({ success: false, message: "A valid patient ID is required (maximum 30 characters)." });
  }

  if (!patientData || typeof patientData !== "object" || Array.isArray(patientData)) {
    return res.status(400).json({ success: false, message: "Valid patient information is required." });
  }

  const normalizedRegion = normalizeRegulatoryRegion(regulatoryRegion);
  if (normalizedRegion === false) {
    return res.status(400).json({
      success: false,
      message: "Prescribing reference region must be India, USA or EU."
    });
  }

  const resolvedRegion = resolveDraftRegion(regulatoryRegion, patientData);
  if (!resolvedRegion.valid) {
    return res.status(400).json({ success: false, code: "REGULATORY_REGION_CONFLICT", message: INDIA_REGION_MESSAGE });
  }
  if (!deploymentRegionAllowed(resolvedRegion.region)) {
    return res.status(400).json({ success: false, code: "DEPLOYMENT_REGION_SCOPE", message: DEPLOYMENT_SCOPE_MESSAGE });
  }
  const rawPatientDataWithRegion = resolvedRegion.data;
  delete rawPatientDataWithRegion._workspaceDraft;
  if (resolvedRegion.region === "India") delete rawPatientDataWithRegion.indiaRiskSnapshot;
  const patientUnitNormalization = normalizeSubmittedPatientUnits(rawPatientDataWithRegion);
  if (!patientUnitNormalization.ok) {
    return res.status(400).json({
      success: false,
      code: "INVALID_CLINICAL_UNITS",
      message: patientUnitNormalization.errors[0] || "Invalid patient measurement or unsupported unit.",
    });
  }
  const patientDataWithRegion = patientUnitNormalization.data;
  if (!draftScopeAllowed(patientDataWithRegion)) {
    return res.status(400).json({ success: false, code: "INDIA_INDICATION_SCOPE", message: INDIA_SCOPE_MESSAGE });
  }

  let client;
  let releaseError;
  try {
    client = await pool.connect();
    await client.query("BEGIN");

    // Confirm that both records belong to the signed-in professional and that
    // the assessment is still a draft. This prevents cross-account edits and
    // accidental changes to completed assessments.
    const existing = await client.query(
      `SELECT p.id AS patient_id, a.id AS assessment_id, a.status, a.version, a.patient_data->'laboratoryVitals' AS prior_lab, a.patient_data->>'regulatoryRegion' AS prior_region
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

    if (Number(existing.rows[0].version) !== expectedVersion) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        code: "ASSESSMENT_VERSION_CONFLICT",
        message: "This draft was changed in another session. Reload the draft and review the latest saved information before continuing."
      });
    }

    if (existing.rows[0].status !== "draft") {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, message: "This assessment is already completed. Start a new assessment to record updated clinical information." });
    }

    if (!deploymentRegionAllowed(existing.rows[0].prior_region)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, code: "DEPLOYMENT_REGION_SCOPE", message: DEPLOYMENT_SCOPE_MESSAGE });
    }
    if (!indiaRegionBoundaryAllowed(existing.rows[0].prior_region, resolvedRegion.region)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, code: "REGULATORY_REGION_CONFLICT", message: INDIA_REGION_MESSAGE });
    }

    const updatedPatient = await client.query(
      `UPDATE patients
       SET patient_code = $1, updated_at = NOW()
       WHERE id = $2 AND professional_id = $3
       RETURNING id, patient_code, updated_at`,
      [patientCode.trim(), patientId, req.user.id]
    );

    // Keep other laboratory entries. Never carry a prior calculated clearance or
    // specialist confirmation through a demographic edit, even on draft reload.
    const priorLab = existing.rows[0].prior_lab;
    if (priorLab && typeof priorLab === "object" && !Array.isArray(priorLab)) {
      const refreshed = {
        ...priorLab,
        serumCreatinine: patientDataWithRegion.creatinine ?? "",
        serumCreatinineRaw: patientDataWithRegion.creatinineRaw ?? patientDataWithRegion.creatinine ?? "",
        serumCreatinineUnit: patientDataWithRegion.creatinineUnit ?? "mg/dL",
        renalSpecialistReviewStatus: "NOT_DOCUMENTED"
      };
      for (const field of ["creatinine", "crcl", "crclCalculation", "cockcroftGaultCrCl", "interpretation"]) {
        delete refreshed[field];
      }
      patientDataWithRegion.laboratoryVitals = refreshed;
    }
    const updatedAssessment = await client.query(
      `UPDATE assessments
       SET patient_data = (COALESCE(patient_data, '{}'::jsonb) - '_workspaceDraft') || $1::jsonb
             || CASE WHEN ((COALESCE(patient_data, '{}'::jsonb) -> 'hybridModeLock') = 'true'::jsonb
                           OR (COALESCE(patient_data, '{}'::jsonb) -> 'medicationDetails' ? 'hybridAdaptiveReview'))
                     THEN jsonb_build_object('hybridAdaptiveReviewStale', true)
                     ELSE '{}'::jsonb END,
           current_step = 2,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $2 AND patient_id = $3 AND professional_id = $4
         AND status = 'draft' AND version = $5
         AND (NOT (patient_data ? '_workspaceDraft') OR patient_data->'_workspaceDraft'->>'step' = '1')
         ${stepScopeSql.demographic}
         ${deploymentStoredSql}
       RETURNING id, status, current_step, version, updated_at`,
      [JSON.stringify(patientDataWithRegion), assessmentId, patientId, req.user.id, expectedVersion]
    );

    if (updatedPatient.rowCount !== 1 || updatedAssessment.rowCount !== 1) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        code: "ASSESSMENT_VERSION_CONFLICT",
        message: "The draft was not updated. Reload the patient and assessment before trying again."
      });
    }

    await client.query("COMMIT");
    return res.status(200).json({
      success: true,
      message: "Existing patient details updated successfully.",
      patient: updatedPatient.rows[0],
      assessment: updatedAssessment.rows[0]
    });
  } catch (error) {
    releaseError = await rollbackOrDiscard(client);
    logSafeError("UPDATE PATIENT DETAILS ERROR:", error);
    if (error.code === "23505") {
      return res.status(409).json({ success: false, message: "This patient ID already belongs to another patient in your list." });
    }
    return res.status(500).json({ success: false, message: "Unable to update patient details. Please try again." });
  } finally {
    client?.release(releaseError);
  }
});



// ==========================================
// CREATE A NEW ASSESSMENT FOR AN EXISTING PATIENT
// POST /api/patients/:patientId/assessments
// Keeps every prior completed assessment unchanged.
// ==========================================
router.post("/:patientId/assessments", async (req, res) => {
  const { patientId } = req.params;

  if (!isPostgresIdentity(patientId)) {
    return res.status(400).json({ success: false, message: "Invalid patient ID." });
  }

  let client;
  let releaseError;
  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const patientResult = await client.query(
      `SELECT id, patient_code
       FROM patients
       WHERE id = $1
         AND professional_id = $2
         AND archived_at IS NULL
       FOR UPDATE`,
      [patientId, req.user.id]
    );

    if (patientResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false, message: "Patient not found or access denied." });
    }

    const existingDraft = await client.query(
      `SELECT id, current_step, version
       FROM assessments
       WHERE patient_id = $1
         AND professional_id = $2
         AND status = 'draft'
       ORDER BY updated_at DESC, id DESC
       LIMIT 1`,
      [patientId, req.user.id]
    );

    if (existingDraft.rowCount > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        message: "This patient already has an unfinished assessment. Resume the existing draft first.",
        assessment: existingDraft.rows[0]
      });
    }

    const latestAssessment = await client.query(
      `SELECT patient_data
       FROM assessments
       WHERE patient_id = $1 AND professional_id = $2
       ORDER BY updated_at DESC, id DESC
       LIMIT 1`,
      [patientId, req.user.id]
    );

    const previousPatientData = latestAssessment.rows[0]?.patient_data || {};

    // Do not carry forward potentially stale age, weight, renal/liver results,
    // diagnoses, bleeding answers, medication lists, interaction reviews or
    // switching plans into a new assessment. Retain only the patient code so
    // the clinician can identify the existing record and re-enter current data.
    const initialPatientData = {
      patientId: String(patientResult.rows[0]?.patient_code || previousPatientData.patientId || "").trim()
    };

    if (indiaOnly) initialPatientData.regulatoryRegion = "India";

    const created = await client.query(
      `INSERT INTO assessments
         (patient_id, professional_id, status, current_step, patient_data)
       VALUES ($1, $2, 'draft', 1, $3::jsonb)
       RETURNING id, patient_id, status, current_step, version, patient_data, created_at, updated_at`,
      [patientId, req.user.id, JSON.stringify(initialPatientData)]
    );

    await client.query("COMMIT");
    return res.status(201).json({
      success: true,
      message: "New assessment draft created for the existing patient.",
      patient: patientResult.rows[0],
      assessment: created.rows[0]
    });
  } catch (error) {
    releaseError = await rollbackOrDiscard(client);
    logSafeError("CREATE NEW PATIENT ASSESSMENT ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to create a new assessment." });
  } finally {
    client?.release(releaseError);
  }
});


// ==========================================
// RECORD A CORRECTION / AMENDMENT
// POST /api/patients/:patientId/corrections
// Corrections are stored separately; source assessments are never overwritten.
// ==========================================

// ==========================================
// RECORD A CORRECTION / AMENDMENT
// POST /api/patients/:patientId/corrections
// Atomic ownership validation and insertion.
// Original assessments are never overwritten.
// ==========================================

router.post("/:patientId/corrections", async (req, res) => {
  const { patientId } = req.params;
  const { sourceAssessmentId, expectedSourceVersion, reason, details } = req.body || {};

  // Validate IDs
  if (
    !isPostgresIdentity(patientId) ||
    !isPostgresIdentity(sourceAssessmentId)
  ) {
    return res.status(400).json({
      success: false,
      message: "Valid patient and source assessment IDs are required."
    });
  }

  if (expectedSourceVersion !== undefined &&
      (!Number.isInteger(expectedSourceVersion) || expectedSourceVersion < 1 || expectedSourceVersion > 2147483647)) {
    return res.status(400).json({ success: false, message: "A valid source assessment version is required." });
  }

  // Validate correction reason
  if (
    typeof reason !== "string" ||
    !reason.trim() ||
    reason.trim().length > 500
  ) {
    return res.status(400).json({
      success: false,
      message: "Enter a correction reason (maximum 500 characters)."
    });
  }

  // Validate correction details
  if (
    typeof details !== "string" ||
    !details.trim() ||
    details.trim().length > 5000
  ) {
    return res.status(400).json({
      success: false,
      message: "Enter the correction details (maximum 5,000 characters)."
    });
  }

  try {
    // Atomic authorization + amendment insertion.
    // No row is inserted unless all ownership and status
    // conditions are satisfied in this SQL statement.

    const result = await pool.query(
      `WITH eligible AS MATERIALIZED (
         SELECT p.id AS patient_id, a.id AS source_assessment_id, p.professional_id, a.version
         FROM patients p
         JOIN assessments a ON a.patient_id = p.id AND a.professional_id = p.professional_id
         JOIN healthcare_professionals h ON h.id = p.professional_id
         WHERE p.id = $1 AND a.id = $2 AND p.professional_id = $5
           AND a.status = 'completed' AND p.archived_at IS NULL
           AND h.account_status = 'active' AND h.token_version = $6
         FOR SHARE OF p, a, h
       ), recorded AS (
         INSERT INTO assessment_amendments (patient_id, source_assessment_id, professional_id, reason, correction_data)
         SELECT patient_id, source_assessment_id, professional_id, $3, $4::jsonb
         FROM eligible
         WHERE $7::int IS NULL OR version = $7
         RETURNING id, patient_id, source_assessment_id, reason, correction_data, created_at
       )
       SELECT recorded.*, eligible.version AS source_assessment_version
       FROM eligible LEFT JOIN recorded ON true`,
      [
        patientId,
        sourceAssessmentId,
        reason.trim(),
        JSON.stringify({ details: details.trim() }),
        req.user.id,
        req.user.tokenVersion,
        expectedSourceVersion ?? null
      ]
    );

    // No eligible patient/assessment combination was found.
    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Patient or source assessment not found, or access denied."
      });
    }

    if (!result.rows[0].id) {
      return res.status(409).json({
        success: false,
        code: "CORRECTION_SOURCE_VERSION_CONFLICT",
        message: "The source assessment version changed. Refresh and review before recording the correction."
      });
    }

    return res.status(201).json({
      success: true,
      message: "Correction recorded separately. The original assessment was not changed.",
      correction: result.rows[0]
    });

  } catch (error) {
    logSafeError("RECORD PATIENT CORRECTION ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to record the correction."
    });
  }
});


// ==========================================
// GET ONE ASSESSMENT DRAFT (OWNERSHIP-VERIFIED)
// GET /api/patients/assessment/:assessmentId
// Used to validate browser draft metadata before restoring it.
// ==========================================
router.get("/assessment/:assessmentId", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { assessmentId } = req.params;
  if (!isPostgresIdentity(assessmentId)) {
    return res.status(400).json({ success: false, message: "Invalid assessment ID." });
  }

  try {
    const result = await pool.query(
      `SELECT a.id, a.patient_id, a.professional_id, a.status, a.current_step, a.version, a.patient_data, a.updated_at, a.completed_at
       FROM assessments a
       JOIN patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
       WHERE a.id = $1 AND a.professional_id = $2 AND p.archived_at IS NULL
         AND EXISTS (SELECT 1 FROM public.healthcare_professionals h WHERE h.id = a.professional_id
           AND h.account_status = 'active' AND h.token_version = $3)`,
      [assessmentId, req.user.id, req.user.tokenVersion]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Assessment not found or access denied." });
    }

    return res.status(200).json({ success: true, assessment: result.rows[0] });
  } catch (error) {
    logSafeError("GET ASSESSMENT DRAFT ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to retrieve assessment draft." });
  }
});


// ==========================================
// GET PATIENT LIST
// GET /api/patients
// ==========================================

// Report index contains metadata only. Clinical records are fetched individually.
router.get("/reports", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const result = await pool.query(
      `SELECT a.id, a.patient_id, p.patient_code, a.status, a.version,
              a.current_step, a.created_at, a.updated_at, a.completed_at,
              CASE WHEN a.patient_data->'medicationDetails'->>'noacUnderAssessment' IN
                ('Apixaban','Rivaroxaban','Dabigatran','Edoxaban')
                THEN a.patient_data->'medicationDetails'->>'noacUnderAssessment' END AS drug,
              CASE WHEN a.patient_data->'clinicalInfo'->>'indication' IN
                ('NVAF','DVT','PE','LVT','VTE','ORTHO_VTEP','CAD','PAD','ACS','ACUTELY_ILL_VTE_PROPHYLAXIS')
                THEN a.patient_data->'clinicalInfo'->>'indication' END AS indication
       FROM assessments a JOIN patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
       WHERE a.professional_id = $1 AND p.archived_at IS NULL
         AND a.status IN ('draft','completed')
         AND EXISTS (SELECT 1 FROM public.healthcare_professionals h
           WHERE h.id = a.professional_id AND h.account_status = 'active' AND h.token_version = $2)
       ORDER BY a.updated_at DESC NULLS LAST, a.id DESC`,
      [req.user.id, req.user.tokenVersion]
    );
    return res.json({ success: true, assessments: result.rows });
  } catch (error) {
    logSafeError("REPORT INDEX ERROR:", error);
    return res.status(500).json({ success: false, message: "Reports unavailable. Try refreshing." });
  }
});

router.get("/analytics", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const days = Number(req.query.days ?? 90);
  if (![30, 90, 365].includes(days)) return res.status(400).json({ success: false, message: "Invalid reporting period." });
  try {
    const result = await pool.query(
      `WITH records AS (
        SELECT a.status, a.created_at,
          CASE WHEN lower(a.patient_data->'medicationDetails'->>'noacUnderAssessment') IN ('apixaban','rivaroxaban','dabigatran','edoxaban')
               THEN initcap(a.patient_data->'medicationDetails'->>'noacUnderAssessment') ELSE 'Other / unrecorded' END AS drug,
          CASE WHEN upper(a.patient_data->'clinicalInfo'->>'indication') IN ('NVAF','DVT','PE','EXTENDED_VTE','VTE')
               THEN upper(a.patient_data->'clinicalInfo'->>'indication') ELSE 'Other / unrecorded' END AS indication,
          CASE WHEN jsonb_typeof(a.patient_data->'medicationDetails'->'interactionReview'->'alerts') = 'array'
               THEN jsonb_array_length(a.patient_data->'medicationDetails'->'interactionReview'->'alerts') ELSE NULL END AS alerts
        FROM assessments a JOIN patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
        WHERE a.professional_id = $1 AND p.archived_at IS NULL
          AND a.status IN ('draft', 'completed')
          AND a.created_at >= NOW() - ($2::int * INTERVAL '1 day')
          AND EXISTS (SELECT 1 FROM public.healthcare_professionals h WHERE h.id = a.professional_id
            AND h.account_status = 'active' AND h.token_version = $3)
      )
      SELECT 'status' AS group_name, status::text AS label, count(*)::int AS count FROM records GROUP BY status
      UNION ALL SELECT 'drug', drug, count(*)::int FROM records GROUP BY drug
      UNION ALL SELECT 'indication', indication, count(*)::int FROM records GROUP BY indication
      UNION ALL SELECT 'month', to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM'), count(*)::int FROM records GROUP BY 2
      UNION ALL SELECT 'alerts', 'With recorded interaction alerts', count(*)::int FROM records WHERE alerts > 0
      UNION ALL SELECT 'alerts', 'No alerts recorded in array', count(*)::int FROM records WHERE alerts = 0
      UNION ALL SELECT 'alerts', 'Alert data unavailable', count(*)::int FROM records WHERE alerts IS NULL
      ORDER BY group_name, label`,
      [req.user.id, days, req.user.tokenVersion]
    );
    return res.json({ success: true, days, rows: result.rows });
  } catch (error) {
    logSafeError("ASSESSMENT ANALYTICS ERROR:", error);
    return res.status(500).json({ success: false, message: "Assessment analytics are unavailable. Try again." });
  }
});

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
        COUNT(a.id) FILTER (WHERE a.status = 'draft')::INTEGER AS draft_assessment_count,
        COUNT(a.id) FILTER (WHERE a.status = 'completed')::INTEGER AS completed_assessment_count,

        latest.id AS latest_assessment_id,
        latest.status AS latest_assessment_status,
        latest.current_step AS latest_assessment_step,
        latest.version AS latest_assessment_version,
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
          version,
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
        latest.version,
        latest.updated_at,
        latest.patient_data

      ORDER BY p.created_at DESC, p.id DESC`,
      [professionalId]
    );

    // Derive the dashboard summary from the same active, owner-scoped rows.
    const summary = { draft_assessments: 0, completed_assessments: 0, total_assessments: 0 };
    const patients = result.rows.map(({ draft_assessment_count, completed_assessment_count, ...patient }) => {
      summary.draft_assessments += draft_assessment_count;
      summary.completed_assessments += completed_assessment_count;
      summary.total_assessments += patient.assessment_count;
      return patient;
    });
    return res.status(200).json({ success: true, count: patients.length, patients, summary });

  } catch (error) {
    logSafeError("GET PATIENTS ERROR:", error);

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

// Unvalidated editing buffer. It is deliberately separate from committed clinical
// fields, does not advance current_step and shares the assessment CAS version.
router.patch("/assessment/:assessmentId/autosave", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { assessmentId } = req.params;
  const { expectedVersion, step, regulatoryRegion, section } = req.body || {};
  if (!isPostgresIdentity(assessmentId) || !isWritableAssessmentVersion(expectedVersion) ||
      !Number.isInteger(step) || step < 1 || step > 4 ||
      !["India", "USA", "EU"].includes(regulatoryRegion) || !deploymentRegionAllowed(regulatoryRegion) ||
      (section !== null && (!section || typeof section !== "object" || Array.isArray(section))) ||
      Buffer.byteLength(JSON.stringify(section ?? null)) > 750000) {
    return res.status(400).json({ success: false, message: "Invalid draft editing buffer." });
  }
  try {
    // Null explicitly discards an editing buffer. A normal autosave may only
    // replace a buffer for its own step. No data is promoted to clinical fields.
    const result = await pool.query(
      `UPDATE assessments
       SET patient_data = CASE WHEN $1::jsonb IS NULL THEN patient_data - '_workspaceDraft'
                  ELSE jsonb_set(patient_data, '{_workspaceDraft}', $1::jsonb, true) END,
           version = version + 1, updated_at = NOW()
       WHERE id = $2 AND professional_id = $3 AND status = 'draft' AND version = $4
         AND (current_step >= $5::integer OR (current_step = 1 AND $5::integer = 2))
         AND patient_data->>'regulatoryRegion' = $6
         AND (NOT (patient_data ? '_workspaceDraft') OR patient_data->'_workspaceDraft'->>'step' = $5::integer::text)
         AND EXISTS (SELECT 1 FROM patients p WHERE p.id = assessments.patient_id
           AND p.professional_id = assessments.professional_id AND p.archived_at IS NULL)
         AND EXISTS (SELECT 1 FROM public.healthcare_professionals h WHERE h.id = assessments.professional_id
           AND h.account_status = 'active' AND h.token_version = $7)
       RETURNING id, version, current_step, status, updated_at`,
      [section === null ? null : JSON.stringify({ step, section, regulatoryRegion }),
        assessmentId, req.user.id, expectedVersion, step, regulatoryRegion, req.user.tokenVersion]
    );
    if (!result.rowCount) return res.status(409).json({ success: false, code: "ASSESSMENT_VERSION_CONFLICT",
      message: "Draft changed, is unavailable, or has a different region. Reload the server draft before editing." });
    return res.json({ success: true, assessment: result.rows[0] });
  } catch (error) {
    logSafeError("ASSESSMENT AUTOSAVE ERROR:", error);
    return res.status(500).json({ success: false, message: "Draft could not be saved. Keep this page open and retry." });
  }
});

router.patch("/assessment/:assessmentId", async (req, res) => {
  const { assessmentId } = req.params;
  const { clinicalInfo, regulatoryRegion, expectedVersion } = req.body || {};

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

  if (!isWritableAssessmentVersion(expectedVersion)) {
    return res.status(400).json({
      success: false,
      code: "ASSESSMENT_VERSION_REQUIRED",
      message: "A valid assessment version is required. Reload the draft before saving."
    });
  }

  const normalizedRegion = normalizeRegulatoryRegion(regulatoryRegion);
  if (normalizedRegion === false) {
    return res.status(400).json({ success: false, message: "Prescribing reference region must be India, USA or EU." });
  }

  if (!deploymentRegionAllowed(normalizedRegion)) {
    return res.status(400).json({ success: false, code: "DEPLOYMENT_REGION_SCOPE", message: DEPLOYMENT_SCOPE_MESSAGE });
  }
  if (!sectionRegionAgrees(clinicalInfo, normalizedRegion)) {
    return res.status(400).json({ success: false, code: "REGULATORY_REGION_CONFLICT", message: INDIA_REGION_MESSAGE });
  }

  if (!isPostgresIdentity(assessmentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID."
    });
  }

  if (normalizedRegion === "India" && !indiaIndicationAllowed(clinicalInfo.indication)) {
    return res.status(400).json({ success: false, code: "INDIA_INDICATION_SCOPE", message: INDIA_SCOPE_MESSAGE });
  }

  try {
    const result = await pool.query(
      `UPDATE assessments
       SET
         patient_data = (COALESCE(patient_data, '{}'::jsonb) - '_workspaceDraft')
           || jsonb_build_object('clinicalInfo', $1::jsonb)
           || CASE WHEN $2::text IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('regulatoryRegion', $2::text) END
           || CASE WHEN ((COALESCE(patient_data, '{}'::jsonb) -> 'hybridModeLock') = 'true'::jsonb
                         OR (COALESCE(patient_data, '{}'::jsonb) -> 'medicationDetails' ? 'hybridAdaptiveReview'))
                   THEN jsonb_build_object('hybridAdaptiveReviewStale', true)
                   ELSE '{}'::jsonb END,
         current_step = 3,
         version = version + 1,
         updated_at = NOW()
       WHERE id = $3
         AND professional_id = $4
         AND status = 'draft'
         AND version = $5
         AND (NOT (patient_data ? '_workspaceDraft') OR patient_data->'_workspaceDraft'->>'step' = '2')
         ${stepScopeSql.clinical}
         ${deploymentStoredSql}
         AND EXISTS (
           SELECT 1 FROM patients p
           WHERE p.id = assessments.patient_id
             AND p.professional_id = assessments.professional_id
             AND p.archived_at IS NULL
         )
       RETURNING id, status, current_step, version, updated_at`,
      [
        JSON.stringify(clinicalInfo),
        normalizedRegion,
        assessmentId,
        req.user.id,
        expectedVersion
      ]
    );

    if (result.rowCount === 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot save clinical information. The draft may have changed in another session, may already be completed, or may not belong to your account. Reload the draft and review before trying again."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Clinical information saved successfully.",
      assessment: result.rows[0]
    });

  } catch (error) {
    logSafeError("SAVE CLINICAL INFORMATION ERROR:", error);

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
  const { laboratoryVitals, regulatoryRegion, expectedVersion } = req.body || {};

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

  if (!isWritableAssessmentVersion(expectedVersion)) {
    return res.status(400).json({
      success: false,
      code: "ASSESSMENT_VERSION_REQUIRED",
      message: "A valid assessment version is required. Reload the draft before saving."
    });
  }

  const normalizedRegion = normalizeRegulatoryRegion(regulatoryRegion);
  if (normalizedRegion === false) {
    return res.status(400).json({ success: false, message: "Prescribing reference region must be India, USA or EU." });
  }

  if (!deploymentRegionAllowed(normalizedRegion)) {
    return res.status(400).json({ success: false, code: "DEPLOYMENT_REGION_SCOPE", message: DEPLOYMENT_SCOPE_MESSAGE });
  }
  if (!sectionRegionAgrees(laboratoryVitals, normalizedRegion)) {
    return res.status(400).json({ success: false, code: "REGULATORY_REGION_CONFLICT", message: INDIA_REGION_MESSAGE });
  }
  const labUnitNormalization = normalizeSubmittedLabUnits(laboratoryVitals);
  if (!labUnitNormalization.ok) {
    return res.status(400).json({
      success: false,
      code: "INVALID_CLINICAL_UNITS",
      message: labUnitNormalization.errors[0] || "Invalid laboratory serum creatinine measurement or unsupported unit.",
    });
  }
  const normalizedLabVitals = labUnitNormalization.data;

  if (!isPostgresIdentity(assessmentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID."
    });
  }

  try {
    const result = await pool.query(
      `UPDATE assessments
       SET
         patient_data = (COALESCE(patient_data, '{}'::jsonb) - '_workspaceDraft')
           || jsonb_build_object('laboratoryVitals', $1::jsonb)
           || CASE WHEN $2::text IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('regulatoryRegion', $2::text) END
           || CASE WHEN ((COALESCE(patient_data, '{}'::jsonb) -> 'hybridModeLock') = 'true'::jsonb
                         OR (COALESCE(patient_data, '{}'::jsonb) -> 'medicationDetails' ? 'hybridAdaptiveReview'))
                   THEN jsonb_build_object('hybridAdaptiveReviewStale', true)
                   ELSE '{}'::jsonb END,
         current_step = 4,
         version = version + 1,
         updated_at = NOW()
       WHERE id = $3
         AND professional_id = $4
         AND status = 'draft'
         AND current_step >= 3
         AND version = $5
         AND (NOT (patient_data ? '_workspaceDraft') OR patient_data->'_workspaceDraft'->>'step' = '3')
         ${stepScopeSql.later}
         ${deploymentStoredSql}
         AND EXISTS (
           SELECT 1 FROM patients p
           WHERE p.id = assessments.patient_id
             AND p.professional_id = assessments.professional_id
             AND p.archived_at IS NULL
         )
       RETURNING id, status, current_step, version, updated_at`,
      [
        JSON.stringify(normalizedLabVitals),
        normalizedRegion,
        assessmentId,
        req.user.id,
        expectedVersion
      ]
    );

    if (result.rowCount === 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot save laboratory and vitals. The draft may have changed in another session, may already be completed, or may not belong to your account. Reload the draft and complete clinical information before trying again."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Laboratory and vitals saved successfully.",
      assessment: result.rows[0]
    });

  } catch (error) {
    logSafeError("SAVE LABORATORY ERROR:", error);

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
  const { medicationDetails, regulatoryRegion, expectedVersion } = req.body || {};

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

  if (!isWritableAssessmentVersion(expectedVersion)) {
    return res.status(400).json({
      success: false,
      code: "ASSESSMENT_VERSION_REQUIRED",
      message: "A valid assessment version is required. Reload the draft before saving."
    });
  }

  const normalizedRegion = normalizeRegulatoryRegion(regulatoryRegion);
  if (normalizedRegion === false) {
    return res.status(400).json({ success: false, message: "Prescribing reference region must be India, USA or EU." });
  }

  if (!deploymentRegionAllowed(normalizedRegion)) {
    return res.status(400).json({ success: false, code: "DEPLOYMENT_REGION_SCOPE", message: DEPLOYMENT_SCOPE_MESSAGE });
  }
  if (!sectionRegionAgrees(medicationDetails, normalizedRegion)) {
    return res.status(400).json({ success: false, code: "REGULATORY_REGION_CONFLICT", message: INDIA_REGION_MESSAGE });
  }

  if (!isPostgresIdentity(assessmentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID."
    });
  }

  try {
    let hybridModeLocked = false;
    const requireServerCheckNow =
      medicationDetails.hybridAdaptiveReview != null ||
      String(process.env.NOACARE_HYBRID_VERIFICATION_MODE || '').toLowerCase() === 'required';

    if (requireServerCheckNow) {
      const existingDraft = await pool.query(
        `SELECT a.patient_data, a.status, a.version
         FROM assessments a
         JOIN patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
         WHERE a.id = $1 AND a.professional_id = $2 AND p.archived_at IS NULL`,
        [assessmentId, req.user.id]
      );
      if (existingDraft.rowCount > 0) {
        const draftRow = existingDraft.rows[0];
        if (draftRow.status !== "draft" || Number(draftRow.version) !== expectedVersion) {
          return res.status(409).json({
            success: false,
            code: "ASSESSMENT_VERSION_CONFLICT",
            message: "Cannot save medication details. The draft may have changed in another session or may already be completed. Reload and review before trying again."
          });
        }
        const priorData = draftRow.patient_data || {};
        if (priorData.hybridModeLock === true && normalizedRegion && normalizedRegion !== "India") {
          return res.status(400).json({
            success: false,
            code: "HYBRID_CLINICAL_VERIFICATION_FAILED",
            message: "Clinical region downgrade rejected on a hybrid-locked assessment.",
            errors: ["India hybrid-locked assessment cannot be downgraded to a non-India regulatory region."],
          });
        }
        const mergedData = {
          ...priorData,
          regulatoryRegion: normalizedRegion ?? priorData.regulatoryRegion,
          medicationDetails,
          hybridAdaptiveReviewStale: false,
        };
        const hybridCheck = await validateIndiaHybridPayload(mergedData, { allowStaleCheckBypass: true });
        if (!hybridCheck.valid) {
          return res.status(400).json({
            success: false,
            code: "HYBRID_CLINICAL_VERIFICATION_FAILED",
            message: "Saved hybrid clinical assessment failed independent server verification.",
            errors: hybridCheck.errors,
          });
        }
        hybridModeLocked = Boolean(hybridCheck.verified || priorData.hybridModeLock === true);
      } else if (medicationDetails.hybridAdaptiveReview != null) {
        hybridModeLocked = true;
      }
    }

    const result = await pool.query(
      `UPDATE assessments
       SET
         patient_data = (COALESCE(patient_data, '{}'::jsonb) - '_workspaceDraft')
           || jsonb_build_object('medicationDetails', $1::jsonb)
           || CASE WHEN $2::text IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('regulatoryRegion', $2::text) END
           || CASE WHEN $6::boolean IS TRUE THEN jsonb_build_object('hybridModeLock', true, 'hybridAdaptiveReviewStale', false) ELSE '{}'::jsonb END,
         current_step = 5,
         version = version + 1,
         updated_at = NOW()
       WHERE id = $3
         AND professional_id = $4
         AND status = 'draft'
         AND current_step >= 4
         AND version = $5
         AND (NOT (patient_data ? '_workspaceDraft') OR patient_data->'_workspaceDraft'->>'step' = '4')
         ${stepScopeSql.later}
         ${deploymentStoredSql}
         AND ($6::boolean IS TRUE OR COALESCE((COALESCE(patient_data, '{}'::jsonb) -> 'hybridModeLock')::boolean, FALSE) IS NOT TRUE)
         AND EXISTS (
           SELECT 1 FROM patients p
           WHERE p.id = assessments.patient_id
             AND p.professional_id = assessments.professional_id
             AND p.archived_at IS NULL
         )
       RETURNING id, status, current_step, version, updated_at`,
      [
        JSON.stringify(medicationDetails),
        normalizedRegion,
        assessmentId,
        req.user.id,
        expectedVersion,
        hybridModeLocked
      ]
    );

    if (result.rowCount === 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot save medication details. The draft may have changed in another session, may already be completed, or may not belong to your account. Reload the draft and complete laboratory and vitals before trying again."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Medication details saved successfully.",
      assessment: result.rows[0]
    });

  } catch (error) {
    logSafeError("SAVE MEDICATION DETAILS ERROR:", error);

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
  const { expectedVersion } = req.body || {};

  if (!isWritableAssessmentVersion(expectedVersion)) {
    return res.status(400).json({
      success: false,
      code: "ASSESSMENT_VERSION_REQUIRED",
      message: "A valid assessment version is required. Refresh and try again."
    });
  }

  if (!isPostgresIdentity(assessmentId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID."
    });
  }

  let client;
  let releaseError;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    // Lock the assessment row to prevent concurrent edits/completion races.
    const existing = await client.query(
      `SELECT a.id, a.patient_id, a.status, a.patient_data, a.version, a.current_step
       FROM assessments a
       JOIN patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
       WHERE a.id = $1
         AND a.professional_id = $2
         AND p.archived_at IS NULL
       FOR UPDATE OF p, a`,
      [assessmentId, req.user.id]
    );

    if (existing.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        message: "Assessment not found or access denied."
      });
    }

    if (existing.rows[0].status !== "draft") {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        message: "Only a draft assessment can be completed."
      });
    }

    if (Number(existing.rows[0].version) !== expectedVersion) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        code: "ASSESSMENT_VERSION_CONFLICT",
        message: "This assessment has changed. Refresh and review it before completing."
      });
    }

    if (existing.rows[0].current_step !== 5) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        code: "ASSESSMENT_STEPS_INCOMPLETE",
        message: "Review and save each assessment step before completing."
      });
    }

    if (!deploymentRegionAllowed(existing.rows[0].patient_data?.regulatoryRegion)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, code: "DEPLOYMENT_REGION_SCOPE", message: DEPLOYMENT_SCOPE_MESSAGE });
    }
    if (Object.hasOwn(existing.rows[0].patient_data || {}, "_workspaceDraft")) {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, code: "ASSESSMENT_STEPS_INCOMPLETE",
        message: "Unsubmitted draft edits remain. Resume and save that step before completing." });
    }
    const structuralValidation = validateAssessmentForCompletion(existing.rows[0].patient_data);
    const currentReviewIssues = currentIndiaReviewIssues(existing.rows[0].patient_data);
    const validation = structuralValidation.valid && currentReviewIssues.length === 0
      ? await validateIndiaCandidateRecomputation(existing.rows[0].patient_data)
      : { valid: false, errors: [...structuralValidation.errors, ...currentReviewIssues] };

    if (!validation.valid) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        success: false,
        code: "ASSESSMENT_COMPLETION_VALIDATION_FAILED",
        message: "Assessment cannot be completed. Resolve the following data and workflow requirements.",
        errors: validation.errors
      });
    }

    const { buildIndiaRiskSnapshot } = await import("../../frontend/src/components/indiaRiskReview.mjs");
    const riskSnapshot = buildIndiaRiskSnapshot(existing.rows[0].patient_data);
    const result = await client.query(
      `UPDATE assessments
       SET status = 'completed',
           completed_at = NOW(),
           current_step = 5,
           patient_data = CASE WHEN $3::jsonb IS NULL THEN patient_data
             ELSE jsonb_set(patient_data, '{indiaRiskSnapshot}', $3::jsonb) END,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1
         AND professional_id = $2
         AND status = 'draft' AND current_step = 5
       RETURNING id, patient_id, status, current_step, version, updated_at, completed_at`,
      [assessmentId, req.user.id, riskSnapshot === null ? null : JSON.stringify(riskSnapshot)]
    );

    if (result.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        message: "Assessment status changed before completion. Refresh and review the assessment."
      });
    }

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Assessment workflow completed. This status does not mean the clinical recommendation is independently validated or approved.",
      assessment: result.rows[0],
      ...(riskSnapshot && { indiaRiskSnapshot: riskSnapshot })
    });
  } catch (error) {
    releaseError = await rollbackOrDiscard(client);
    logSafeError("COMPLETE ASSESSMENT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to complete the assessment."
    });
  } finally {
    client?.release(releaseError);
  }
});

// ==========================================
// GET INDIVIDUAL PATIENT PROFILE
// GET /api/patients/profile/:patientId
// ==========================================

router.get("/profile/:patientId", async (req, res) => {
  const { patientId } = req.params;

  if (!isPostgresIdentity(patientId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid patient ID."
    });
  }

  let client;
  let releaseError;
  try {
    // Read the patient, assessment versions and corrections from one snapshot.
    client = await pool.connect();
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const patientResult = await client.query(
      `SELECT
         id,
         patient_code,
         created_at,
         updated_at
       FROM patients
       WHERE id = $1
         AND professional_id = $2
         AND archived_at IS NULL
         AND EXISTS (SELECT 1 FROM public.healthcare_professionals h
                     WHERE h.id = patients.professional_id AND h.account_status = 'active' AND h.token_version = $3)`,
      [patientId, req.user.id, req.user.tokenVersion]
    );

    if (patientResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        message: "Patient not found or access denied."
      });
    }

    const assessmentResult = await client.query(
      `SELECT
         id,
         status,
         current_step,
         version,
         patient_data,
         created_at,
         updated_at,
         completed_at
       FROM assessments
       WHERE patient_id = $1
         AND professional_id = $2
       ORDER BY created_at DESC, id DESC`,
      [patientId, req.user.id]
    );

    const correctionResult = await client.query(
      `SELECT c.id, c.source_assessment_id, a.version AS source_assessment_version,
              c.reason, c.correction_data, c.created_at
       FROM assessment_amendments c
       JOIN assessments a ON a.id = c.source_assessment_id AND a.patient_id = c.patient_id
         AND a.professional_id = c.professional_id
       WHERE c.patient_id = $1 AND c.professional_id = $2
       ORDER BY c.created_at DESC, c.id DESC`,
      [patientId, req.user.id]
    );

    await client.query("COMMIT");
    return res.status(200).json({
      success: true,
      patient: patientResult.rows[0],
      assessments: assessmentResult.rows,
      corrections: correctionResult.rows
    });

  } catch (error) {
    releaseError = await rollbackOrDiscard(client);
    logSafeError("GET PATIENT PROFILE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve patient profile."
    });
  } finally {
    client?.release(releaseError);
  }
});


async function readAuthorizationEvents(client, assessment, key) {
  const correction = assessment.correction_id !== undefined;
  const history = await client.query(
    correction
      ? `SELECT event_sequence, assessment_version, decision, actor_id, rationale,
                to_char(recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS recorded_at_exact,
                correction_sha256 AS assessment_sha256, previous_sha256, event_sha256, key_fingerprint, signature
         FROM public.correction_authorization_events WHERE correction_id = $1 ORDER BY event_sequence`
      : `SELECT event_sequence, assessment_version, decision, actor_id, rationale,
                to_char(recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS recorded_at_exact,
                assessment_sha256, previous_sha256, event_sha256, key_fingerprint, signature
         FROM public.assessment_authorization_events WHERE assessment_id = $1 ORDER BY event_sequence`,
    [correction ? assessment.correction_id : assessment.id]
  );
  return verifyHistory(assessment, history.rows, key);
}

async function readCorrectionSubject(database, req, lock = false) {
  const { correctionId, patientId } = req.params;
  return database.query(
    `SELECT a.id, a.patient_id, a.status, a.version, a.completed_at, a.patient_data::text AS patient_data_text,
                to_char(a.completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS completed_at_text,
                c.id AS correction_id, c.reason AS correction_reason, c.correction_data::text AS correction_data_text,
                to_char(c.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS correction_created_at_text,
                h.professional_role, transaction_timestamp() AS exported_at
         FROM public.assessment_amendments c
         JOIN public.assessments a ON a.id = c.source_assessment_id AND a.patient_id = c.patient_id
           AND a.professional_id = c.professional_id
         JOIN public.patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
         JOIN public.healthcare_professionals h ON h.id = a.professional_id
         WHERE c.id = $1 AND c.patient_id = $2 AND c.professional_id = $3 AND p.archived_at IS NULL
           AND h.account_status = 'active' AND h.token_version = $4
         ${lock ? "FOR UPDATE OF a, p, h" : ""}`,
    [correctionId, patientId, req.user.id, req.user.tokenVersion]
  );
}

// Export only completed, owner-scoped records at the requested source version.
async function exportAssessmentRecord(req, res) {
  res.set("Cache-Control", "no-store");
  const { assessmentId, correctionId, patientId } = req.params;
  const correction = correctionId !== undefined;
  const requested = req.query.version;
  const version = typeof requested === "string" && /^[1-9]\d{0,9}$/.test(requested) ? Number(requested) : NaN;
  const validScope = correction
    ? isPostgresIdentity(correctionId) && isPostgresIdentity(patientId)
    : isPostgresIdentity(assessmentId);
  if (!validScope || !Number.isInteger(version) || version > 2147483647) {
    return res.status(400).json({ success: false, message: "A valid record and exact source version are required." });
  }
  const enabledFlag = correction ? "NOACARE_CORRECTION_AUTHORIZATION_ENABLED" : "NOACARE_CLINICAL_AUTHORIZATION_ENABLED";
  const includeAuthorization = process.env[enabledFlag] === "true";
  let client;
  let releaseError;
  try {
    if (includeAuthorization) {
      client = await pool.connect();
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    }
    const database = client || pool;
    const result = correction ? await readCorrectionSubject(database, req) : await database.query(
      `SELECT a.id, a.patient_id, a.status, a.version, a.completed_at, a.patient_data,
              a.patient_data::text AS patient_data_text,
              to_char(a.completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS completed_at_text,
              transaction_timestamp() AS exported_at
       FROM assessments a
       JOIN patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
       WHERE a.id = $1 AND a.professional_id = $2 AND p.archived_at IS NULL
         AND EXISTS (SELECT 1 FROM public.healthcare_professionals h
                     WHERE h.id = a.professional_id AND h.account_status = 'active' AND h.token_version = $3)`,
      [assessmentId, req.user.id, req.user.tokenVersion]
    );
    const assessment = result.rows[0];
    const privatePem = process.env.NOACARE_EXPORT_ED25519_PRIVATE_KEY;
    if (!assessment || assessment.status !== "completed" || !assessment.completed_at ||
        Number(assessment.version) !== version || !privatePem) {
      if (client) await client.query("ROLLBACK");
      if (!assessment) return res.status(404).json({
        success: false, message: correction ? "Correction not found or access denied." : "Assessment not found or access denied."
      });
      if (assessment.status !== "completed" || !assessment.completed_at || Number(assessment.version) !== version) {
        return res.status(409).json({ success: false, message: "Refresh and select a completed assessment at its saved version." });
      }
      return res.status(503).json({ success: false, message: "Signed assessment export is not configured." });
    }

    let authorization = null;
    if (client) {
      const key = loadConfiguredAuthorizationKey();
      const events = await readAuthorizationEvents(client, assessment, key);
      const latest = events.at(-1);
      const current = latest?.version === version ? latest : null;
      authorization = {
        version,
        status: summarizeAuthorization(assessment, events).status,
        asOf: new Date(assessment.exported_at).toISOString(),
        ...(correction ? { correctionHash: current?.assessmentHash ?? null }
          : { assessmentHash: current?.assessmentHash ?? null }),
        decisionEventHash: current?.eventHash ?? null,
        decisionRecordedAt: current?.recordedAt ?? null,
        ledgerHeadHash: latest?.eventHash ?? null,
        authorizationKeyFingerprint: key.fingerprint
      };
    }
    const report = correction ? signCorrectionSnapshot(assessment, privatePem, authorization)
      : signAssessmentSnapshot(assessment, privatePem, authorization);
    if (client) await client.query("COMMIT");
    res.attachment(correction ? `noacare-correction-${correctionId}-source-v${version}.json`
      : `noacare-assessment-${assessmentId}-v${version}.json`);
    return res.status(200).json(report);
  } catch (error) {
    releaseError = await rollbackOrDiscard(client);
    logSafeError(correction ? "CORRECTION EXPORT ERROR:" : "ASSESSMENT EXPORT ERROR:", error);
    return res.status(includeAuthorization ? 503 : 500).json({
      success: false,
      message: includeAuthorization
        ? "Unable to produce an export with verified clinical authorization history."
        : correction ? "Unable to export the correction." : "Unable to export the assessment."
    });
  } finally {
    client?.release(releaseError);
  }
}

router.get("/assessment/:assessmentId/export", exportAssessmentRecord);
router.get("/:patientId/corrections/:correctionId/export", exportAssessmentRecord);

// Authorization is a separate append-only record, never inferred from completion or export.

async function assessmentAuthorization(req, res) {
  if (require("../pilotAdmin/policy.cjs").enabled() && req.method !== "GET") return res.status(403).json({success:false,code:"PILOT_CLINICAL_AUTHORIZATION_LOCKED",message:"Clinical authorization is locked for this deployment."});
  res.set("Cache-Control", "no-store");
  const { patientId, correctionId, assessmentId } = req.params;
  const correction = correctionId !== undefined;
  const enabledFlag = correction ? "NOACARE_CORRECTION_AUTHORIZATION_ENABLED" : "NOACARE_CLINICAL_AUTHORIZATION_ENABLED";
  if (process.env[enabledFlag] !== "true" ||
      !process.env.NOACARE_AUTHORIZATION_ED25519_PRIVATE_KEY) {
    return res.status(503).json({
      success: false, code: "AUTHORIZATION_UNAVAILABLE",
      message: "Clinical authorization is unavailable in this environment."
    });
  }

  const writing = req.method === "POST";
  const { expectedVersion, expectedHeadHash, decision, rationale } = req.body || {};
  const validScope = correction ? isPostgresIdentity(patientId) && isPostgresIdentity(correctionId) : isPostgresIdentity(assessmentId);
  const validHead = expectedHeadHash === null ||
    (typeof expectedHeadHash === "string" && /^[0-9a-f]{64}$/.test(expectedHeadHash));
  if (!validScope || (writing &&
      ((correction && !validHead) || !Number.isInteger(expectedVersion) || expectedVersion < 1 || expectedVersion > 2147483647 ||
       !["approve", "reject", "revoke"].includes(decision) ||
       typeof rationale !== "string" || !rationale.trim() || rationale.trim().length > 2000))) {
    return res.status(400).json({
      success: false, code: "INVALID_AUTHORIZATION_REQUEST",
      message: correction
        ? "A valid correction, exact source version and history head, decision and rationale of up to 2,000 characters are required."
        : "A valid assessment, exact version, decision and rationale of up to 2,000 characters are required."
    });
  }

  let client;
  let releaseError;
  try {
    const key = loadConfiguredAuthorizationKey();
    client = await pool.connect();
    await client.query("BEGIN");
    // Lock the assessment, active patient and authoritative staff record for the decision.
    const result = correction
      ? await readCorrectionSubject(client, req, true)
      : await client.query(
        `SELECT a.id, a.patient_id, a.status, a.version, a.completed_at, a.patient_data::text AS patient_data_text,
              to_char(a.completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS completed_at_text,
              h.professional_role
       FROM public.assessments a
       JOIN public.patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
       JOIN public.healthcare_professionals h ON h.id = a.professional_id
       WHERE a.id = $1 AND a.professional_id = $2 AND p.archived_at IS NULL AND h.account_status = 'active'
         AND h.token_version = $3
       FOR UPDATE OF a, p, h`, [assessmentId, req.user.id, req.user.tokenVersion]
    );
    const assessment = result.rows[0];
    if (!assessment || (writing && assessment.professional_role !== "doctor") ||
        assessment.status !== "completed" || !assessment.completed_at ||
        (writing && Number(assessment.version) !== expectedVersion)) {
      await client.query("ROLLBACK");
      if (!assessment) return res.status(404).json({ success: false, message: correction ? "Correction not found or access denied." : "Assessment not found or access denied."  });
      if (writing && assessment.professional_role !== "doctor") {
        return res.status(403).json({ success: false, message: "A verified owner doctor must record the decision." });
      }
      return res.status(409).json({
        success: false, code: "AUTHORIZATION_VERSION_CONFLICT",
        message: "Refresh and select the saved version of a completed assessment."
      });
    }

    if (writing && decision === "approve" && !deploymentRegionAllowed(JSON.parse(assessment.patient_data_text)?.regulatoryRegion)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, code: "DEPLOYMENT_REGION_SCOPE", message: DEPLOYMENT_SCOPE_MESSAGE });
    }
    if (writing && decision === "approve" && !historicalIndiaApprovalAllowed(JSON.parse(assessment.patient_data_text))) {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, code: "INDIA_INDICATION_SCOPE", message: INDIA_SCOPE_MESSAGE });
    }

    const events = await readAuthorizationEvents(client, assessment, key);
    const current = summarizeAuthorization(assessment, events);
    if (writing) {
      if (correction && expectedHeadHash !== current.headHash) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          success: false, code: "AUTHORIZATION_HEAD_CONFLICT",
          message: "Correction authorization changed. Refresh and review the latest history before recording a decision."
        });
      }
      if (!current.allowedDecisions.includes(decision)) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          success: false, code: "INVALID_AUTHORIZATION_TRANSITION", message: "That decision cannot follow the recorded state."
        });
      }
      const event = appendEvent(assessment, key, events.at(-1), req.user.id, decision, rationale.trim());
      const insert = await client.query(
        correction
          ? `INSERT INTO public.correction_authorization_events (
              correction_id, event_sequence, assessment_version, decision, actor_id, rationale, recorded_at,
              correction_sha256, previous_sha256, event_sha256, key_fingerprint, signature
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`
          : `INSERT INTO public.assessment_authorization_events (
              assessment_id, event_sequence, assessment_version, decision, actor_id, rationale, recorded_at,
              assessment_sha256, previous_sha256, event_sha256, key_fingerprint, signature
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [correction ? correctionId : assessmentId, event.sequence, event.version, event.decision, event.actorId,
          event.rationale, event.recordedAt, event.assessmentHash, event.previousHash, event.eventHash, event.keyFingerprint, event.signature]
      );
      if (insert.rowCount !== 1) throw new Error("Authorization event was not persisted");
      events.push(event);
    }
    await client.query("COMMIT");
    return res.status(writing ? 201 : 200).json({
      success: true, authorization: summarizeAuthorization(assessment, events), events
    });
  } catch (error) {
    releaseError = await rollbackOrDiscard(client);
    logSafeError("CLINICAL AUTHORIZATION ERROR:", error);
    return res.status(503).json({
      success: false, code: "AUTHORIZATION_UNAVAILABLE",
      message: "The clinical authorization history could not be verified or written."
    });
  } finally {
    client?.release(releaseError);
  }
}

router.route("/assessment/:assessmentId/authorization").get(assessmentAuthorization).post(assessmentAuthorization);
router.route("/:patientId/corrections/:correctionId/authorization").get(assessmentAuthorization).post(assessmentAuthorization);

module.exports = router;
