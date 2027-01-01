'use strict';

/**
 * NOACare 1.31 — Administrator MFA Policy & Lifecycle Core (Review Candidate)
 *
 * Security principles:
 * - Controlled rollout: NOACARE_ADMIN_MFA_ENFORCEMENT = off | monitor | enforce (default: off)
 *   so existing owner accounts are never unexpectedly locked out.
 * - Standards-based WebAuthn/passkey assertion verification MUST be injected via a
 *   reviewed library (e.g., @simplewebauthn/server). Enforcement fails closed if absent.
 * - Email OTP alone is NEVER accepted as an administrator MFA bypass.
 * - All challenges are CSPRNG, SHA-256 hashed at rest, short-lived (5 min), bound to
 *   exact RP ID and origin, and atomically single-use.
 * - All recovery codes are CSPRNG, SHA-256 hashed at rest, and strictly single-use.
 * - Audit events contain zero passwords, OTPs, recovery codes, JWTs, or patient data.
 */

const crypto = require('node:crypto');

const ALLOWED_ENFORCEMENT_MODES = Object.freeze(['off', 'monitor', 'enforce']);
const ALLOWED_PURPOSES = Object.freeze(['enroll', 'login', 'step_up']);
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const STEP_UP_MAX_AGE_MS = 10 * 60 * 1000;
const RECOVERY_CODE_COUNT = 10;
const SAFE_REASON_CODE = /^[A-Z0-9_]{1,64}$/;
const ALLOWED_AUDIT_OUTCOMES = Object.freeze(['success', 'denied', 'failed', 'info']);
const ALLOWED_AUDIT_EVENTS = Object.freeze([
  'mfa_enroll_started',
  'mfa_enroll_succeeded',
  'mfa_enroll_failed',
  'mfa_verify_succeeded',
  'mfa_verify_failed',
  'mfa_step_up_succeeded',
  'mfa_step_up_failed',
  'mfa_credential_revoked',
  'mfa_recovery_codes_regenerated',
  'mfa_recovery_code_used',
  'mfa_recovery_code_failed',
  'mfa_bypass_refused',
  'mfa_lockout_guard_triggered',
]);

function getAdminMfaEnforcementMode(env = process.env) {
  const raw = String(env.NOACARE_ADMIN_MFA_ENFORCEMENT || 'off').trim().toLowerCase();
  if (!ALLOWED_ENFORCEMENT_MODES.includes(raw)) {
    throw new Error(`Invalid NOACARE_ADMIN_MFA_ENFORCEMENT value: must be one of ${ALLOWED_ENFORCEMENT_MODES.join(', ')}.`);
  }
  return raw;
}

function isEmailOtpBypassAllowed() {
  return false;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (!/^[0-9a-f]{64}$/i.test(a) || !/^[0-9a-f]{64}$/i.test(b)) return false;
  const bufA = Buffer.from(a.toLowerCase(), 'hex');
  const bufB = Buffer.from(b.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function validateOriginAndRpId({ origin, rpId, env = process.env }) {
  if (typeof origin !== 'string' || typeof rpId !== 'string') {
    return { valid: false, code: 'INVALID_ORIGIN_OR_RPID' };
  }
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return { valid: false, code: 'MALFORMED_ORIGIN' };
  }
  if (parsed.origin !== origin || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    return { valid: false, code: 'NON_CANONICAL_ORIGIN' };
  }
  const isProd = env.NODE_ENV === 'production';
  if (isProd && parsed.protocol !== 'https:') {
    return { valid: false, code: 'INSECURE_ORIGIN_PROTOCOL' };
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    return { valid: false, code: 'UNSUPPORTED_ORIGIN_PROTOCOL' };
  }
  const normalizedRpId = rpId.trim().toLowerCase();
  if (!normalizedRpId || parsed.hostname.toLowerCase() !== normalizedRpId) {
    return { valid: false, code: 'RPID_ORIGIN_MISMATCH' };
  }
  return { valid: true, origin: parsed.origin, rpId: normalizedRpId };
}

function createMfaChallenge({
  userId,
  purpose,
  rpId,
  expectedOrigin,
  nowMs = Date.now(),
  env = process.env,
}) {
  if (!userId || !ALLOWED_PURPOSES.includes(purpose)) {
    throw new Error('Valid userId and MFA challenge purpose are required.');
  }
  const binding = validateOriginAndRpId({ origin: expectedOrigin, rpId, env });
  if (!binding.valid) {
    throw new Error(`Invalid MFA origin/RP ID binding: ${binding.code}`);
  }
  const rawChallenge = crypto.randomBytes(32).toString('base64url');
  return {
    rawChallenge,
    record: {
      userId: String(userId),
      purpose,
      challengeSha256: sha256Hex(rawChallenge),
      rpId: binding.rpId,
      expectedOrigin: binding.origin,
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + CHALLENGE_TTL_MS).toISOString(),
      consumedAt: null,
    },
  };
}

