"use strict";

const crypto = require("node:crypto");
const {
  getCsrfCookieName,
  getSessionCookieName,
  getRequestCookie,
  parseCookies
} = require("./sessionCookies");
const { isOriginAllowed } = require("./corsPolicy");

const CSRF_HEADER_NAME = "x-csrf-token";
const CSRF_TOKEN_BYTES = 32;
const CSRF_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function createCsrfToken() {
  return crypto.randomBytes(CSRF_TOKEN_BYTES).toString("base64url");
}

function safeTokenMatch(cookieToken, headerToken) {
  if (
    typeof cookieToken !== "string" ||
    typeof headerToken !== "string" ||
    !CSRF_TOKEN_PATTERN.test(cookieToken) ||
    !CSRF_TOKEN_PATTERN.test(headerToken)
  ) {
    return false;
  }

  const cookieBuffer = Buffer.from(cookieToken, "utf8");
  const headerBuffer = Buffer.from(headerToken, "utf8");

  if (cookieBuffer.length !== headerBuffer.length) return false;

  return crypto.timingSafeEqual(cookieBuffer, headerBuffer);
}

function isRequestOriginAllowed(req, env) {
  const origin = req.headers?.origin;

  if (origin !== undefined) {
    if (typeof origin !== "string" || !origin || origin === "null") {
      return false;
    }

    return isOriginAllowed(origin, env);
  }

  const referer = req.headers?.referer;

  // Non-browser clients may omit both headers. CSRF token validation
  // remains mandatory for unsafe methods.
  if (referer === undefined) return true;

  if (typeof referer !== "string" || !referer) return false;

  try {
    const refererOrigin = new URL(referer).origin;
    return isOriginAllowed(refererOrigin, env);
  } catch {
    return false;
  }
}

function createCsrfProtection(options = {}) {
  const env = options.env || process.env;
  const cookieName = options.cookieName || getCsrfCookieName(env);

  return function csrfProtection(req, res, next) {
    const method = String(req.method || "").toUpperCase();

    if (["GET", "HEAD", "OPTIONS"].includes(method)) {
      return next();
    }

    if (!isRequestOriginAllowed(req, env)) {
      return res.status(403).json({
        success: false,
        message: "Request origin is not allowed.",
        code: "CSRF_ORIGIN_INVALID"
      });
    }

    const cookieToken = getRequestCookie(req, cookieName);
    const headerValue = req.headers?.[CSRF_HEADER_NAME];

    if (!safeTokenMatch(cookieToken, headerValue)) {
      return res.status(403).json({
        success: false,
        message: "CSRF validation failed.",
        code: "CSRF_VALIDATION_FAILED"
      });
    }

    return next();
  };
}

function createCookieCsrfProtection(options = {}) {
  const env = options.env || process.env;
  const sessionCookieName = options.sessionCookieName || getSessionCookieName(env);
  const strictProtection = createCsrfProtection(options);

  return function cookieCsrfProtection(req, res, next) {
    const cookies = parseCookies(req.headers?.cookie);
    const hasSessionCookie = Object.prototype.hasOwnProperty.call(
      cookies,
      sessionCookieName
    );

    // If a session cookie is present, CSRF validation is mandatory.
    // A malformed or duplicate session cookie must not bypass protection.
    if (hasSessionCookie) {
      return strictProtection(req, res, next);
    }

    // Preserve legacy Bearer-token clients during the staged migration.
    // Login and registration will use strict CSRF protection separately.
    return next();
  };
}

module.exports = {
  CSRF_HEADER_NAME,
  createCsrfToken,
  safeTokenMatch,
  isRequestOriginAllowed,
  createCsrfProtection,
  createCookieCsrfProtection
};