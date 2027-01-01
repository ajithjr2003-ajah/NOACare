const { withVerifiedAddress } = require("../security/emailOwnership");
const { logSafeError } = require("../security/safeLogger");

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");
const rateLimit = require("express-rate-limit");
const pool = require("../config/db");
const {
  sendTransactionalEmail,
  sendPasswordChangedNotificationEmail,
} = require("../security/emailProvider");
const {
  OTP_TTL_MS,
  RESET_AUTH_TTL_MS,
  RESEND_COOLDOWN_MS,
  MAX_OTP_ATTEMPTS,
  PURPOSE_PASSWORD_RECOVERY,
  OTP_RE,
  RESET_AUTH_RE,
  generateSixDigitOtp,
  generateResetAuthorization,
  hashResetAuthorization,
  hashOtp,
  constantTimeHexEqual,
  sendPasswordRecoveryOtpEmail,
} = require("../security/passwordRecoveryOtp");
const { resolveUnitAlias, DEFAULT_CLINICAL_UNIT_PREFERENCES } = require("../../frontend/src/components/universalClinicalUnits.mjs");
const authMiddleware = require("../middleware/authMiddleware");
const {
  getAdminMfaCookieName,
  getAdminMfaCookieClearOptions,
} = require("../middleware/requireAdminMfa");
const { NEW_REGISTRATION_STATUS, getInactiveAccountMessage } = require("../security/accountStatus");
const {
  getSessionCookieName,
  getCsrfCookieName,
  getLoginSessionCookieOptions,
  getRequestCookie,
  getCsrfCookieOptions,
  getSessionCookieClearOptions,
  getCsrfCookieClearOptions
} = require("../security/sessionCookies");
const {
  createCsrfToken,
  safeTokenMatch,
  createCsrfProtection,
  createCookieCsrfProtection
} = require("../security/csrfProtection");

const strictCsrfProtection = createCsrfProtection();
const cookieCsrfProtection = createCookieCsrfProtection();

const router = express.Router();
const pilot = require("../pilotAdmin/policy.cjs");
const recovery = require("../security/pilotPasswordRecovery.cjs");
router.get("/pilot-info", csrfBootstrapInfoLimiter(), (req,res) => res.json(pilot.publicInfo(pilot.config())));
function csrfBootstrapInfoLimiter(){return rateLimit({windowMs:15*60*1000,limit:60,standardHeaders:true,legacyHeaders:false});}
// ==========================================
// AUTHENTICATION RATE LIMITING
// ==========================================

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Please try again after 15 minutes.",
  },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many registration attempts. Please try again later.",
  },
});

const csrfBootstrapLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many security-token requests. Please try again later."
  }
});
// ==========================================
// DATABASE CONNECTION
// ==========================================


// ==========================================
// CONFIGURATION
// ==========================================

const allowedRoles = [
  "doctor",
  "pharmacist",
  "independent_pharmacist",
  "clinical_pharmacist",
  "healthcare_trainee",
  "other_healthcare_professional",
];

const isValidEmail = (email) => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

const cleanString = (value) => {
  return typeof value === "string" ? value.trim() : "";
};

const SUPPORTED_THEME_PREFERENCES = new Set(["light", "dark", "system"]);
const VALID_PASSWORD_RE = /^.{10,}$/;

function validateNewPassword(pw) {
  return typeof pw === "string" && pw.length >= 10 && Buffer.byteLength(pw, "utf8") <= 72 && VALID_PASSWORD_RE.test(pw);
}

function normalizeClinicalPreferencesInput(raw = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, message: "Preferences must be a valid object." };
  }
  const weightUnit = resolveUnitAlias("weight", raw.weightUnit ?? DEFAULT_CLINICAL_UNIT_PREFERENCES.weightUnit);
  const heightUnit = resolveUnitAlias("height", raw.heightUnit ?? DEFAULT_CLINICAL_UNIT_PREFERENCES.heightUnit);
  const creatinineUnit = resolveUnitAlias("creatinine", raw.creatinineUnit ?? DEFAULT_CLINICAL_UNIT_PREFERENCES.creatinineUnit);
  if (!weightUnit || !heightUnit || !creatinineUnit) {
    return { valid: false, message: "Select supported units for weight, height, and serum creatinine." };
  }
  return {
    valid: true,
    preferences: { weightUnit, heightUnit, creatinineUnit },
  };
}

// ==========================================
// CSRF TOKEN BOOTSTRAP
// GET /api/auth/csrf
// ==========================================

router.get("/csrf", csrfBootstrapLimiter, (req, res) => {
  const existing = getRequestCookie(req, getCsrfCookieName());
  const csrfToken = safeTokenMatch(existing, existing) ? existing : createCsrfToken();

  res.cookie(
    getCsrfCookieName(),
    csrfToken,
    getCsrfCookieOptions()
  );

  res.set("Cache-Control", "no-store");

  return res.status(200).json({
    success: true,
    authRevision: 96,
    feedbackRevision: 97,
    csrfToken
  });
});

// ==========================================
// RESTORE CURRENT COOKIE SESSION
// A separate navigation key binds encrypted history entries to one signed session.
// This value is never an API credential and cannot authorize access to a draft.
function navigationKey(id, version, expiry) {
  return crypto.createHmac("sha256", process.env.JWT_SECRET)
    .update(JSON.stringify(["noacare-navigation-v1",String(id),Number(version || 0),expiry]))
    .digest("base64");
}

// GET /api/auth/session
// Returns only the safe professional profile; never returns JWT material.
// ==========================================

