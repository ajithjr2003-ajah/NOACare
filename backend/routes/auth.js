const { logSafeError } = require("../security/safeLogger");

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const pool = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");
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

router.post("/register", registerLimiter, strictCsrfProtection, async (req, res) => {  try {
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

    // 1. Validate required fields

    if (
      !fullName ||
      !professionalEmail ||
      !username ||
      !password ||
      (!pilotConfig && (!professionRole || !registrationNumber || !country))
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
      (!pilotConfig && (typeof professionRole !== "string" || typeof registrationNumber !== "string" || typeof country !== "string"))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration information.",
      });
    }

    const cleanName = cleanString(fullName);
    const cleanEmail = cleanString(professionalEmail).toLowerCase();
    const cleanUsername = cleanString(username).toLowerCase();
    const cleanRole = pilotEnrollment?.role || cleanString(professionRole).toLowerCase();
    const cleanCountry = pilotEnrollment?.country || cleanString(country);

    const cleanInstitution =
      pilotEnrollment?.institution || cleanString(institution) || "Independent Practitioner";

    const cleanRegistrationNumber = pilotEnrollment?.registrationNumber || cleanString(registrationNumber);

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

    // 11. Hash password

    const passwordHash = await bcrypt.hash(password, 12);

    // 12. Register as pending until professional credentials are verified

    const result = await pool.query(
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
        created_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, NOW()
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
      ]
    );

    // 13. Registration successful

    return res.status(201).json({
      success: true,
      message:
        pilotEnrollment ? "Account activated. Sign in for restricted synthetic access only; no verified clinical privileges." : "Registration received. Your account is pending professional verification. You will be able to log in after approval.",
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
// code out of band. No account lookup or code issuance is public.
const recoveryLimiter = rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:true,legacyHeaders:false,message:{success:false,message:"Too many recovery attempts. Try again later."}});
router.post("/reset-password", recoveryLimiter, strictCsrfProtection, async (req,res) => {
  res.set("Cache-Control", "no-store");
  const failure = () => res.status(400).json({success:false,message:"Invalid or expired recovery code, or account not eligible. Contact the Super Admin."});
  try {
    const c = pilot.config();
    if (!c) return res.status(404).json({success:false,message:"Account recovery is not enabled."});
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
