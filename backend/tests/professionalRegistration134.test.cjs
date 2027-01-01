'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateProductionEnv } = require('../config/validateProductionEnv');
const { NEW_REGISTRATION_STATUS, getInactiveAccountMessage } = require('../security/accountStatus');
const { getSessionCookieName, getSessionCookieOptions } = require('../security/sessionCookies');

test('1.34: healthcare-professional registration requires role, registrationNumber, and country without SELF-REGISTERED fallback', () => {
  const src = fs.readFileSync(path.join(__dirname, '../routes/auth.js'), 'utf8');
  assert.ok(!src.includes('SELF-REGISTERED'), 'Generic SELF-REGISTERED fallback must be removed');
  assert.ok(!src.includes('Self-registered account'), 'Generic Self-registered account fallback must be removed');
  assert.match(src, /\(!pilotConfig && \(!professionRole \|\| !registrationNumber \|\| !country\)\)/);
  assert.equal(NEW_REGISTRATION_STATUS, 'active');
  assert.match(getInactiveAccountMessage('suspended'), /suspended or disabled/i);
  assert.match(getInactiveAccountMessage('disabled'), /suspended or disabled/i);
});

test('1.34: all retired /api/admin endpoints return fail-closed HTTP 410 with Cache-Control no-store', () => {
  const src = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  assert.match(src, /app\.use\("\/api\/admin"/);
  assert.match(src, /res\.status\(410\)\.json\(/);
  assert.match(src, /ADMIN_WORKFLOW_RETIRED/);
  assert.match(src, /Cache-Control",\s*"no-store"/);
});

test('1.34: production env enforces sslmode=verify-full and keeps NOACARE_ADMIN_USER_IDS optional', () => {
  const valid = {
    NODE_ENV: 'production',
    JWT_SECRET: 'b'.repeat(40),
    DATABASE_URL: 'postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=verify-full',
    FRONTEND_URL: 'https://noacare.vercel.app',
  };
  assert.equal(validateProductionEnv(valid), true);
  assert.throws(() => validateProductionEnv({
    ...valid,
    DATABASE_URL: 'postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require',
  }));
});

test('1.34: session cookies use __Host- prefix, HttpOnly, Secure, and SameSite=Lax in production', () => {
  const env = { NODE_ENV: 'production' };
  assert.equal(getSessionCookieName(env), '__Host-noacare_session');
  const opts = getSessionCookieOptions(env);
  assert.equal(opts.httpOnly, true);
  assert.equal(opts.secure, true);
  assert.equal(opts.sameSite, 'lax');
  assert.equal(opts.path, '/');
});

test('1.34: Dashboard contains no Admin, Super Admin, or Account Verification UI', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../frontend/src/Dashboard.jsx'), 'utf8');
  assert.ok(!src.includes('/admin/access'));
  assert.ok(!src.includes('AdminMfaPanel'));
  assert.ok(!src.includes('PilotAdminPage'));
  assert.ok(!src.includes('HeldRecoveryIssue'));
  assert.ok(!src.includes("'Account Verification'"));
  assert.ok(!src.includes("'Super Admin'"));
});
