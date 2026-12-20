'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  BREVO_ENDPOINT,
  getEmailProviderConfig,
  getFeedbackRecipient,
  sendTransactionalEmail,
  sendRegistrationVerificationEmail,
  sendEmailChangeVerificationEmail,
  sendPasswordChangedNotificationEmail,
} = require('../security/emailProvider');
const { deliverSupportFeedback, clearRecentSubmissionsForTest } = require('../security/supportFeedback');
const { sendPasswordRecoveryOtpEmail } = require('../security/passwordRecoveryOtp');

const BREVO_ENV = {
  NOACARE_EMAIL_PROVIDER: 'brevo',
  BREVO_API_KEY: 'xkeysib-synthetic-test-key-0123456789',
  BREVO_SENDER_EMAIL: 'noacareissue@gmail.com',
  BREVO_SENDER_NAME: 'NOACare Support',
  NOACARE_FEEDBACK_EMAIL: 'noacareissue@gmail.com',
};

test('Brevo provider selection fails closed when forced without API key', () => {
  const cfg = getEmailProviderConfig(BREVO_ENV);
  assert.equal(cfg.provider, 'brevo');
  assert.equal(cfg.senderEmail, 'noacareissue@gmail.com');
  assert.equal(cfg.senderName, 'NOACare Support');
  assert.equal(cfg.endpoint, BREVO_ENDPOINT);
  assert.equal(getFeedbackRecipient(BREVO_ENV), 'noacareissue@gmail.com');

  assert.equal(getEmailProviderConfig({ NOACARE_EMAIL_PROVIDER: 'brevo' }), null);
});

test('Brevo sends feedback, OTP, verification, and security notifications using v3 HTTPS API', async () => {
  clearRecentSubmissionsForTest();
  const requests = [];
  const mockFetcher = async (url, init) => {
    requests.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return { ok: true, status: 201, json: async () => ({ messageId: `<msg-${requests.length}@brevo.invalid>` }) };
  };

  // 1. Feedback
  const fb = await deliverSupportFeedback(
    {
      category: 'Settings / Account',
      subject: 'Brevo integration test',
      description: 'Confirming automated Brevo feedback dispatch with no patient identifiers.',
      contactEmail: 'clinician@example.invalid',
      submissionId: crypto.randomUUID(),
    },
    { env: BREVO_ENV, userId: 'u1', fetcher: mockFetcher }
  );
  assert.equal(fb.status, 202);
  assert.equal(fb.provider, 'brevo');
  assert.equal(fb.message, 'Feedback sent successfully.');
  assert.equal(requests[0].url, BREVO_ENDPOINT);
  assert.equal(requests[0].headers['api-key'], BREVO_ENV.BREVO_API_KEY);
  assert.deepEqual(requests[0].body.to, [{ email: 'noacareissue@gmail.com' }]);
  assert.deepEqual(requests[0].body.sender, { name: 'NOACare Support', email: 'noacareissue@gmail.com' });
  assert.deepEqual(requests[0].body.replyTo, { email: 'clinician@example.invalid' });

  // 2. Password recovery OTP
  const otpRes = await sendPasswordRecoveryOtpEmail({
    to: 'doctor@example.invalid',
    fullName: 'Dr. Synthetic',
    otp: '654321',
    idempotencyKey: 'chal-1',
    env: BREVO_ENV,
    fetcher: mockFetcher,
  });
  assert.equal(otpRes.ok, true);
  assert.equal(otpRes.provider, 'brevo');
  assert.deepEqual(requests[1].body.to, [{ email: 'doctor@example.invalid' }]);
  assert.ok(requests[1].body.textContent.includes('654321'));

  // 3. Registration email verification
  const regRes = await sendRegistrationVerificationEmail({
    to: 'newuser@example.invalid',
    fullName: 'Dr. New',
    verificationUrl: 'https://noacare.example.invalid/verify?t=abc',
    env: BREVO_ENV,
    fetcher: mockFetcher,
  });
  assert.equal(regRes.ok, true);
  assert.ok(requests[2].body.htmlContent.includes('Verify email address'));

  // 4. Professional email change verification
  const chgRes = await sendEmailChangeVerificationEmail({
    to: 'updated@example.invalid',
    fullName: 'Dr. Updated',
    verificationUrl: 'https://noacare.example.invalid/confirm-email?t=xyz',
    env: BREVO_ENV,
    fetcher: mockFetcher,
  });
  assert.equal(chgRes.ok, true);
  assert.ok(requests[3].body.htmlContent.includes('Confirm new email'));

  // 5. Password change / recovery notification
  const notifyRes = await sendPasswordChangedNotificationEmail({
    to: 'doctor@example.invalid',
    fullName: 'Dr. Synthetic',
    method: 'email OTP password recovery',
    env: BREVO_ENV,
    fetcher: mockFetcher,
  });
  assert.equal(notifyRes.ok, true);
  assert.ok(requests[4].body.textContent.includes('email OTP password recovery'));
});

test('Brevo fails closed on HTTP error or missing messageId receipt', async () => {
  const errRes = await sendTransactionalEmail({
    to: 'doctor@example.invalid',
    subject: 'Test',
    text: 'Body',
    env: BREVO_ENV,
    fetcher: async () => ({ ok: false, status: 401, json: async () => ({}) }),
  });
  assert.equal(errRes.ok, false);
  assert.equal(errRes.status, 'PROVIDER_HTTP_401');

  const noId = await sendTransactionalEmail({
    to: 'doctor@example.invalid',
    subject: 'Test',
    text: 'Body',
    env: BREVO_ENV,
    fetcher: async () => ({ ok: true, status: 201, json: async () => ({}) }),
  });
  assert.equal(noId.ok, false);
  assert.equal(noId.status, 'MISSING_RECEIPT');
});
