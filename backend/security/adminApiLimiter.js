"use strict";

const rateLimit = require("express-rate-limit");

function getAdminRateLimitKey(req) {
  const administratorId = req.user && req.user.id;

  if (
    administratorId === undefined ||
    administratorId === null ||
    String(administratorId).trim() === ""
  ) {
    return "administrator:unknown";
  }

  return `administrator:${String(administratorId)}`;
}

function createAdminApiLimiters(options = {}) {
  const windowMs = options.windowMs ?? 15 * 60 * 1000;
  const readLimit = options.readLimit ?? 60;
  const decisionLimit = options.decisionLimit ?? 20;

  const common = {
    windowMs,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getAdminRateLimitKey
  };

  const adminReadLimiter = rateLimit({
    ...common,
    limit: readLimit,
    message: {
      success: false,
      code: "ADMIN_READ_RATE_LIMITED",
      message: "Too many admin read requests. Please wait before trying again."
    }
  });

  const adminDecisionLimiter = rateLimit({
    ...common,
    limit: decisionLimit,
    message: {
      success: false,
      code: "ADMIN_DECISION_RATE_LIMITED",
      message: "Too many account verification decisions. Please wait before trying again."
    }
  });

  return {
    adminReadLimiter,
    adminDecisionLimiter
  };
}

module.exports = {
  getAdminRateLimitKey,
  createAdminApiLimiters
};