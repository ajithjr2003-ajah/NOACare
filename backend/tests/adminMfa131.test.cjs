'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  CHALLENGE_TTL_MS,
  STEP_UP_MAX_AGE_MS,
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
} = require('../security/adminMfaPolicy');

test('default admin MFA enforcement mode is off and invalid values fail closed', () => {
  assert.equal(getAdminMfaEnforcementMode({}), 'off');
  assert.equal(getAdminMfaEnforcementMode({ NOACARE_ADMIN_MFA_ENFORCEMENT: 'monitor' }), 'monitor');
  assert.equal(getAdminMfaEnforcementMode({ NOACARE_ADMIN_MFA_ENFORCEMENT: 'enforce' }), 'enforce');
  assert.throws(() => getAdminMfaEnforcementMode({ NOACARE_ADMIN_MFA_ENFORCEMENT: 'bypass' }));
});

test('email OTP alone is never permitted as an admin MFA bypass', () => {
  assert.equal(isEmailOtpBypassAllowed(), false);
});

test('origin and RP ID validation rejects HTTP in production, path suffix, and subdomain mismatch', () => {
  assert.equal(
    validateOriginAndRpId({
      origin: 'https://noacare.vercel.app',
      rpId: 'noacare.vercel.app',
      env: { NODE_ENV: 'production' },
    }).valid,
    true
  );
  assert.equal(
    validateOriginAndRpId({
      origin: 'http://noacare.vercel.app',
      rpId: 'noacare.vercel.app',
      env: { NODE_ENV: 'production' },
    }).code,
    'INSECURE_ORIGIN_PROTOCOL'
  );
  assert.equal(
    validateOriginAndRpId({
      origin: 'https://noacare.vercel.app/',
      rpId: 'noacare.vercel.app',
      env: { NODE_ENV: 'production' },
    }).code,
    'NON_CANONICAL_ORIGIN'
  );
  assert.equal(
    validateOriginAndRpId({
      origin: 'https://evil.noacare.vercel.app',
      rpId: 'noacare.vercel.app',
      env: { NODE_ENV: 'production' },
    }).code,
    'RPID_ORIGIN_MISMATCH'
  );
});

test('MFA challenge is single-use, user/purpose/origin bound, and expires cleanly', () => {
  const now = 1_800_000_000_000;
  const created = createMfaChallenge({
    userId: '42',
    purpose: 'step_up',
    rpId: 'noacare.vercel.app',
    expectedOrigin: 'https://noacare.vercel.app',
    nowMs: now,
    env: { NODE_ENV: 'production' },
  });

  // Wrong user
  assert.equal(
    consumeMfaChallenge({
      record: created.record,
      rawChallenge: created.rawChallenge,
      userId: '99',
      purpose: 'step_up',
      rpId: 'noacare.vercel.app',
      origin: 'https://noacare.vercel.app',
      nowMs: now + 1000,
    }).code,
    'CHALLENGE_USER_MISMATCH'
  );

  // Wrong purpose
  assert.equal(
    consumeMfaChallenge({
      record: created.record,
      rawChallenge: created.rawChallenge,
      userId: '42',
      purpose: 'login',
      rpId: 'noacare.vercel.app',
      origin: 'https://noacare.vercel.app',
      nowMs: now + 1000,
    }).code,
    'CHALLENGE_PURPOSE_MISMATCH'
  );

  // Valid first consumption
  assert.equal(
    consumeMfaChallenge({
      record: created.record,
      rawChallenge: created.rawChallenge,
      userId: '42',
      purpose: 'step_up',
      rpId: 'noacare.vercel.app',
      origin: 'https://noacare.vercel.app',
      nowMs: now + 1000,
    }).ok,
    true
  );

  // Replay rejected
  assert.equal(
    consumeMfaChallenge({
      record: created.record,
      rawChallenge: created.rawChallenge,
      userId: '42',
      purpose: 'step_up',
      rpId: 'noacare.vercel.app',
      origin: 'https://noacare.vercel.app',
      nowMs: now + 2000,
    }).code,
    'CHALLENGE_ALREADY_USED'
  );

  // Expiration enforced
  const expired = createMfaChallenge({
    userId: '42',
    purpose: 'login',
    rpId: 'noacare.vercel.app',
    expectedOrigin: 'https://noacare.vercel.app',
    nowMs: now,
    env: { NODE_ENV: 'production' },
  });
  assert.equal(
    consumeMfaChallenge({
      record: expired.record,
      rawChallenge: expired.rawChallenge,
      userId: '42',
      purpose: 'login',
      rpId: 'noacare.vercel.app',
      origin: 'https://noacare.vercel.app',
      nowMs: now + CHALLENGE_TTL_MS,
    }).code,
    'CHALLENGE_EXPIRED'
  );
});