/**
 * Atomic single-use challenge validator/consumer.
 * In PostgreSQL, back this with:
 *   UPDATE admin_mfa_challenges SET consumed_at = NOW()
 *   WHERE challenge_sha256 = $1 AND user_id = $2 AND purpose = $3
 *     AND consumed_at IS NULL AND expires_at > NOW()
 *   RETURNING id, rp_id, expected_origin
 */
function consumeMfaChallenge({
  record,
  rawChallenge,
  userId,
  purpose,
  rpId,
  origin,
  nowMs = Date.now(),
}) {
  if (!record || typeof rawChallenge !== 'string' || !rawChallenge) {
    return { ok: false, code: 'CHALLENGE_MISSING' };
  }
  if (record.consumedAt !== null && record.consumedAt !== undefined) {
    return { ok: false, code: 'CHALLENGE_ALREADY_USED' };
  }
  if (Date.parse(record.expiresAt) <= nowMs) {
    return { ok: false, code: 'CHALLENGE_EXPIRED' };
  }
  if (String(record.userId) !== String(userId)) {
    return { ok: false, code: 'CHALLENGE_USER_MISMATCH' };
  }
  if (record.purpose !== purpose) {
    return { ok: false, code: 'CHALLENGE_PURPOSE_MISMATCH' };
  }
  if (record.rpId !== String(rpId || '').trim().toLowerCase() || record.expectedOrigin !== origin) {
    return { ok: false, code: 'CHALLENGE_ORIGIN_MISMATCH' };
  }
  if (!timingSafeHexEqual(record.challengeSha256, sha256Hex(rawChallenge))) {
    return { ok: false, code: 'CHALLENGE_HASH_MISMATCH' };
  }
  // Mutate in-memory record atomically for deterministic unit/concurrency checks.
  record.consumedAt = new Date(nowMs).toISOString();
  return { ok: true, code: 'CHALLENGE_CONSUMED' };
}

