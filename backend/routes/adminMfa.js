'use strict';

const express = require('express');
const pool = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/requireAdmin');
const {
  getAdminMfaCookieName,
  signAdminMfaToken,
  getAdminMfaCookieOptions,
  readVerifiedMfaTimestamp,
  requireAdminMfa,
} = require('../middleware/requireAdminMfa');
const { createCookieCsrfProtection } = require('../security/csrfProtection');
const { createAdminApiLimiters } = require('../security/adminApiLimiter');
const { normalizePositivePgBigIntId } = require('../security/positivePgBigIntId');
const mfa = require('../security/adminMfaService');

const router = express.Router();
const { adminReadLimiter, adminDecisionLimiter } = createAdminApiLimiters();

function resolveWebAuthnContext(req) {
  const origin = req.headers.origin;
  const fallback = String(process.env.FRONTEND_URL || '').trim();
  const expectedOrigin = typeof origin === 'string' && origin.trim() ? origin.trim() : fallback;
  let rpId = '';
  try {
    rpId = new URL(expectedOrigin).hostname;
  } catch {
    rpId = '';
  }
  return { expectedOrigin, rpId };
}

function setAdminMfaCookie(res, req, verifiedAtMs) {
  const token = signAdminMfaToken({
    userId: req.user.id,
    tokenVersion: req.user.tokenVersion || 0,
    verifiedAtMs,
  });
  res.cookie(getAdminMfaCookieName(), token, getAdminMfaCookieOptions());
}

router.use(authMiddleware, requireAdmin, createCookieCsrfProtection());

router.get('/status', adminReadLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const status = await mfa.getMfaStatus({ pool, userId: req.user.id });
  const verifiedAtMs = readVerifiedMfaTimestamp(req);
  return res.status(200).json({
    success: true,
    ...status,
    sessionMfaVerified: Boolean(verifiedAtMs),
    sessionMfaVerifiedAt: verifiedAtMs ? new Date(verifiedAtMs).toISOString() : null,
  });
});

router.post('/register/options', adminDecisionLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { expectedOrigin, rpId } = resolveWebAuthnContext(req);
  const result = await mfa.startRegistration({
    pool,
    userId: req.user.id,
    username: req.user.username || req.user.id,
    fullName: req.user.full_name || 'NOACare Administrator',
    rpId,
    expectedOrigin,
    currentPassword: req.body?.currentPassword,
  });
  return res.status(result.status).json(result.ok ? { success: true, options: result.options } : { success: false, code: result.code, message: result.message });
});

router.post('/register/verify', adminDecisionLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { expectedOrigin, rpId } = resolveWebAuthnContext(req);
  const result = await mfa.finishRegistration({
    pool,
    userId: req.user.id,
    response: req.body?.response,
    label: req.body?.label,
    rpId,
    expectedOrigin,
  });
  return res.status(result.status).json(result.ok ? { success: true, credential: result.credential } : { success: false, code: result.code, message: result.message });
});

router.post('/verify/options', adminDecisionLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { expectedOrigin, rpId } = resolveWebAuthnContext(req);
  const purpose = req.body?.purpose === 'step_up' ? 'step_up' : 'login';
  const result = await mfa.startAuthentication({
    pool,
    userId: req.user.id,
    purpose,
    rpId,
    expectedOrigin,
  });
  return res.status(result.status).json(result.ok ? { success: true, options: result.options } : { success: false, code: result.code, message: result.message });
});

router.post('/verify', adminDecisionLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { expectedOrigin, rpId } = resolveWebAuthnContext(req);
  const purpose = req.body?.purpose === 'step_up' ? 'step_up' : 'login';
  const result = await mfa.finishAuthentication({
    pool,
    userId: req.user.id,
    purpose,
    response: req.body?.response,
    rpId,
    expectedOrigin,
  });
  if (result.ok) {
    setAdminMfaCookie(res, req, result.verifiedAtMs);
  }
  return res.status(result.status).json(
    result.ok
      ? { success: true, verifiedAt: new Date(result.verifiedAtMs).toISOString() }
      : { success: false, code: result.code, message: result.message }
  );
});

router.post('/recovery-codes/regenerate', adminDecisionLimiter, requireAdminMfa({ requireStepUp: true }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const result = await mfa.regenerateRecoveryCodes({
    pool,
    userId: req.user.id,
    currentPassword: req.body?.currentPassword,
  });
  return res.status(result.status).json(
    result.ok
      ? { success: true, recoveryCodes: result.recoveryCodes }
      : { success: false, code: result.code, message: result.message }
  );
});

router.post('/recovery-codes/verify', adminDecisionLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const result = await mfa.verifyAndConsumeRecoveryCode({
    pool,
    userId: req.user.id,
    inputCode: req.body?.code,
  });
  if (result.ok) {
    setAdminMfaCookie(res, req, result.verifiedAtMs);
  }
  return res.status(result.status).json(
    result.ok
      ? { success: true, verifiedAt: new Date(result.verifiedAtMs).toISOString() }
      : { success: false, code: result.code, message: result.message }
  );
});

router.post('/credentials/:id/revoke', adminDecisionLimiter, requireAdminMfa({ requireStepUp: true }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const id = normalizePositivePgBigIntId(String(req.params.id || ''));
  if (!id) {
    return res.status(400).json({ success: false, code: 'INVALID_CREDENTIAL_ID', message: 'Invalid authenticator ID.' });
  }
  const result = await mfa.revokeCredential({
    pool,
    actorUserId: req.user.id,
    credentialDbId: id,
    reason: req.body?.reason,
  });
  return res.status(result.status).json(
    result.ok
      ? { success: true, credential: result.credential }
      : { success: false, code: result.code, message: result.message }
  );
});

module.exports = router;