test('recovery codes are hashed at rest, single-use, and reject reuse or invalid input', () => {
  const { plaintext, hashed } = generateRecoveryCodes(10);
  assert.equal(plaintext.length, 10);
  assert.equal(hashed.length, 10);
  assert.ok(!hashed[0].codeSha256.includes(plaintext[0].replace(/-/g, '')));

  assert.equal(consumeRecoveryCode({ records: hashed, inputCode: 'bad-code' }).ok, false);
  assert.equal(consumeRecoveryCode({ records: hashed, inputCode: plaintext[0] }).ok, true);
  assert.equal(consumeRecoveryCode({ records: hashed, inputCode: plaintext[0] }).code, 'RECOVERY_CODE_ALREADY_USED');
});

test('owner anti-lockout prevents revoking last authenticator without recovery codes under enforce', () => {
  assert.equal(
    canRevokeCredential({ activeCredentialCount: 1, hasUnusedRecoveryCodes: false, enforcementMode: 'enforce' }).allowed,
    false
  );
  assert.equal(
    canRevokeCredential({ activeCredentialCount: 1, hasUnusedRecoveryCodes: true, enforcementMode: 'enforce' }).allowed,
    true
  );
  assert.equal(
    canRevokeCredential({ activeCredentialCount: 2, hasUnusedRecoveryCodes: false, enforcementMode: 'enforce' }).allowed,
    true
  );
});

test('admin MFA gate fails closed without reviewed verifier or fresh step-up in enforce mode', () => {
  const now = 1_800_000_000_000;
  assert.equal(
    evaluateAdminMfaGate({
      enforcementMode: 'enforce',
      mfaVerifiedAtMs: now - 1000,
      hasReviewedWebAuthnVerifier: false,
      nowMs: now,
    }).code,
    'WEBAUTHN_VERIFIER_REQUIRED'
  );
  assert.equal(
    evaluateAdminMfaGate({
      enforcementMode: 'enforce',
      mfaVerifiedAtMs: now - (STEP_UP_MAX_AGE_MS + 1000),
      requireStepUp: true,
      hasReviewedWebAuthnVerifier: true,
      nowMs: now,
    }).code,
    'ADMIN_MFA_STEP_UP_REQUIRED'
  );
  assert.equal(
    evaluateAdminMfaGate({
      enforcementMode: 'enforce',
      mfaVerifiedAtMs: now - 5000,
      requireStepUp: true,
      hasReviewedWebAuthnVerifier: true,
      nowMs: now,
    }).allowed,
    true
  );
  const mon = evaluateAdminMfaGate({
    enforcementMode: 'monitor',
    mfaVerifiedAtMs: null,
    hasReviewedWebAuthnVerifier: false,
    nowMs: now,
  });
  assert.equal(mon.allowed, true);
  assert.equal(mon.wouldBlock, true);
});

test('audit events exclude secrets and sanitize invalid reason codes', () => {
  const ev = buildAdminMfaAuditEvent({
    actorUserId: '1',
    targetUserId: '1',
    eventType: 'mfa_verify_failed',
    outcome: 'denied',
    reasonCode: 'secret=myPassword123',
  });
  assert.equal(ev.reasonCode, 'UNCLASSIFIED');
  assert.ok(!JSON.stringify(ev).includes('myPassword123'));
  assert.throws(() => buildAdminMfaAuditEvent({ eventType: 'invalid', outcome: 'info', reasonCode: 'OK' }));
});
