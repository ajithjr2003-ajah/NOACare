import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../src/components/PasswordRecovery.jsx', import.meta.url), 'utf8');

test('PasswordRecovery implements 3-step Email OTP workflow and preserves pilot/legacy modes', () => {
  for (const snippet of [
    '/auth/password-reset/request-otp',
    '/auth/password-reset/verify-otp',
    '/auth/password-reset/confirm',
    'Registered email',
    'Verify code',
    'New password',
    'autoComplete="one-time-code"',
    'inputMode="numeric"',
    'Resend code',
    'Change email',
    'Show',
    'Hide',
    'pilotMode',
    'legacy-reset',
    'migrationRehearsal',
  ]) {
    assert.ok(src.includes(snippet), `Missing PasswordRecovery requirement: ${snippet}`);
  }
  assert.equal(src.includes('mailto:'), false);
});
