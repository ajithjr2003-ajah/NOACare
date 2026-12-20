'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getFeedbackRateLimitKey } = require('../routes/feedback');
const { normalizePostgresConnectionString } = require('../config/db');
const { MAX_OTP_ATTEMPTS, RESEND_COOLDOWN_MS, OTP_TTL_MS } = require('../security/passwordRecoveryOtp');
const { validateIsolatedTarget } = require('../scripts/validate-isolated-neon-003.cjs');

test('feedback rate limiter isolates authenticated users and normalizes IPv4/IPv6 fallback keys', () => {
  assert.equal(getFeedbackRateLimitKey({ user: { id: '42' }, ip: '203.0.113.10' }), 'feedback:user:42');
  assert.equal(getFeedbackRateLimitKey({ user: { id: '99' }, ip: '203.0.113.10' }), 'feedback:user:99');
  assert.equal(getFeedbackRateLimitKey({ ip: '203.0.113.10' }), 'feedback:ip:203.0.113.10');

  // IPv6 addresses in the same /56 subnet normalize to the same key to prevent rotation bypass
  const ipv6A = getFeedbackRateLimitKey({ ip: '2001:db8:abcd:0012::1' });
  const ipv6B = getFeedbackRateLimitKey({ ip: '2001:db8:abcd:0012::9999' });
  assert.equal(ipv6A, ipv6B);
  assert.ok(ipv6A.startsWith('feedback:ip:'));
});

test('OTP abuse prevention constants remain strictly enforced', () => {
  assert.equal(MAX_OTP_ATTEMPTS, 5);
  assert.equal(RESEND_COOLDOWN_MS, 60 * 1000);
  assert.equal(OTP_TTL_MS, 5 * 60 * 1000);
});

test('normalizePostgresConnectionString upgrades remote sslmode to verify-full without dropping channel_binding', () => {
  const neonRequire = 'postgresql://user:pass@ep-test-123.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';
  const normalized = normalizePostgresConnectionString(neonRequire);
  const parsed = new URL(normalized);
  assert.equal(parsed.searchParams.get('sslmode'), 'verify-full');
  assert.equal(parsed.searchParams.get('channel_binding'), 'require');

  // Local URLs remain untouched
  const localUrl = 'postgresql://user:pass@127.0.0.1:5432/noacare_test';
  assert.equal(normalizePostgresConnectionString(localUrl), localUrl);

  // Already verify-full stays verify-full
  const verifyFull = 'postgresql://user:pass@ep-test-123.us-east-1.aws.neon.tech/neondb?sslmode=verify-full';
  assert.equal(new URL(normalizePostgresConnectionString(verifyFull)).searchParams.get('sslmode'), 'verify-full');
});

test('isolated Neon validator rejects missing, mismatched, wrong-branch, or production-matching hosts', () => {
  const base = {
    NOACARE_VALIDATION_DATABASE_URL: 'postgresql://u:p@ep-iso-123.us-east-1.aws.neon.tech/neondb?sslmode=require',
    NOACARE_VALIDATION_BRANCH: 'noacare-ui-settings-validation',
    NOACARE_VALIDATION_EXPECTED_HOST: 'ep-iso-123.us-east-1.aws.neon.tech',
  };
  assert.equal(validateIsolatedTarget(base).ok, true);
  assert.equal(validateIsolatedTarget({ ...base, NOACARE_VALIDATION_EXPECTED_HOST: 'ep-wrong.us-east-1.aws.neon.tech' }).ok, false);
  assert.equal(validateIsolatedTarget({ ...base, NOACARE_VALIDATION_EXPECTED_HOST: '' }).ok, false);
  assert.equal(validateIsolatedTarget({ ...base, NOACARE_VALIDATION_BRANCH: 'main' }).ok, false);
  assert.equal(validateIsolatedTarget({ ...base, DATABASE_URL: base.NOACARE_VALIDATION_DATABASE_URL }).ok, false);
});