router.get("/session", authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, full_name, professional_email, username,
              professional_role, country, account_status
       FROM healthcare_professionals
       WHERE id = $1 AND account_status = 'active'
       LIMIT 1`,
      [req.user.id]
    );

    res.set("Cache-Control", "no-store");

    if (result.rowCount !== 1) {
      return res.status(401).json({
        success: false,
        message: "Your session is no longer active. Please log in again."
      });
    }

    return res.status(200).json({
      success: true,
      navigationKey: navigationKey(req.user.id,req.user.tokenVersion,req.sessionExpiresAt),
      sessionRemainingMs: Math.max(0, req.sessionExpiresAt - Date.now()),
      user: result.rows[0]
    });
  } catch (error) {
    logSafeError("SESSION RESTORE ERROR:", error);
    return res.status(503).json({
      success: false,
      message: "Session service is temporarily unavailable."
    });
  }
});

// ==========================================
// USER REGISTRATION
// POST /api/auth/register
// ==========================================

const verificationLimiter = rateLimit({windowMs: 15 * 60 * 1000, limit: 30,
  standardHeaders:true, legacyHeaders:false, message:{success:false,message:"Wait before retrying verification."}});
function limitRegistration(req,res,next) {
  return (req.body?.challengeId && !pilot.config() ? verificationLimiter : registerLimiter)(req,res,next);
}
router.post("/register", limitRegistration, strictCsrfProtection, async (req, res) => {  try {
    const pilotConfig = pilot.config();
    const pilotEnrollment = pilotConfig ? pilot.enrollment(pilotConfig, req.body) : null;
    if (pilotConfig && !pilotEnrollment) return res.status(403).json({success:false,message:"Valid, unexpired organization access code and department required."});
    const {
      fullName,
      professionalEmail,
      username,
      password,
      professionRole,
      institution,
      registrationNumber,
      country,
      termsAccepted,
      privacyAccepted,
      professionalDeclaration,
    } = req.body || {};

    // 1. Validate required fields (professional details are optional for public self-registration)

    if (
      !fullName ||
      !professionalEmail ||
      !username ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Please complete all required fields.",
      });
    }

    // 2. Validate data types

    if (
      typeof fullName !== "string" ||
      typeof professionalEmail !== "string" ||
      typeof username !== "string" ||
      typeof password !== "string" ||
      (professionRole !== undefined && professionRole !== null && typeof professionRole !== "string") ||
      (registrationNumber !== undefined && registrationNumber !== null && typeof registrationNumber !== "string") ||
      (country !== undefined && country !== null && typeof country !== "string")
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration information.",
      });
    }

    const cleanName = cleanString(fullName);
    const cleanEmail = cleanString(professionalEmail).toLowerCase();
    const cleanUsername = cleanString(username).toLowerCase();
    const cleanRole = pilotEnrollment?.role || cleanString(professionRole).toLowerCase() || "other_healthcare_professional";
    const cleanCountry = pilotEnrollment?.country || cleanString(country) || "Not specified";

    const cleanInstitution =
      pilotEnrollment?.institution || cleanString(institution) || "Self-registered account";

    const cleanRegistrationNumber = pilotEnrollment?.registrationNumber || cleanString(registrationNumber) || "SELF-REGISTERED";

    // 3. Validate name

    if (cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Name must contain 2-100 characters.",
      });
    }

    // 4. Validate username

    if (
      cleanUsername.length < 4 ||
      cleanUsername.length > 30 ||
      !/^[a-z0-9._-]+$/.test(cleanUsername)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Username must contain 4-30 characters and only letters, numbers, dots, underscores or hyphens.",
      });
    }

    // 5. Validate email

    if (
      !isValidEmail(cleanEmail) ||
      cleanEmail.length > 254
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid professional email.",
      });
    }

    // 6. Validate password

    if (
      password.length < 10 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Password must contain at least 10 characters and must not exceed 72 UTF-8 bytes.",
      });
    }

    // 7. Validate professional role

    if (!allowedRoles.includes(cleanRole)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid professional role.",
      });
    }

    // 8. Validate additional fields

    if (!cleanRegistrationNumber) {
      return res.status(400).json({
        success: false,
        message: "Please enter a professional or institutional registration number.",
      });
    }

    if (
      cleanCountry.length > 100 ||
      cleanInstitution.length > 200 ||
      cleanRegistrationNumber.length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "One or more registration fields are too long.",
      });
    }

    if (
      institution != null && typeof institution !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid institution or registration number.",
      });
    }

    // 9. Validate policy confirmations

    if (
      termsAccepted !== true ||
      privacyAccepted !== true ||
      professionalDeclaration !== true
    ) {
      return res.status(400).json({
        success: false,
        message: "Please accept all required confirmations.",
      });
    }

    // 10. Check duplicate username or email

    const existingUser = await pool.query(
      `SELECT id
       FROM healthcare_professionals
       WHERE LOWER(username) = $1
          OR LOWER(professional_email) = $2
       LIMIT 1`,
      [cleanUsername, cleanEmail]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message:
          "Username or professional email already exists. Please use another.",
      });
    }

    const createAccount = async (db) => {
      const passwordHash = await bcrypt.hash(password, 12);
      return db.query(
      `INSERT INTO healthcare_professionals (
        full_name,
        professional_email,
        username,
        password_hash,
        professional_role,
        hospital_or_organization,
        registration_number,
        country,
        terms_accepted,
        privacy_accepted,
        professional_declaration,
        account_status,
        created_at, email_verified_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, NOW(), CASE WHEN $13::boolean THEN NOW() END
      )
      RETURNING
        id,
        full_name,
        professional_email,
        username,
        professional_role,
        country,
        account_status,
        created_at`,
      [
        cleanName,
        cleanEmail,
        cleanUsername,
        passwordHash,
        cleanRole,
        cleanInstitution,
        cleanRegistrationNumber,
        cleanCountry,
        true,
        true,
        true,
        pilotEnrollment?.status || NEW_REGISTRATION_STATUS,
        !pilotEnrollment,
      ]
    );

    };
    // Organization invitations retain the restricted, unverified enrollment path.
    const result = pilotEnrollment ? await createAccount(pool) : await withVerifiedAddress({
      pool, res, purpose:"register", owner:cleanEmail, email:cleanEmail, body:req.body,
      fields:[cleanUsername,cleanName,cleanRole,cleanCountry,cleanInstitution,cleanRegistrationNumber,password]
    }, createAccount);
    if (res.headersSent) return;

    return res.status(201).json({
      success: true,
      message:
        pilotEnrollment ? "Account activated. Sign in for restricted synthetic access only; no verified clinical privileges." : "Registration successful. Your account is active and you can now log in.",
      user: result.rows[0],
    });

  } catch (error) {
    logSafeError("REGISTRATION ERROR:", error);

    // Handle PostgreSQL unique constraint errors

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "Username or professional email already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Registration failed. Please try again.",
    });
  }
});

// ==========================================
// USER LOGIN
// POST /api/auth/login
// ==========================================

router.post("/login", loginLimiter, strictCsrfProtection, async (req, res) => {  try {
    const { username, password, remember } = req.body || {};

    // 1. Validate input

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Username/email and password are required.",
      });
    }

    if (Buffer.byteLength(password, "utf8") > 72) {
      return res.status(401).json({
        success: false,
        message: "Invalid username/email or password.",
      });
    }

    const loginIdentifier = username.trim().toLowerCase();

    // 2. Find account using username OR email

    const result = await pool.query(
      `SELECT
        id,
        full_name,
        professional_email,
        username,
        password_hash,
        professional_role,
         country,
        registration_number,
        account_status,
        token_version
       FROM healthcare_professionals
       WHERE LOWER(username) = $1
          OR LOWER(professional_email) = $1
       LIMIT 1`,
      [loginIdentifier]
    );

    // 3. Check account existence

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid username/email or password.",
      });
    }

    const user = result.rows[0];

    // 4. Verify password

    const passwordMatch = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid username/email or password.",
      });
    }

    // 5. Check account status

    if (!pilot.canLogin(pilot.config(), user)) return res.status(403).json({success:false,message:"This account is not enrolled in this organization workspace."});
    if (user.account_status !== "active") {
      return res.status(403).json({
        success: false,
        message: getInactiveAccountMessage(user.account_status),
        account_status: user.account_status,
      });
    }

    // 6. Generate JWT token

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is missing from environment variables.");
}

const token = jwt.sign(
  {
    role: user.professional_role,
    tokenVersion: Number(user.token_version || 0),
  },
  process.env.JWT_SECRET,
  {
    subject: String(user.id),
    expiresIn: "8h",
    issuer: "NOACare",
    audience: "NOACare-API",
  }
);

// 7. Successful authentication

const csrfToken = createCsrfToken();

res.cookie(
  getSessionCookieName(),
  token,
  getLoginSessionCookieOptions(remember, Boolean(pilot.config() && pilot.isOwner(pilot.config(), user)))
);

res.cookie(
  getCsrfCookieName(),
  csrfToken,
  getCsrfCookieOptions()
);

res.set("Cache-Control", "no-store");

return res.status(200).json({
  success: true,
  navigationKey: navigationKey(user.id,user.token_version,jwt.decode(token).exp * 1000),
  sessionRemainingMs: Math.max(0, jwt.decode(token).exp * 1000 - Date.now()),
  message: "Login successful. Welcome to NOACare!",
  csrfToken,
  user: {
    id: user.id,
    full_name: user.full_name,
    professional_email: user.professional_email,
    username: user.username,
    professional_role: user.professional_role,
    country: user.country,
    account_status: user.account_status
  }
});

  } catch (error) {
    logSafeError("LOGIN ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Login failed. Please try again.",
    });
  }
});

// Pilot-only password recovery. A verified Super Admin delivers a short-lived
// code out of band. When pilot mode is off, standard time-limited reset tokens apply.
const recoveryLimiter = rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:true,legacyHeaders:false,message:{success:false,message:"Too many recovery attempts. Try again later."}});

router.post("/forgot-password", recoveryLimiter, strictCsrfProtection, async (req, res) => {
  res.set("Cache-Control", "no-store");
  // Keep redemption of already-issued links available until they expire.
  return res.status(410).json({success:false, message:"Open Forgot password on the sign-in page to request a verification code."});
});

router.post("/reset-password", recoveryLimiter, strictCsrfProtection, async (req,res) => {
  res.set("Cache-Control", "no-store");
  const failure = () => res.status(400).json({success:false,message:"Invalid or expired recovery code, or account not eligible. Contact the Super Admin."});
  try {
    const c = pilot.config();
    if (!c) {
      const token = cleanString(req.body?.token);
      const newPassword = req.body?.newPassword;
      if (!/^[0-9a-f]{64}$/i.test(token)) {
        return res.status(400).json({ success: false, message: "A valid password reset token is required." });
      }
      if (!validateNewPassword(newPassword)) {
        return res.status(400).json({ success: false, message: "Password must contain at least 10 characters and at most 72 UTF-8 bytes." });
      }
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const newHash = await bcrypt.hash(newPassword, 12);
      let client;
      try {
        client = await pool.connect();
        await client.query("BEGIN");
        const tokenRow = await client.query(
          `SELECT prt.token_hash, prt.professional_id, hp.account_status
           FROM public.password_reset_tokens prt
           JOIN public.healthcare_professionals hp ON hp.id = prt.professional_id
           WHERE prt.token_hash = $1
             AND prt.used_at IS NULL
             AND prt.expires_at > NOW()
           FOR UPDATE OF prt`,
          [tokenHash]
        );
        if (tokenRow.rowCount !== 1 || tokenRow.rows[0].account_status !== "active") {
          await client.query("ROLLBACK");
          return res.status(400).json({ success: false, message: "Password reset token is invalid, expired, or already used." });
        }
        const proId = tokenRow.rows[0].professional_id;
        await client.query(
          `UPDATE public.password_reset_tokens SET used_at = NOW() WHERE token_hash = $1`,
          [tokenHash]
        );
        await client.query(
          `UPDATE healthcare_professionals
           SET password_hash = $1, token_version = COALESCE(token_version, 0) + 1
           WHERE id = $2 AND account_status = 'active'`,
          [newHash, proId]
        );
        await client.query("COMMIT");
      } catch (dbErr) {
        if (client) await client.query("ROLLBACK").catch(() => {});
        if (dbErr?.code === "42P01") {
          return res.status(503).json({ success: false, message: "Password reset storage migration has not yet been applied." });
        }
        throw dbErr;
      } finally {
        if (client && typeof client.release === "function") client.release();
      }
      res.clearCookie(getSessionCookieName(), getSessionCookieClearOptions());
      res.clearCookie(getCsrfCookieName(), getCsrfCookieClearOptions());
      return res.json({ success: true, message: "Password reset successfully. Previous sessions have been revoked. Please sign in." });
    }
    const {username,code,newPassword} = req.body || {};
    if (typeof username !== "string" || !/^[a-z0-9._-]{4,30}$/.test(username.trim().toLowerCase()) || typeof code !== "string" || code.length !== 111) return failure();
    if (!recovery.validPassword(newPassword)) return res.status(400).json({success:false,message:"Password must contain at least 10 characters and at most 72 UTF-8 bytes."});
    const result = await pool.query(`SELECT id,username,professional_role,registration_number,account_status,password_hash,token_version FROM healthcare_professionals WHERE LOWER(username) = $1 LIMIT 1`,[username.trim().toLowerCase()]);
    const row = result.rows[0];
    if (!row || String(row.id) === c.ownerId || row.account_status !== "active" || !pilot.isParticipant(c,row) || !recovery.valid(c,row,code,process.env.JWT_SECRET)) return failure();
    const newHash = await bcrypt.hash(newPassword,12);
    // Recheck expiration after the password hash operation. CAS prevents concurrent use.
    if (!recovery.valid(c,row,code,process.env.JWT_SECRET)) return failure();
    const eventId = require("node:crypto").randomUUID();
    pilot.appendAudit({eventId,phase:"intent",action:"participant-password-reset",participant:String(row.id)});
    const changed = await pool.query(`UPDATE healthcare_professionals SET password_hash=$1,token_version=COALESCE(token_version,0)+1 WHERE id=$2 AND password_hash=$3 AND COALESCE(token_version,0)=$4 AND account_status='active' AND professional_role='healthcare_trainee' AND registration_number=$5 RETURNING id`,[newHash,row.id,row.password_hash,Number(row.token_version??0),row.registration_number]);
    if (changed.rowCount !== 1) return failure();
    try { pilot.appendAudit({eventId,phase:"committed",action:"participant-password-reset",participant:String(row.id)}); } catch (error) { logSafeError("PILOT RECOVERY AUDIT ERROR",error); }
    res.clearCookie(getSessionCookieName(),getSessionCookieClearOptions());
    res.clearCookie(getCsrfCookieName(),getCsrfCookieClearOptions());
    return res.json({success:true,message:"Password reset. Previous sessions have been revoked. Sign in with your new password."});
  } catch(error) { logSafeError("PILOT RECOVERY ERROR",error); return res.status(503).json({success:false,message:"Password recovery is temporarily unavailable."}); }
});

// ==========================================
// SECURE AUTOMATIC EMAIL OTP PASSWORD RECOVERY
// ==========================================

const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many verification code requests. Please try again later." },
});

const otpAccountRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const emailKey = cleanString(req.body?.email || "").toLowerCase();
    return emailKey ? `otp-req-email:${emailKey}` : `otp-req-ip:${rateLimit.ipKeyGenerator(req.ip || "")}`;
  },
  message: { success: false, message: "Too many verification code requests for this email. Please wait before trying again." },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many verification attempts. Please wait before trying again." },
});

router.post(
  "/password-reset/request-otp",
  otpRequestLimiter,
  otpAccountRequestLimiter,
  strictCsrfProtection,
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    const genericAccepted = () =>
      res.status(202).json({
        success: true,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
        resendCooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
        message: "If an active eligible account matches that email address, check your inbox for a 6-digit verification code.",
      });

    try {
      if (pilot.config()) {
        return res.status(400).json({
          success: false,
          pilotMode: true,
          message: "Self-service email OTP reset is disabled during pilot evaluation. Contact your Super Admin for an authorization recovery code.",
        });
      }

      const email = cleanString(req.body?.email).toLowerCase();
      if (!email || email.length > 255 || !isValidEmail(email)) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid registered professional email address.",
        });
      }

      if (!process.env.JWT_SECRET) {
        return res.status(503).json({
          success: false,
          message: "Password recovery service is temporarily unavailable.",
        });
      }

      const found = await pool.query(
        `SELECT id, full_name, professional_email, account_status
         FROM healthcare_professionals
         WHERE LOWER(professional_email) = $1
           AND account_status = 'active'
         LIMIT 1`,
        [email]
      );
      if (found.rowCount !== 1) {
        return genericAccepted();
      }
      const account = found.rows[0];

      // Enforce 60-second resend cooldown per account without revealing account existence
      try {
        const recent = await pool.query(
          `SELECT created_at
           FROM public.password_reset_otp_challenges
           WHERE professional_id = $1
             AND purpose = $2
           ORDER BY created_at DESC
           LIMIT 1`,
          [account.id, PURPOSE_PASSWORD_RECOVERY]
        );
        if (recent.rowCount === 1) {
          const elapsedMs = Date.now() - new Date(recent.rows[0].created_at).getTime();
          if (elapsedMs < RESEND_COOLDOWN_MS) {
            return genericAccepted();
          }
        }
      } catch (dbErr) {
        if (dbErr?.code === "42P01") {
          return res.status(503).json({
            success: false,
            message: "Password recovery OTP migration (003) has not been applied on this server yet.",
          });
        }
        throw dbErr;
      }

      const challengeId = crypto.randomUUID();
      const otp = generateSixDigitOtp();
      const otpHash = hashOtp(otp, challengeId, account.id, process.env.JWT_SECRET);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS);

      let client;
      try {
        client = await pool.connect();
        await client.query("BEGIN");
        const locked = await client.query("SELECT id FROM healthcare_professionals WHERE id=$1 AND lower(professional_email)=$2 AND account_status='active' FOR UPDATE",[account.id,email]);
        if (!locked.rowCount) {
          // Serialize concurrent resends for the same account before replacing a code.
        const recentLocked = await client.query(
          `SELECT 1 FROM public.password_reset_otp_challenges
           WHERE professional_id=$1 AND purpose=$2
             AND created_at > clock_timestamp() - $3::integer * interval '1 millisecond' LIMIT 1`,
          [account.id, PURPOSE_PASSWORD_RECOVERY, RESEND_COOLDOWN_MS]
        );
        if (recentLocked.rowCount) {
          await client.query("ROLLBACK");
          return genericAccepted();
        }
        await client.query("ROLLBACK");
          return genericAccepted();
        }
        await client.query(
          `UPDATE public.password_reset_otp_challenges
           SET consumed_at = NOW()
           WHERE professional_id = $1
             AND purpose = $2
             AND consumed_at IS NULL`,
          [account.id, PURPOSE_PASSWORD_RECOVERY]
        );
        await client.query(
          `INSERT INTO public.password_reset_otp_challenges
             (id, professional_id, email_snapshot, purpose, otp_hash, attempt_count, max_attempts, expires_at)
           VALUES ($1, $2, $3, $4, $5, 0, $6, $7)`,
          [challengeId, account.id, email, PURPOSE_PASSWORD_RECOVERY, otpHash, MAX_OTP_ATTEMPTS, expiresAt]
        );
        await client.query("COMMIT");
      } catch (dbErr) {
        if (client) await client.query("ROLLBACK").catch(() => {});
        if (dbErr?.code === "42P01") {
          return res.status(503).json({
            success: false,
            message: "Password recovery OTP migration (003) has not been applied on this server yet.",
          });
        }
        throw dbErr;
      } finally {
        if (client && typeof client.release === "function") client.release();
      }

      const mailResult = await sendPasswordRecoveryOtpEmail({
        to: account.professional_email,
        fullName: account.full_name,
        otp,
        idempotencyKey: challengeId,
        env: process.env,
      });

      if (!mailResult.ok) {
        // Invalidate the challenge that could not be delivered
        await pool
          .query(
            `UPDATE public.password_reset_otp_challenges SET consumed_at = NOW() WHERE id = $1`,
            [challengeId]
          )
          .catch(() => {});
        logSafeError("OTP EMAIL DISPATCH FAILED:", new Error(mailResult.status));
      }

      return genericAccepted();
    } catch (error) {
      logSafeError("REQUEST OTP ERROR:", error);
      return res.status(503).json({
        success: false,
        message: "Password recovery service is temporarily unavailable.",
      });
    }
  }
);

router.post(
  "/password-reset/verify-otp",
  otpVerifyLimiter,
  strictCsrfProtection,
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    const genericInvalid = (message = "Invalid or expired verification code. Request a new code if needed.") =>
      res.status(400).json({ success: false, message });

    try {
      if (pilot.config()) {
        return res.status(400).json({
          success: false,
          pilotMode: true,
          message: "Self-service email OTP reset is disabled during pilot evaluation.",
        });
      }

      const email = cleanString(req.body?.email).toLowerCase();
      const otp = cleanString(req.body?.otp);
      if (!email || email.length > 255 || !isValidEmail(email) || !OTP_RE.test(otp)) {
        return genericInvalid("Enter your registered email address and the 6-digit verification code.");
      }
      if (!process.env.JWT_SECRET) {
        return res.status(503).json({ success: false, message: "Password recovery service is temporarily unavailable." });
      }

      let client;
      let outcome = null;
      try {
        client = await pool.connect();
        await client.query("BEGIN");
        const found = await client.query(
          `SELECT c.id, c.professional_id, c.otp_hash, c.attempt_count, c.max_attempts,
                  c.expires_at, c.verified_at, c.consumed_at, hp.account_status
           FROM public.password_reset_otp_challenges c
           JOIN public.healthcare_professionals hp ON hp.id = c.professional_id
           WHERE LOWER(c.email_snapshot) = $1 AND LOWER(hp.professional_email) = LOWER(c.email_snapshot)
             AND c.purpose = $2
             AND c.consumed_at IS NULL
             AND c.verified_at IS NULL
           ORDER BY c.created_at DESC
           LIMIT 1
           FOR UPDATE OF c`,
          [email, PURPOSE_PASSWORD_RECOVERY]
        );
        if (found.rowCount !== 1) {
          await client.query("ROLLBACK");
          return genericInvalid();
        }
        const row = found.rows[0];
        if (row.account_status !== "active" || new Date(row.expires_at).getTime() <= Date.now()) {
          await client.query(
            `UPDATE public.password_reset_otp_challenges SET consumed_at = NOW() WHERE id = $1`,
            [row.id]
          );
          await client.query("COMMIT");
          return genericInvalid("Verification code has expired. Please request a new code.");
        }
        if (Number(row.attempt_count) >= Number(row.max_attempts)) {
          await client.query(
            `UPDATE public.password_reset_otp_challenges SET consumed_at = NOW() WHERE id = $1`,
            [row.id]
          );
          await client.query("COMMIT");
          return genericInvalid("Maximum verification attempts exceeded. Please request a new code.");
        }

        const expectedHash = hashOtp(otp, row.id, row.professional_id, process.env.JWT_SECRET);
        if (!constantTimeHexEqual(expectedHash, row.otp_hash)) {
          const nextAttempts = Number(row.attempt_count) + 1;
          const lockedOut = nextAttempts >= Number(row.max_attempts);
          await client.query(
            `UPDATE public.password_reset_otp_challenges
             SET attempt_count = $1,
                 consumed_at = CASE WHEN $2 THEN NOW() ELSE consumed_at END
             WHERE id = $3`,
            [nextAttempts, lockedOut, row.id]
          );
          await client.query("COMMIT");
          return genericInvalid(
            lockedOut
              ? "Maximum verification attempts exceeded. Please request a new code."
              : "Invalid verification code. Please check your email and try again."
          );
        }

        const rawResetAuth = generateResetAuthorization();
        const resetTokenHash = hashResetAuthorization(rawResetAuth);
        const resetExpiresAt = new Date(Date.now() + RESET_AUTH_TTL_MS);

        await client.query(
          `UPDATE public.password_reset_otp_challenges
           SET verified_at = NOW(),
               reset_token_hash = $1,
               reset_expires_at = $2
           WHERE id = $3 AND consumed_at IS NULL AND verified_at IS NULL`,
          [resetTokenHash, resetExpiresAt, row.id]
        );
        await client.query("COMMIT");
        outcome = {
          resetAuthorization: rawResetAuth,
          expiresInSeconds: Math.floor(RESET_AUTH_TTL_MS / 1000),
        };
      } catch (dbErr) {
        if (client) await client.query("ROLLBACK").catch(() => {});
        if (dbErr?.code === "42P01") {
          return res.status(503).json({
            success: false,
            message: "Password recovery OTP migration (003) has not been applied on this server yet.",
          });
        }
        throw dbErr;
      } finally {
        if (client && typeof client.release === "function") client.release();
      }

      return res.status(200).json({
        success: true,
        resetAuthorization: outcome.resetAuthorization,
        expiresInSeconds: outcome.expiresInSeconds,
        message: "Verification code confirmed. Create your new password.",
      });
    } catch (error) {
      logSafeError("VERIFY OTP ERROR:", error);
      return res.status(503).json({
        success: false,
        message: "Unable to verify code right now. Please try again.",
      });
    }
  }
);

router.post(
  "/password-reset/confirm",
  otpVerifyLimiter,
  strictCsrfProtection,
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      if (pilot.config()) {
        return res.status(400).json({
          success: false,
          pilotMode: true,
          message: "Self-service email OTP reset is disabled during pilot evaluation.",
        });
      }

      const resetAuthorization = cleanString(req.body?.resetAuthorization);
      const newPassword = req.body?.newPassword;
      const confirmPassword = req.body?.confirmPassword;

      if (!RESET_AUTH_RE.test(resetAuthorization)) {
        return res.status(400).json({
          success: false,
          message: "Password reset authorization is missing or invalid. Verify a new code.",
        });
      }
      if (!validateNewPassword(newPassword)) {
        return res.status(400).json({
          success: false,
          message: "New password must contain at least 10 characters and at most 72 UTF-8 bytes.",
        });
      }
      if (confirmPassword !== undefined && newPassword !== confirmPassword) {
        return res.status(400).json({
          success: false,
          message: "New password and confirmation do not match.",
        });
      }

      const resetTokenHash = hashResetAuthorization(resetAuthorization);
      const newHash = await bcrypt.hash(newPassword, 12);

      let client;
      let notifiedAccount = null;
      try {
        client = await pool.connect();
        await client.query("BEGIN");
        const found = await client.query(
          `SELECT c.id, c.professional_id, hp.account_status, hp.professional_email, hp.full_name
           FROM public.password_reset_otp_challenges c
           JOIN public.healthcare_professionals hp ON hp.id = c.professional_id
           WHERE c.reset_token_hash = $1 AND LOWER(hp.professional_email) = LOWER(c.email_snapshot)
             AND c.purpose = $2
             AND c.verified_at IS NOT NULL
             AND c.consumed_at IS NULL
             AND c.reset_expires_at > NOW()
           FOR UPDATE OF c`,
          [resetTokenHash, PURPOSE_PASSWORD_RECOVERY]
        );
        if (found.rowCount !== 1 || found.rows[0].account_status !== "active") {
          await client.query("ROLLBACK");
          return res.status(400).json({
            success: false,
            message: "Password reset authorization has expired or was already used. Please request a new code.",
          });
        }

        const proId = found.rows[0].professional_id;
        notifiedAccount = {
          email: found.rows[0].professional_email,
          fullName: found.rows[0].full_name,
        };
        await client.query(
          `UPDATE public.password_reset_otp_challenges
           SET consumed_at = NOW()
           WHERE professional_id = $1
             AND purpose = $2
             AND consumed_at IS NULL`,
          [proId, PURPOSE_PASSWORD_RECOVERY]
        );
        await client.query(
          `UPDATE public.password_reset_tokens SET used_at = NOW() WHERE professional_id = $1 AND used_at IS NULL`,
          [proId]
        );
        await client.query(
          `UPDATE healthcare_professionals
           SET password_hash = $1,
               token_version = COALESCE(token_version, 0) + 1
           WHERE id = $2 AND account_status = 'active'`,
          [newHash, proId]
        );
        await client.query("COMMIT");
      } catch (dbErr) {
        if (client) await client.query("ROLLBACK").catch(() => {});
        if (dbErr?.code === "42P01") {
          return res.status(503).json({
            success: false,
            message: "Password recovery OTP migration (003) has not been applied on this server yet.",
          });
        }
        throw dbErr;
      } finally {
        if (client && typeof client.release === "function") client.release();
      }

      res.clearCookie(getSessionCookieName(), getSessionCookieClearOptions());
      res.clearCookie(getCsrfCookieName(), getCsrfCookieClearOptions());
      if (notifiedAccount?.email) {
        void sendPasswordChangedNotificationEmail({
          to: notifiedAccount.email,
          fullName: notifiedAccount.fullName,
          method: "email OTP password recovery",
          env: process.env,
        }).catch(() => {});
      }
      return res.status(200).json({
        success: true,
        message: "Password reset successfully. Previous sessions have been revoked. Please sign in with your new password.",
      });
    } catch (error) {
      logSafeError("CONFIRM OTP RESET ERROR:", error);
      return res.status(503).json({
        success: false,
        message: "Unable to reset password right now. Please try again.",
      });
    }
  }
);

// ==========================================
// SETTINGS: FULL SAFE PROFILE, PREFERENCES, PASSWORD & SESSION MANAGEMENT
// ==========================================

const settingsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many account settings requests. Please try again shortly." },
});

router.get("/profile", authMiddleware, async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    let row = null;
    try {
      const fullRes = await pool.query(
        `SELECT id, full_name, professional_email, username, professional_role,
                hospital_or_organization, registration_number, country, account_status,
                created_at, clinical_preferences, theme_preference
         FROM healthcare_professionals
         WHERE id = $1 AND account_status = 'active'
         LIMIT 1`,
        [req.user.id]
      );
      if (fullRes.rowCount !== 1) {
        return res.status(401).json({ success: false, message: "Session is no longer active." });
      }
      row = fullRes.rows[0];
    } catch (err) {
      if (err?.code !== "42703") throw err;
      const baseRes = await pool.query(
        `SELECT id, full_name, professional_email, username, professional_role,
                hospital_or_organization, registration_number, country, account_status, created_at
         FROM healthcare_professionals
         WHERE id = $1 AND account_status = 'active'
         LIMIT 1`,
        [req.user.id]
      );
      if (baseRes.rowCount !== 1) {
        return res.status(401).json({ success: false, message: "Session is no longer active." });
      }
      row = {
        ...baseRes.rows[0],
        clinical_preferences: { ...DEFAULT_CLINICAL_UNIT_PREFERENCES },
        theme_preference: "system",
      };
    }
    return res.status(200).json({
      success: true,
      user: {
        id: row.id,
        full_name: row.full_name,
        professional_email: row.professional_email,
        username: row.username,
        professional_role: row.professional_role,
        hospital_or_organization: row.hospital_or_organization || "",
        registration_number: row.registration_number || "",
        country: row.country,
        account_status: row.account_status,
        created_at: row.created_at,
        clinical_preferences: row.clinical_preferences || { ...DEFAULT_CLINICAL_UNIT_PREFERENCES },
        theme_preference: row.theme_preference || "system",
      },
    });
  } catch (error) {
    logSafeError("GET PROFILE ERROR:", error);
    return res.status(503).json({ success: false, message: "Unable to load profile." });
  }
});

async function handleProfileUpdate(req, res) {
  res.set("Cache-Control", "no-store");
  try {
    const body = req.body || {};
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ success: false, message: "Invalid profile payload." });
    }

    // Never permit self-elevation or modifying verification/account status.
    const forbiddenFields = ["account_status", "accountStatus", "isAdmin", "admin", "verified", "token_version", "id", "role"];
    if (forbiddenFields.some((f) => Object.hasOwn(body, f))) {
      return res.status(403).json({
        success: false,
        message: "Verification status, account status, and administrative privileges cannot be modified from user settings.",
      });
    }

    const currentRes = await pool.query(
      `SELECT id, full_name, professional_email, username, professional_role,
              hospital_or_organization, registration_number, country, account_status, password_hash, token_version
       FROM healthcare_professionals
       WHERE id = $1 AND account_status = 'active'
       LIMIT 1`,
      [req.user.id]
    );
    if (currentRes.rowCount !== 1) {
      return res.status(401).json({ success: false, message: "Your account session is no longer active." });
    }
    const existing = currentRes.rows[0];
    if (Number(existing.token_version || 0) !== Number(req.user.tokenVersion)) {
      return res.status(401).json({success:false,message:"Your session has changed. Sign in again."});
    }

    const fullName = Object.hasOwn(body, "full_name") ? cleanString(body.full_name) : existing.full_name;
    const professionalEmail = Object.hasOwn(body, "professional_email") ? cleanString(body.professional_email).toLowerCase() : existing.professional_email;
    const username = Object.hasOwn(body, "username") ? cleanString(body.username).toLowerCase() : existing.username;
    const professionalRole = Object.hasOwn(body, "professional_role") ? cleanString(body.professional_role) : existing.professional_role;
    const registrationNumber = Object.hasOwn(body, "registration_number") ? cleanString(body.registration_number) : existing.registration_number;
    const hospitalOrOrganization = Object.hasOwn(body, "hospital_or_organization")
      ? cleanString(body.hospital_or_organization)
      : (existing.hospital_or_organization || "");
    const country = Object.hasOwn(body, "country") ? cleanString(body.country) : existing.country;

    if (!fullName || fullName.length > 120) {
      return res.status(400).json({ success: false, message: "Full name is required (maximum 120 characters)." });
    }
    if (!professionalEmail || professionalEmail.length > 255 || !isValidEmail(professionalEmail)) {
      return res.status(400).json({ success: false, message: "Enter a valid professional email address." });
    }
    if (!/^[a-z0-9._-]{4,30}$/.test(username)) {
      return res.status(400).json({ success: false, message: "Username must be 4–30 lowercase letters, numbers, '.', '_' or '-'." });
    }
    if (!allowedRoles.includes(professionalRole)) {
      return res.status(400).json({ success: false, message: "Select a valid healthcare professional role." });
    }
    if (!registrationNumber || registrationNumber.length > 100) {
      return res.status(400).json({ success: false, message: "Professional registration number is required (maximum 100 characters)." });
    }
    if (hospitalOrOrganization.length > 200) {
      return res.status(400).json({ success: false, message: "Institution must not exceed 200 characters." });
    }
    if (!country || country.length > 100) {
      return res.status(400).json({ success: false, message: "Country is required (maximum 100 characters)." });
    }

    const sensitiveChanged =
      professionalEmail !== String(existing.professional_email).toLowerCase() ||
      username !== String(existing.username).toLowerCase() ||
      registrationNumber !== String(existing.registration_number || "") ||
      professionalRole !== existing.professional_role;

    if (sensitiveChanged) {
      const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
      if (!currentPassword) {
        return res.status(400).json({
          success: false,
          code: "CURRENT_PASSWORD_REQUIRED",
          message: "Enter your current password to confirm changes to email, username, role, or registration number.",
        });
      }
      const passwordOk = await bcrypt.compare(currentPassword, existing.password_hash);
      if (!passwordOk) {
        return res.status(403).json({ success: false, message: "Current password verification failed." });
      }
    }

    const emailChanged = professionalEmail !== existing.professional_email.toLowerCase();
    if (pilot.config() && (emailChanged || professionalRole !== existing.professional_role ||
        registrationNumber !== existing.registration_number)) {
      return res.status(403).json({success:false,message:"Organization-managed credentials cannot be changed here."});
    }
    if (emailChanged) {
      const conflict = await pool.query("SELECT 1 FROM healthcare_professionals WHERE lower(professional_email)=$1 AND id<>$2",[professionalEmail,req.user.id]);
      if (conflict.rowCount) return res.status(409).json({success:false,message:"This email address is unavailable."});
    }
    const save = async (db) => {
      const result = await db.query(
        `UPDATE healthcare_professionals SET full_name=$1, professional_email=$2, username=$3,
          professional_role=$4, registration_number=$5, hospital_or_organization=$6, country=$7,
          email_verified_at=CASE WHEN $8 THEN now() ELSE email_verified_at END,
          token_version=COALESCE(token_version,0)+CASE WHEN $8 THEN 1 ELSE 0 END
         WHERE id=$9 AND account_status='active' AND professional_email=$10
           AND password_hash=$11 AND COALESCE(token_version,0)=$12
         RETURNING id, full_name, professional_email, username, professional_role,
              hospital_or_organization, registration_number, country, account_status, created_at`,
        [fullName,professionalEmail,username,professionalRole,registrationNumber,hospitalOrOrganization || "Not specified",
         country,emailChanged,req.user.id,existing.professional_email,existing.password_hash,Number(existing.token_version || 0)]);
      if (result.rowCount !== 1) throw Object.assign(new Error("Concurrent profile change"),{code:"PROFILE_CONFLICT"});
      if (emailChanged) {
        await db.query("UPDATE public.password_reset_tokens SET used_at=now() WHERE professional_id=$1 AND used_at IS NULL",[req.user.id]);
        await db.query("UPDATE public.password_reset_otp_challenges SET consumed_at=now() WHERE professional_id=$1 AND consumed_at IS NULL",[req.user.id]);
      }
      return result;
    };
    const updated = emailChanged ? await withVerifiedAddress({
      pool,res,purpose:"email_change",owner:String(req.user.id),email:professionalEmail,body,
      fields:[existing.professional_email,existing.token_version,fullName,username,professionalRole,registrationNumber,hospitalOrOrganization,country]
    },save) : await save(pool);
    if (res.headersSent) return;
    if (emailChanged) {
      res.clearCookie(getSessionCookieName(),getSessionCookieClearOptions());
      res.clearCookie(getCsrfCookieName(),getCsrfCookieClearOptions());
      void sendTransactionalEmail({to:existing.professional_email,subject:"NOACare account email changed",
        text:"Your account email was changed. All sessions were revoked. If you did not authorize this, contact noacareissue@gmail.com immediately."})
        .then(r=>{if (!r.ok) logSafeError("EMAIL CHANGE NOTICE FAILED",new Error(r.status));})
        .catch(err=>logSafeError("EMAIL CHANGE NOTICE FAILED",err));
      return res.json({success:true,reauthenticate:true,message:"Email verified. Sign in again with your new email."});
    }
    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      user: updated.rows[0],
    });
  } catch (error) {
    if (error?.code === "23505") {
      return res.status(409).json({ success: false, message: "Username or professional email is already registered to another account." });
    }
    if (error.code === "PROFILE_CONFLICT") return res.status(409).json({success:false,message:"Your account changed. Refresh before editing again."});
    logSafeError("UPDATE PROFILE ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to update profile right now." });
  }
}

router.post("/profile", settingsLimiter, authMiddleware, cookieCsrfProtection, handleProfileUpdate);
if (typeof router.patch === "function") {
  router.patch("/profile", settingsLimiter, authMiddleware, cookieCsrfProtection, handleProfileUpdate);
}

router.get("/preferences", authMiddleware, async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const result = await pool.query(
      `SELECT clinical_preferences, theme_preference
       FROM healthcare_professionals
       WHERE id = $1 AND account_status = 'active'
       LIMIT 1`,
      [req.user.id]
    );
    if (result.rowCount !== 1) {
      return res.status(401).json({ success: false, message: "Session is no longer active." });
    }
    return res.status(200).json({
      success: true,
      clinical_preferences: result.rows[0].clinical_preferences || { ...DEFAULT_CLINICAL_UNIT_PREFERENCES },
      theme_preference: result.rows[0].theme_preference || "system",
    });
  } catch (error) {
    if (error?.code === "42703") {
      return res.status(200).json({
        success: true,
        migrationPending: true,
        clinical_preferences: { ...DEFAULT_CLINICAL_UNIT_PREFERENCES },
        theme_preference: "system",
      });
    }
    logSafeError("GET PREFERENCES ERROR:", error);
    return res.status(503).json({ success: false, message: "Unable to load preferences." });
  }
});

async function handlePreferencesUpdate(req, res) {
  res.set("Cache-Control", "no-store");
  try {
    const body = req.body || {};
    const hasClinicalPayload =
      Object.hasOwn(body, "clinical_preferences") ||
      Object.hasOwn(body, "weightUnit") ||
      Object.hasOwn(body, "heightUnit") ||
      Object.hasOwn(body, "creatinineUnit");
    const hasThemePayload =
      Object.hasOwn(body, "theme_preference") || Object.hasOwn(body, "theme");

    if (!hasClinicalPayload && !hasThemePayload) {
      return res.status(400).json({ success: false, message: "Provide clinical preferences or theme preference to update." });
    }

    const sets = [];
    const values = [];

    if (hasClinicalPayload) {
      const prefCheck = normalizeClinicalPreferencesInput(body.clinical_preferences ?? body);
      if (!prefCheck.valid) {
        return res.status(400).json({ success: false, message: prefCheck.message });
      }
      values.push(JSON.stringify(prefCheck.preferences));
      sets.push(`clinical_preferences = $${values.length}::jsonb`);
    }

    if (hasThemePayload) {
      const theme = cleanString(body.theme_preference || body.theme || "").toLowerCase();
      if (!SUPPORTED_THEME_PREFERENCES.has(theme)) {
        return res.status(400).json({ success: false, message: "Theme must be light, dark, or system." });
      }
      values.push(theme);
      sets.push(`theme_preference = $${values.length}`);
    }

    values.push(req.user.id);
    const updated = await pool.query(
      `UPDATE healthcare_professionals
       SET ${sets.join(", ")}
       WHERE id = $${values.length} AND account_status = 'active'
       RETURNING clinical_preferences, theme_preference`,
      values
    );
    if (updated.rowCount !== 1) {
      return res.status(401).json({ success: false, message: "Session is no longer active." });
    }
    return res.status(200).json({
      success: true,
      message: hasClinicalPayload && hasThemePayload
        ? "Preferences saved."
        : hasClinicalPayload
          ? "Clinical measurement preferences saved."
          : "Appearance preference saved.",
      clinical_preferences: updated.rows[0].clinical_preferences,
      theme_preference: updated.rows[0].theme_preference,
    });
  } catch (error) {
    if (error?.code === "42703") {
      return res.status(503).json({
        success: false,
        message: "Database preferences column migration (002) has not been applied on this server yet.",
      });
    }
    logSafeError("UPDATE PREFERENCES ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to save preferences." });
  }
}

router.post("/preferences", settingsLimiter, authMiddleware, cookieCsrfProtection, handlePreferencesUpdate);
if (typeof router.put === "function") {
  router.put("/preferences", settingsLimiter, authMiddleware, cookieCsrfProtection, handlePreferencesUpdate);
}

router.post("/change-password", settingsLimiter, authMiddleware, cookieCsrfProtection, async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== "string" || !currentPassword) {
      return res.status(400).json({ success: false, message: "Enter your current password." });
    }
    if (!validateNewPassword(newPassword)) {
      return res.status(400).json({
        success: false,
        message: "New password must contain at least 10 characters and at most 72 UTF-8 bytes.",
      });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from your current password.",
      });
    }

    const found = await pool.query(
      `SELECT id, full_name, professional_email, professional_role, password_hash, token_version, account_status
       FROM healthcare_professionals
       WHERE id = $1 AND account_status = 'active'
       LIMIT 1`,
      [req.user.id]
    );
    if (found.rowCount !== 1) {
      return res.status(401).json({ success: false, message: "Session is no longer active." });
    }
    const row = found.rows[0];
    const ok = await bcrypt.compare(currentPassword, row.password_hash);
    if (!ok) {
      return res.status(403).json({ success: false, message: "Current password is incorrect." });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    const changed = await pool.query(
      `UPDATE healthcare_professionals
       SET password_hash = $1,
           token_version = COALESCE(token_version, 0) + 1
       WHERE id = $2 AND account_status = 'active' AND password_hash = $3
       RETURNING id, token_version`,
      [newHash, row.id, row.password_hash]
    );
    if (changed.rowCount !== 1) {
      return res.status(409).json({ success: false, message: "Password could not be updated due to concurrent session changes." });
    }

    const nextVersion = Number(changed.rows[0].token_version);
    const nextToken = jwt.sign(
      { role: row.professional_role, tokenVersion: nextVersion },
      process.env.JWT_SECRET,
      {
        subject: String(row.id),
        expiresIn: "8h",
        issuer: "NOACare",
        audience: "NOACare-API",
      }
    );
    res.cookie(getSessionCookieName(), nextToken, getLoginSessionCookieOptions(false));
    res.set("Cache-Control", "no-store");
    const nextCsrf = createCsrfToken();
    res.cookie(getCsrfCookieName(), nextCsrf, getCsrfCookieOptions());

    if (row.professional_email) {
      void sendPasswordChangedNotificationEmail({
        to: row.professional_email,
        fullName: row.full_name,
        method: "account settings password change",
        env: process.env,
      }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      csrfToken: nextCsrf,
      navigationKey: navigationKey(row.id,nextVersion,jwt.decode(nextToken).exp * 1000),
      sessionRemainingMs: Math.max(0, jwt.decode(nextToken).exp * 1000 - Date.now()),
      message: "Password changed successfully. All other active sessions have been revoked.",
    });
  } catch (error) {
    logSafeError("CHANGE PASSWORD ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to change password right now." });
  }
});

router.post("/logout-all", settingsLimiter, authMiddleware, cookieCsrfProtection, async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const result = await pool.query(
      `UPDATE healthcare_professionals
       SET token_version = COALESCE(token_version, 0) + 1
       WHERE id = $1 AND account_status = 'active'
       RETURNING id`,
      [req.user.id]
    );
    if (result.rowCount !== 1) {
      return res.status(401).json({ success: false, message: "Session is no longer active." });
    }
    res.clearCookie(getSessionCookieName(), getSessionCookieClearOptions());
    res.clearCookie(getCsrfCookieName(), getCsrfCookieClearOptions());
    res.clearCookie(getAdminMfaCookieName(), getAdminMfaCookieClearOptions());
    return res.status(200).json({
      success: true,
      message: "Signed out from all devices. All active sessions have been revoked.",
    });
  } catch (error) {
    logSafeError("LOGOUT ALL ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to revoke all sessions." });
  }
});

// ==========================================
// EXPORT ROUTER
// ==========================================


// ==========================================
// USER LOGOUT / TOKEN REVOCATION
// POST /api/auth/logout
// Increments the account token version, invalidating all existing JWTs.
// ==========================================

router.post("/logout", authMiddleware, cookieCsrfProtection, async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE healthcare_professionals
       SET token_version = token_version + 1
       WHERE id = $1 AND account_status = 'active'
       RETURNING id`,
      [req.user.id]
    );

    if (result.rowCount !== 1) {
      return res.status(401).json({
        success: false,
        message: "Your session is no longer active. Please log in again.",
      });
    }

    res.clearCookie(
      getSessionCookieName(),
      getSessionCookieClearOptions()
    );

    res.clearCookie(
      getCsrfCookieName(),
      getCsrfCookieClearOptions()
    );

    res.clearCookie(
      getAdminMfaCookieName(),
      getAdminMfaCookieClearOptions()
    );

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      success: true,
      message: "Logout successful. Previous sessions have been revoked."
    });
  } catch (error) {
    logSafeError("LOGOUT ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Logout failed. Please try again.",
    });
  }
});

module.exports = router;
