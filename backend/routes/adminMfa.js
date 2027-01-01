'use strict';

const express = require('express');
const pool = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/requireAdmin');
const {
  getAdminMfaCookieName,
  computeSessionBinding,
  signAdminMfaToken,
  getAdminMfaCookieOptions,
  readVerifiedMfaTimestamp,
  requireAdminMfa,
} = require('../middleware/requireAdminMfa');
const { createCookieCsrfProtection } = require('../security/csrfProtection');
const { getAllowedOrigins } = require('../security/corsPolicy');
const { createAdminApiLimiters } = require('../security/adminApiLimiter');
const { normalizePositivePgBigIntId } = require('../security/positivePgBigIntId');
const { getAdminMfaEnforcementMode, STEP_UP_MAX_AGE_MS } = require('../security/adminMfaPolicy');
const mfa = require('../security/adminMfaService');

const router = express.Router();
const { adminReadLimiter, adminDecisionLimiter } = createAdminApiLimiters();

function resolveWebAuthnContext(req) {
  const allowed = getAllowedOrigins(process.env);
  const originHeader = req.headers.origin;
  const fallback = String(process.env.FRONTEND_URL || '').trim();
  const candidate = typeof originHeader === 'string' && originHeader.trim() ? originHeader.trim() : fallback;
  if (!candidate || (allowed.size > 0 && !allowed.has(candidate))) {
    return { valid: false, expectedOrigin: '', rpId: '' };
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.origin !== candidate) return { valid: false, expectedOrigin: '', rpId: '' };
    return { valid: true, expectedOrigin: parsed.origin, rpId: parsed.hostname };
  } catch {
    return { valid: false, expectedOrigin: '', rpId: '' };
  }
}

function setAdminMfaCookie(res, req, verifiedAtMs) {
  const token = signAdminMfaToken({
    userId: req.user.id,
    tokenVersion: req.user.tokenVersion || 0,
    sessionBinding: computeSessionBinding(req),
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
  const ctx = resolveWebAuthnContext(req);
  if (!ctx.valid) {
    return res.status(403).json({ success: false, code: 'ORIGIN_NOT_ALLOWED', message: 'WebAuthn origin is not permitted.' });
  }
  // Require existing-factor step-up when adding/replacing passkeys while enforced
  // and at least one active passkey is already enrolled.
  const mode = getAdminMfaEnforcementMode();
  if (mode === 'enforce') {
    const status = await mfa.getMfaStatus({ pool, userId: req.user.id });
    if (status.activeCredentialCount > 0) {
      const verifiedAtMs = readVerifiedMfaTimestamp(req);
      if (!verifiedAtMs || Date.now() - verifiedAtMs > STEP_UP_MAX_AGE_MS) {
        return res.status(403).json({
          success: false,
          code: 'ADMIN_MFA_STEP_UP_REQUIRED',
          message: 'Verify an existing passkey before registering an additional passkey.',
        });
      }
    }
  }
  const result = await mfa.startRegistration({
    pool,
    userId: req.user.id,
    username: req.user.username || req.user.id,
    fullName: req.user.full_name || 'NOACare Administrator',
    rpId: ctx.rpId,
    expectedOrigin: ctx.expectedOrigin,
    currentPassword: req.body?.currentPassword,
  });
  return res.status(result.status).json(result.ok ? { success: true, options: result.options } : { success: false, code: result.code, message: result.message });
});

router.post('/register/verify', adminDecisionLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const ctx = resolveWebAuthnContext(req);
  if (!ctx.valid) {
    return res.status(403).json({ success: false, code: 'ORIGIN_NOT_ALLOWED', message: 'WebAuthn origin is not permitted.' });
  }
  const result = await mfa.finishRegistration({
    pool,
    userId: req.user.id,
    response: req.body?.response,
    label: req.body?.label,
    rpId: ctx.rpId,
    expectedOrigin: ctx.expectedOrigin,
  });
  return res.status(result.status).json(result.ok ? { success: true, credential: result.credential } : { success: false, code: result.code, message: result.message });
});

router.post('/verify/options', adminDecisionLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const ctx = resolveWebAuthnContext(req);
  if (!ctx.valid) {
    return res.status(403).json({ success: false, code: 'ORIGIN_NOT_ALLOWED', message: 'WebAuthn origin is not permitted.' });
  }
  const purpose = req.body?.purpose === 'step_up' ? 'step_up' : 'login';
  const result = await mfa.startAuthentication({
    pool,
    userId: req.user.id,
    purpose,
    rpId: ctx.rpId,
    expectedOrigin: ctx.expectedOrigin,
  });
  return res.status(result.status).json(result.ok ? { success: true, options: result.options } : { success: false, code: result.code, message: result.message });
});

router.post('/verify', adminDecisionLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const ctx = resolveWebAuthnContext(req);
  if (!ctx.valid) {
    return res.status(403).json({ success: false, code: 'ORIGIN_NOT_ALLOWED', message: 'WebAuthn origin is not permitted.' });
  }
  const purpose = req.body?.purpose === 'step_up' ? 'step_up' : 'login';
  const result = await mfa.finishAuthentication({
    pool,
    userId: req.user.id,
    purpose,
    response: req.body?.response,
    rpId: ctx.rpId,
    expectedOrigin: ctx.expectedOrigin,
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
