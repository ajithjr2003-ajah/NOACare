'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  RECIPIENT,
  validateFeedbackPayload,
  deliverSupportFeedback,
  clearRecentSubmissionsForTest,
} = require('../security/supportFeedback');

test('supportFeedback validates categories, optional contactEmail, PHI/secret screening', () => {
  const base = {
    category: 'Unit Conversion / Calculator',
    subject: 'Unit display check',
    description: 'Testing BMI display rounding to two decimal places across unit selections.',
    contactEmail: 'clinician@example.invalid',
    submissionId: crypto.randomUUID(),
    applicationVersion: '2.4.0-india-hybrid-stage7',
    buildId: 'settings-feedback-clinical-units-v1',
  };
  assert.equal(validateFeedbackPayload(base).valid, true);
  assert.equal(validateFeedbackPayload({ ...base, contactEmail: '' }).valid, true);
  assert.equal(validateFeedbackPayload({ ...base, contactEmail: 'not-an-email' }).valid, false);
  assert.equal(validateFeedbackPayload({ ...base, category: 'Invalid Category' }).valid, false);
  assert.equal(validateFeedbackPayload({ ...base, description: 'Patient ID: 12345 caused bug' }).valid, false);
  assert.equal(validateFeedbackPayload({ ...base, description: 'Token Bearer abcdefghijklmnop failed' }).valid, false);
});

test('supportFeedback fails closed when unconfigured or provider rejects, and blocks duplicates', async () => {
  clearRecentSubmissionsForTest();
  const payload = {
    category: 'Settings / Account',
    subject: 'Theme preference feedback',
    description: 'Dark theme preference saved cleanly after relogin in synthetic testing.',
    submissionId: crypto.randomUUID(),
  };

  // Unconfigured server -> 503
  const unconfigured = await deliverSupportFeedback(payload, { env: {}, userId: 'u1' });
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.success, false);

  // Provider 500 -> 502 (never reports fake success)
  const env = {
    NOACARE_FEEDBACK_API_KEY: 're_synthetic_valid_key_123456',
    NOACARE_FEEDBACK_FROM: 'onboarding@resend.dev',
  };
  const failed = await deliverSupportFeedback(payload, {
    env,
    userId: 'u1',
    fetcher: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  });
  assert.equal(failed.status, 502);
  assert.equal(failed.success, false);

  // Missing receipt id -> 502
  const missingReceipt = await deliverSupportFeedback(payload, {
    env,
    userId: 'u1',
    fetcher: async () => ({ ok: true, status: 200, json: async () => ({}) }),
  });
  assert.equal(missingReceipt.status, 502);
  assert.equal(missingReceipt.success, false);

  // Accepted by provider -> 202 and sends strictly to noacareissue@gmail.com
  let capturedBody = null;
  const accepted = await deliverSupportFeedback(payload, {
    env,
    userId: 'u1',
    fetcher: async (url, init) => {
      assert.equal(url, 'https://api.resend.com/emails');
      capturedBody = JSON.parse(init.body);
      return { ok: true, status: 200, json: async () => ({ id: 'msg_synth_001' }) };
    },
  });
  assert.equal(accepted.status, 202);
  assert.equal(accepted.success, true);
  assert.deepEqual(capturedBody.to, [RECIPIENT]);

  // Duplicate submission -> 409 blocked
  const duplicate = await deliverSupportFeedback(payload, {
    env,
    userId: 'u1',
    fetcher: async () => { throw new Error('Should not invoke provider on duplicate'); },
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.duplicate, true);
});
