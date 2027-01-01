'use strict';

const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const {
  isSecureCookieEnvironment,
  getSessionCookieName,
  getRequestCookie,
  SESSION_TTL_MS,
} = require('../security/sessionCookies');
const { getAdminMfaEnforcementMode, evaluateAdminMfaGate } = require('../security/adminMfaPolicy');

function getAdminMfaCookieName(env = process.env) {
  return isSecureCookieEnvironment(env) ? '__Host-noacare_admin_mfa' : 'noacare_admin_mfa';
}

function extractActiveSessionToken(req, env = process.env) {
  const cookieToken = getRequestCookie(req, getSessionCookieName(env));
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  const authHeader = req?.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  return null;
}

function computeSessionBinding(req, env = process.env) {
  const sessionToken = extractActiveSessionToken(req, env);
  if (!sessionToken) return null;
  return crypto.createHash('sha256').update(sessionToken).digest('hex');
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (!/^[0-9a-f]{64}$/i.test(a) || !/^[0-9a-f]{64}$/i.test(b)) return false;
  const bufA = Buffer.from(a.toLowerCase(), 'hex');
  const bufB = Buffer.from(b.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminMfaToken({
  userId,
  tokenVersion,
  sessionBinding = null,
  verifiedAtMs = Date.now(),
  secret = process.env.JWT_SECRET,
}) {
  const payload = {
    sub: String(userId),
    tv: Number(tokenVersion || 0),
    mfa_at: Math.floor(verifiedAtMs),
    typ: 'admin_mfa',
  };
  if (typeof sessionBinding === 'string' && /^[0-9a-f]{64}$/i.test(sessionBinding)) {
    payload.sb = sessionBinding.toLowerCase();
  }
  return jwt.sign(payload, secret, { algorithm: 'HS256', expiresIn: Math.floor(SESSION_TTL_MS / 1000) });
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

function getAdminMfaCookieClearOptions(env = process.env) {
  const { maxAge, expires, ...options } = getAdminMfaCookieOptions(env);
  return options;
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
    // Unconditionally require valid session binding on every accepted MFA token.
    if (typeof decoded.sb !== 'string' || !/^[0-9a-f]{64}$/i.test(decoded.sb)) {
      return null;
    }
    const currentBinding = computeSessionBinding(req, env);
    if (!currentBinding || !timingSafeHexEqual(decoded.sb, currentBinding)) {
      return null;
    }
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
  computeSessionBinding,
  signAdminMfaToken,
  getAdminMfaCookieOptions,
  getAdminMfaCookieClearOptions,
  readVerifiedMfaTimestamp,
  requireAdminMfa,
};
