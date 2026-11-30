
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");

const router = express.Router();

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
// USER REGISTRATION
// POST /api/auth/register
// ==========================================

router.post("/register", async (req, res) => {
  try {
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
      !professionRole ||
      !country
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
      typeof professionRole !== "string" ||
      typeof country !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration information.",
      });
    }

    const cleanName = cleanString(fullName);
    const cleanEmail = cleanString(professionalEmail).toLowerCase();
    const cleanUsername = cleanString(username).toLowerCase();
    const cleanRole = cleanString(professionRole).toLowerCase();
    const cleanCountry = cleanString(country);

    const cleanInstitution =
      cleanString(institution) || "Independent Practitioner";

    const cleanRegistrationNumber =
      cleanString(registrationNumber) || null;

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

    if (
      cleanCountry.length > 100 ||
      cleanInstitution.length > 200 ||
      (cleanRegistrationNumber &&
        cleanRegistrationNumber.length > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: "One or more registration fields are too long.",
      });
    }

    if (
      (institution != null && typeof institution !== "string") ||
      (registrationNumber != null &&
        typeof registrationNumber !== "string")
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

    // 12. Register user with automatic activation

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
        "active",
      ]
    );

    // 13. Registration successful

    return res.status(201).json({
      success: true,
      message:
        "Registration successful! Your NOACare account is now active. You can log in.",
      user: result.rows[0],
    });

  } catch (error) {
    console.error("REGISTRATION ERROR:", error.message);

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

router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};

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
        account_status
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

    if (user.account_status !== "active") {
      return res.status(403).json({
        success: false,
        message:
          user.account_status === "suspended" ||
          user.account_status === "disabled"
            ? "Your account has been suspended or disabled."
            : "Your account is not active. Please contact support.",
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

return res.status(200).json({
  success: true,
  message: "Login successful. Welcome to NOACare!",
  token,
  user: {
  id: user.id,
  full_name: user.full_name,
  professional_email: user.professional_email,
  username: user.username,
  professional_role: user.professional_role,
  country: user.country,
  account_status: user.account_status,
},
});;

  } catch (error) {
    console.error("LOGIN ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Login failed. Please try again.",
    });
  }
});

// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;
