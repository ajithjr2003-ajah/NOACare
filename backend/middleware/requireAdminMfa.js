'use strict';

const jwt = require('jsonwebtoken');
const { isSecureCookieEnvironment, getRequestCookie, SESSION_TTL_MS } = require('../security/sessionCookies');
const { getAdminMfaEnforcementMode, evaluateAdminMfaGate } = require('../security/adminMfaPolicy');

function getAdminMfaCookieName(env = process.env) {
  return isSecureCookieEnvironment(env) ? '__Host-noacare_admin_mfa' : 'noacare_admin_mfa';
}

function signAdminMfaToken({ userId, tokenVersion, verifiedAtMs = Date.now(), secret = process.env.JWT_SECRET }) {
  return jwt.sign(
    {
      sub: String(userId),
      tv: Number(tokenVersion || 0),
      mfa_at: Math.floor(verifiedAtMs),
      typ: 'admin_mfa',
    },
    secret,
    { algorithm: 'HS256', expiresIn: Math.floor(SESSION_TTL_MS / 1000) }
  );
}

function getAdminMfaCookieOptions(env = process.env) {
  return {
    httpOnly: true,
    secure: isSecureCookieEnvironment(env),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  };
}

function readVerifiedMfaTimestamp(req, env = process.env) {
  const token = getRequestCookie(req, getAdminMfaCookieName(env));
  if (!token || !env.JWT_SECRET) return null;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (decoded?.typ !== 'admin_mfa') return null;
    if (String(decoded.sub) !== String(req.user?.id)) return null;
    if (Number(decoded.tv) !== Number(req.user?.tokenVersion || 0)) return null;
    if (!Number.isSafeInteger(decoded.mfa_at) || decoded.mfa_at <= 0) return null;
    return decoded.mfa_at;
  } catch {
    return null;
  }
}

function requireAdminMfa({ requireStepUp = false, env = process.env } = {}) {
  return (req, res, next) => {
    let mode;
    try {
      mode = getAdminMfaEnforcementMode(env);
    } catch {
      return res.status(503).json({
        success: false,
        code: 'INVALID_MFA_CONFIGURATION',
        message: 'Administrator MFA configuration is invalid.',
      });
    }
    const mfaVerifiedAtMs = readVerifiedMfaTimestamp(req, env);
    const gate = evaluateAdminMfaGate({
      enforcementMode: mode,
      mfaVerifiedAtMs,
      requireStepUp,
      hasReviewedWebAuthnVerifier: true,
    });
    if (mode === 'monitor') {
      res.setHeader('X-NOACare-Admin-MFA-Monitor', gate.wouldBlock ? 'missing' : 'ok');
    }
    if (!gate.allowed) {
      return res.status(403).json({
        success: false,
        code: gate.code,
        message: requireStepUp
          ? 'Fresh administrator passkey verification is required for this privileged action.'
          : 'Administrator passkey verification is required.',
      });
    }
    return next();
  };
}

module.exports = {
  getAdminMfaCookieName,
  signAdminMfaToken,
  getAdminMfaCookieOptions,
  readVerifiedMfaTimestamp,
  requireAdminMfa,
};
