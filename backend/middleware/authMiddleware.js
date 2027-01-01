"use strict";

const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const pilot = require("../pilotAdmin/policy.cjs");
const { normalizePositivePgBigIntId } = require("../security/positivePgBigIntId");
const {
  getSessionCookieName,
  parseCookies
} = require("../security/sessionCookies");

function getAuthenticationToken(req) {
  const cookieHeader = req.headers?.cookie;
  const sessionCookieName = getSessionCookieName();

  if (typeof cookieHeader === "string" && cookieHeader.length > 0) {
    const cookies = parseCookies(cookieHeader);

    if (Object.prototype.hasOwnProperty.call(cookies, sessionCookieName)) {
      const cookieToken = cookies[sessionCookieName];

      // A present but malformed/duplicate cookie must not fall back to Bearer.
      if (typeof cookieToken !== "string" || !cookieToken.trim()) {
        return { token: null, invalid: true };
      }

      return { token: cookieToken, invalid: false };
    }
  }

  const authHeader = req.headers?.authorization;

  if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    return { token: null, invalid: false };
  }

  const parts = authHeader.trim().split(/\s+/);

  if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) {
    return { token: null, invalid: true };
  }

  return { token: parts[1], invalid: false };
}

const authMiddleware = async (req, res, next) => {
  try {
    const authentication = getAuthenticationToken(req);

    if (authentication.invalid || !authentication.token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please log in.",
      });
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing.");
      return res.status(500).json({
        success: false,
        message: "Server authentication configuration error.",
      });
    }

    const decoded = jwt.verify(authentication.token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "NOACare",
      audience: "NOACare-API",
    });

    const subjectId = normalizePositivePgBigIntId(decoded?.sub);
    if (!subjectId || !Number.isSafeInteger(decoded.exp) || decoded.exp <= 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
      });
    }

    const pilotConfig = pilot.config();
    const account = await pool.query(
      `SELECT id, account_status, token_version${pilotConfig ? ", username, registration_number, professional_role" : ""}
       FROM healthcare_professionals
       WHERE id = $1
       LIMIT 1`,
      [subjectId]
    );

    if (account.rowCount !== 1 || account.rows[0].account_status !== "active" || !pilot.canLogin(pilotConfig, account.rows[0])) {
      return res.status(401).json({
        success: false,
        message: "Your session is no longer active. Please log in again.",
      });
    }

    const currentVersion = Number(account.rows[0].token_version || 0);
    const tokenVersion = Number(decoded.tokenVersion ?? 0);

    if (!Number.isSafeInteger(tokenVersion) || tokenVersion !== currentVersion) {
      return res.status(401).json({
        success: false,
        message: "Your session has expired or been revoked. Please log in again.",
      });
    }

    req.sessionExpiresAt = Number(decoded.exp) * 1000;
    req.user = {
      id: subjectId,
      role: pilotConfig ? account.rows[0].professional_role : decoded.role,
      ...(pilotConfig ? {pilotOwner:pilot.isOwner(pilotConfig,account.rows[0])} : {}),
      tokenVersion,
    };

    return next();
  } catch (error) {
    if (
      error?.name === "JsonWebTokenError" ||
      error?.name === "TokenExpiredError" ||
      error?.name === "NotBeforeError"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token.",
      });
    }

    const { logSafeError } = require("../security/safeLogger");
    logSafeError("AUTHENTICATION MIDDLEWARE ERROR:", error);

    return res.status(503).json({
      success: false,
      message: "Authentication service is temporarily unavailable.",
    });
  }
};

module.exports = authMiddleware;