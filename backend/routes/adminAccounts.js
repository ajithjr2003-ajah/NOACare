const { logSafeError } = require("../security/safeLogger");
const express = require("express");
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
const { createCookieCsrfProtection } = require("../security/csrfProtection");
const { requireAdmin } = require("../middleware/requireAdmin");
const { requireAdminMfa, readVerifiedMfaTimestamp } = require("../middleware/requireAdminMfa");
const { getAdminMfaEnforcementMode } = require("../security/adminMfaPolicy");
const { validateDecisionInput } = require("../security/adminApprovalPolicy");
const { normalizePositivePgBigIntId } = require("../security/positivePgBigIntId");

const router = express.Router();
const pilot = require("../pilotAdmin/policy.cjs");
const { createAdminApiLimiters } = require("../security/adminApiLimiter");

const {
  adminReadLimiter,
  adminDecisionLimiter
} = createAdminApiLimiters();

router.use(authMiddleware, requireAdmin);
router.use(createCookieCsrfProtection());

// Identity discovery endpoint stays reachable before MFA verification so
// administrators can always open their own MFA enrollment/verification UI.
router.get("/access", adminReadLimiter, (req, res) => {
  let mfaMode = "off";
  try {
    mfaMode = getAdminMfaEnforcementMode();
  } catch {
    mfaMode = "off";
  }
  const mfaVerified = Boolean(readVerifiedMfaTimestamp(req));
  return res.status(200).json({
    success: true,
    isAdministrator: true,
    mfaMode,
    mfaRequired: mfaMode === "enforce" && !mfaVerified,
    mfaVerified,
  });
});

// All privileged administrator endpoints below require MFA when enforced.
router.use(requireAdminMfa());

// GET /api/admin/accounts/pending?limit=50&offset=0
router.get("/accounts/pending", adminReadLimiter, async (req, res) => {
  if (pilot.enabled()) return res.status(403).json({success:false,message:"Professional verification is disabled in this restricted deployment."});
  const requestedLimit = Number.parseInt(req.query.limit, 10);
  const requestedOffset = Number.parseInt(req.query.offset, 10);
  const limit = Number.isInteger(requestedLimit)
    ? Math.min(Math.max(requestedLimit, 1), 100)
    : 50;
  const offset = Number.isInteger(requestedOffset)
    ? Math.max(requestedOffset, 0)
    : 0;

  try {
    const result = await pool.query(
      `SELECT
         id,
         full_name,
         professional_email,
         username,
         professional_role,
         hospital_or_organization,
         registration_number,
         country,
         account_status,
         created_at
       FROM healthcare_professionals
       WHERE account_status = 'pending'
       ORDER BY created_at ASC, id ASC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    return res.status(200).json({
      success: true,
      accounts: result.rows,
      pagination: { limit, offset, returned: result.rowCount },
    });
  } catch (error) {
    logSafeError("PENDING ACCOUNT LIST ERROR:", error);
    return res.status(503).json({
      success: false,
      message: "Pending account list is temporarily unavailable.",
    });
  }
});

// POST /api/admin/accounts/:accountId/decision
// Body: { decision: "approve" | "reject", reason: "..." }
router.post("/accounts/:accountId/decision", adminDecisionLimiter, requireAdminMfa({ requireStepUp: true }), async (req, res) => {
  if (pilot.enabled()) return res.status(403).json({success:false,message:"Professional verification is disabled in this restricted deployment."});
  const accountId = normalizePositivePgBigIntId(String(req.params.accountId || ""));
  if (!accountId) {
    return res.status(400).json({
      success: false,
      code: "INVALID_ACCOUNT_ID",
      message: "A valid account ID is required.",
    });
  }

  const input = validateDecisionInput(req.body);
  if (!input.valid) {
    return res.status(400).json({
      success: false,
      code: input.code,
      message: input.code === "INVALID_DECISION"
        ? "Decision must be approve or reject."
        : "A review reason of 10-1000 characters is required.",
    });
  }

  let client = null;
  let transactionStarted = false;

  try {
    client = await pool.connect();
    transactionStarted = true;
    await client.query("BEGIN");

    const selected = await client.query(
      `SELECT id, account_status
       FROM healthcare_professionals
       WHERE id = $1
       FOR UPDATE`,
      [accountId]
    );

    if (selected.rowCount !== 1) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        code: "ACCOUNT_NOT_FOUND",
        message: "The requested account was not found.",
      });
    }

    if (selected.rows[0].account_status !== "pending") {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        code: "ACCOUNT_NOT_PENDING",
        message: "Only pending accounts can receive a verification decision.",
        account_status: selected.rows[0].account_status,
      });
    }

    const updated = await client.query(
      `UPDATE healthcare_professionals
       SET account_status = $1,
           token_version = COALESCE(token_version, 0) + 1
       WHERE id = $2 AND account_status = 'pending'
       RETURNING id, account_status`,
      [input.accountStatus, accountId]
    );

    if (updated.rowCount !== 1) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        code: "ACCOUNT_DECISION_CONFLICT",
        message: "The account changed during review. Refresh the pending list.",
      });
    }

    await client.query(
      `INSERT INTO account_verification_audit
         (account_id, administrator_id, decision, reason, previous_status, new_status)
       VALUES ($1, $2, $3, $4, 'pending', $5)`,
      [accountId, req.user.id, input.decision, input.reason, input.accountStatus]
    );

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: input.decision === "approve"
        ? "Professional account approved. The user can now log in."
        : "Professional account rejected and access remains blocked.",
      account: updated.rows[0],
      decision: input.decision,
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve the original failure; rollback is best-effort.
      }
    }

    logSafeError("ACCOUNT VERIFICATION DECISION ERROR:", error);
    return res.status(503).json({
      success: false,
      message: "Account verification could not be completed. No approval was confirmed.",
    });
  } finally {
    if (client) {
      client.release();
    }
  }
});

module.exports = router;
