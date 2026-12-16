"use strict";

const {
  normalizePositivePgBigIntId,
} = require("../security/positivePgBigIntId");

function parseAdminUserIds(rawValue) {
  if (typeof rawValue !== "string" || !rawValue.trim()) return [];

  return [...new Set(
    rawValue.split(",")
      .map((value) => normalizePositivePgBigIntId(value.trim()))
      .filter(Boolean)
  )];
}

function isConfiguredAdmin(userId, rawAllowlist) {
  const normalizedId = normalizePositivePgBigIntId(userId);
  if (!normalizedId) return false;

  return parseAdminUserIds(rawAllowlist).includes(normalizedId);
}

function requireAdmin(req, res, next) {
  const pilot = require("../pilotAdmin/policy.cjs");
  if (pilot.enabled()) {
    if (req.user?.pilotOwner === true && req.user.id === pilot.config().ownerId) return next();
    return res.status(403).json({success:false,code:"ADMIN_ACCESS_REQUIRED",message:"Super Administrator access required."});
  }
  const rawAllowlist = process.env.NOACARE_ADMIN_USER_IDS;

  if (!parseAdminUserIds(rawAllowlist).length) {
    return res.status(503).json({
      success: false,
      code: "ADMIN_ACCESS_NOT_CONFIGURED",
      message: "Administrator access is not configured on this server.",
    });
  }

  if (!isConfiguredAdmin(req.user?.id, rawAllowlist)) {
    return res.status(403).json({
      success: false,
      code: "ADMIN_ACCESS_REQUIRED",
      message: "Administrator access is required.",
    });
  }

  return next();
}

module.exports = {
  parseAdminUserIds,
  isConfiguredAdmin,
  requireAdmin,
};