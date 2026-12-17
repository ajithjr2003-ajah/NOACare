"use strict";

const rateLimit = require("express-rate-limit");

function getPatientRateLimitKey(req) {
  const professionalId = req.user && req.user.id;

  if (
    professionalId === undefined ||
    professionalId === null ||
    String(professionalId).trim() === ""
  ) {
    return "professional:unknown";
  }

  return `professional:${String(professionalId)}`;
}

function createPatientApiLimiter(options = {}) {
  const windowMs = options.windowMs ?? 15 * 60 * 1000;
  const limit = options.limit ?? 600;

  return rateLimit({
    windowMs,
    limit,
    keyGenerator: getPatientRateLimitKey,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: "PATIENT_API_RATE_LIMITED",
      message: "Too many patient API requests. Please wait before trying again."
    }
  });
}

module.exports = {
  getPatientRateLimitKey,
  createPatientApiLimiter
};