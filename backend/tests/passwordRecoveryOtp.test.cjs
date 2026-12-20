'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  OTP_TTL_MS,
  RESEND_COOLDOWN_MS,
  MAX_OTP_ATTEMPTS,
  OTP_RE,
  generateSixDigitOtp,
  generateResetAuthorization,
  hashResetAuthorization,
  hashOtp,
  constantTimeHexEqual,
  buildOtpEmailTemplate,
  sendPasswordRecoveryOtpEmail,
} = require('../security/passwordRecoveryOtp');

test('OTP constants and CSPRNG generation meet security policy', () => {
  assert.equal(OTP_TTL_MS, 5 * 60 * 1000);
  assert.equal(RESEND_COOLDOWN_MS, 60 * 1000);
  assert.equal(MAX_OTP_ATTEMPTS, 5);

  for (let i = 0; i < 20; i += 1) {
    const otp = generateSixDigitOtp();
    assert.match(otp, OTP_RE);
  }
  const authToken = generateResetAuthorization();
  assert.match(authToken, /^[0-9a-f]{64}$/);
  assert.notEqual(hashResetAuthorization(authToken), authToken);
});

test('OTP hashing binds to challenge, account, and purpose with constant-time comparison', () => {
  const secret = 'synthetic-test-secret-key-0123456789';
  const h1 = hashOtp('123456', 'chal-1', 101, secret);
  const h2 = hashOtp('123456', 'chal-1', 101, secret);
  const hDiffChallenge = hashOtp('123456', 'chal-2', 101, secret);
  const hDiffUser = hashOtp('123456', 'chal-1', 102, secret);
  const hDiffOtp = hashOtp('654321', 'chal-1', 101, secret);

  assert.equal(constantTimeHexEqual(h1, h2), true);
  assert.equal(constantTimeHexEqual(h1, hDiffChallenge), false);
  assert.equal(constantTimeHexEqual(h1, hDiffUser), false);
  assert.equal(constantTimeHexEqual(h1, hDiffOtp), false);
  assert.equal(constantTimeHexEqual(h1, 'not-hex'), false);
  assert.equal(h1.includes('123456'), false);
});

test('OTP email template escapes HTML and sendPasswordRecoveryOtpEmail fails closed safely', async () => {
  const tpl = buildOtpEmailTemplate({ fullName: '<Dr. Test>', otp: '482910', expiresMinutes: 5 });
  assert.match(tpl.subject, /NOACare/i);
  assert.ok(tpl.text.includes('482910'));
  assert.ok(tpl.text.includes('5 minutes'));
  assert.equal(tpl.html.includes('<Dr. Test>'), false);
  assert.ok(tpl.html.includes('&lt;Dr. Test&gt;'));

  // Missing config -> fails closed
  const unconfigured = await sendPasswordRecoveryOtpEmail({
    to: 'user@example.invalid',
    otp: '482910',
    idempotencyKey: 'id-1',
    env: {},
  });
  assert.equal(unconfigured.ok, false);
  assert.equal(unconfigured.status, 'NOT_CONFIGURED');

  // Provider 500 -> fails closed
  const env = {
    NOACARE_FEEDBACK_API_KEY: 're_synthetic_valid_key_123456',
    NOACARE_FEEDBACK_FROM: 'onboarding@resend.dev',
  };
  const rejected = await sendPasswordRecoveryOtpEmail({
    to: 'user@example.invalid',
    otp: '482910',
    idempotencyKey: 'id-2',
    env,
    fetcher: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.status, 'PROVIDER_HTTP_500');

  // Accepted by provider -> returns ok and sends strictly to requested user email
  let sentBody = null;
  const accepted = await sendPasswordRecoveryOtpEmail({
    to: 'clinician@example.invalid',
    fullName: 'Dr. Synthetic',
    otp: '482910',
    idempotencyKey: 'id-3',
    env,
    fetcher: async (url, init) => {
      assert.equal(url, 'https://api.resend.com/emails');
      sentBody = JSON.parse(init.body);
      return { ok: true, status: 200, json: async () => ({ id: 'msg_otp_001' }) };
    },
  });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.messageId, 'msg_otp_001');
  assert.deepEqual(sentBody.to, ['clinician@example.invalid']);
  assert.ok(sentBody.text.includes('482910'));
});