function generateRecoveryCodes(count = RECOVERY_CODE_COUNT) {
  const plaintext = [];
  const hashed = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(16).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20, 24)}-${raw.slice(24, 28)}-${raw.slice(28, 32)}`;
    plaintext.push(formatted);
    hashed.push({
      codeSha256: sha256Hex(raw),
      usedAt: null,
      revokedAt: null,
    });
  }
  return { plaintext, hashed };
}

function normalizeRecoveryCode(input) {
  if (typeof input !== 'string') return '';
  return input.replace(/[-\s]/g, '').trim().toUpperCase();
}

function consumeRecoveryCode({ records, inputCode, nowMs = Date.now() }) {
  const normalized = normalizeRecoveryCode(inputCode);
  if (!/^[0-9A-F]{32}$/.test(normalized) || !Array.isArray(records)) {
    return { ok: false, code: 'RECOVERY_CODE_INVALID' };
  }
  const digest = sha256Hex(normalized);
  for (const record of records) {
    if (!record || record.revokedAt) continue;
    if (timingSafeHexEqual(record.codeSha256, digest)) {
      if (record.usedAt) {
        return { ok: false, code: 'RECOVERY_CODE_ALREADY_USED' };
      }
      record.usedAt = new Date(nowMs).toISOString();
      return { ok: true, code: 'RECOVERY_CODE_ACCEPTED' };
    }
  }
  return { ok: false, code: 'RECOVERY_CODE_INVALID' };
}

function canRevokeCredential({ activeCredentialCount, hasUnusedRecoveryCodes, enforcementMode }) {
  if (enforcementMode === 'enforce' && activeCredentialCount <= 1 && !hasUnusedRecoveryCodes) {
    return {
      allowed: false,
      code: 'OWNER_LOCKOUT_PREVENTED',
      message: 'Cannot remove the last active MFA authenticator without unused recovery codes while MFA enforcement is active.',
    };
  }
  return { allowed: true, code: 'REVOKE_ALLOWED' };
}

function evaluateAdminMfaGate({
  enforcementMode,
  mfaVerifiedAtMs,
  requireStepUp = false,
  hasReviewedWebAuthnVerifier = false,
  nowMs = Date.now(),
}) {
  if (!ALLOWED_ENFORCEMENT_MODES.includes(enforcementMode)) {
    return { allowed: false, code: 'INVALID_ENFORCEMENT_MODE' };
  }
  if (enforcementMode === 'off') {
    return { allowed: true, code: 'MFA_MODE_OFF' };
  }
  if (enforcementMode === 'enforce' && !hasReviewedWebAuthnVerifier) {
    return { allowed: false, code: 'WEBAUTHN_VERIFIER_REQUIRED' };
  }
  const verified = Number.isFinite(mfaVerifiedAtMs) && mfaVerifiedAtMs > 0 && mfaVerifiedAtMs <= nowMs;
  const freshStepUp = verified && nowMs - mfaVerifiedAtMs <= STEP_UP_MAX_AGE_MS;
  if (enforcementMode === 'monitor') {
    return {
      allowed: true,
      code: requireStepUp ? (freshStepUp ? 'MFA_MONITOR_STEP_UP_OK' : 'MFA_MONITOR_STEP_UP_MISSING') : (verified ? 'MFA_MONITOR_OK' : 'MFA_MONITOR_MISSING'),
      wouldBlock: requireStepUp ? !freshStepUp : !verified,
    };
  }
  if (requireStepUp && !freshStepUp) {
    return { allowed: false, code: 'ADMIN_MFA_STEP_UP_REQUIRED' };
  }
  if (!verified) {
    return { allowed: false, code: 'ADMIN_MFA_REQUIRED' };
  }
  return { allowed: true, code: 'ADMIN_MFA_VERIFIED' };
}

function buildAdminMfaAuditEvent({
  actorUserId = null,
  targetUserId = null,
  eventType,
  outcome,
  reasonCode,
  nowMs = Date.now(),
}) {
  if (!ALLOWED_AUDIT_EVENTS.includes(eventType)) {
    throw new Error(`Unsupported MFA audit eventType: ${eventType}`);
  }
  if (!ALLOWED_AUDIT_OUTCOMES.includes(outcome)) {
    throw new Error(`Unsupported MFA audit outcome: ${outcome}`);
  }
  const safeReason = typeof reasonCode === 'string' && SAFE_REASON_CODE.test(reasonCode)
    ? reasonCode
    : 'UNCLASSIFIED';
  return {
    eventId: crypto.randomUUID(),
    actorUserId: actorUserId === null ? null : String(actorUserId),
    targetUserId: targetUserId === null ? null : String(targetUserId),
    eventType,
    outcome,
    reasonCode: safeReason,
    createdAt: new Date(nowMs).toISOString(),
  };
}

module.exports = {
  ALLOWED_ENFORCEMENT_MODES,
  ALLOWED_PURPOSES,
  CHALLENGE_TTL_MS,
  STEP_UP_MAX_AGE_MS,
  RECOVERY_CODE_COUNT,
  getAdminMfaEnforcementMode,
  isEmailOtpBypassAllowed,
  validateOriginAndRpId,
  createMfaChallenge,
  consumeMfaChallenge,
  generateRecoveryCodes,
  consumeRecoveryCode,
  canRevokeCredential,
  evaluateAdminMfaGate,
  buildAdminMfaAuditEvent,
};
