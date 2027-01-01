'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {
  getAdminMfaCookieName,
  computeSessionBinding,
  signAdminMfaToken,
  readVerifiedMfaTimestamp,
} = require('../middleware/requireAdminMfa');

test('1.32: MFA verification cookie is bound to the active session token', () => {
  const secret = crypto.randomBytes(32).toString('hex');
  const env = { NODE_ENV: 'production', JWT_SECRET: secret };
  const sessionA = 'session_token_alpha_123456';
  const sessionB = 'session_token_bravo_789012';
  const reqA = { user: { id: '1', tokenVersion: 0 }, headers: { cookie: `__Host-noacare_session=${sessionA}` } };
  const bindingA = computeSessionBinding(reqA, env);
  assert.match(bindingA, /^[0-9a-f]{64}$/);

  const mfaCookieName = getAdminMfaCookieName(env);
  const mfaToken = signAdminMfaToken({
    userId: '1',
    tokenVersion: 0,
    sessionBinding: bindingA,
    verifiedAtMs: Date.now(),
    secret,
  });

  // Same session succeeds
  const reqASame = {
    user: { id: '1', tokenVersion: 0 },
    headers: { cookie: `__Host-noacare_session=${sessionA}; ${mfaCookieName}=${encodeURIComponent(mfaToken)}` },
  };
  assert.ok(readVerifiedMfaTimestamp(reqASame, env) > 0);

  // Different session with copied MFA cookie is rejected
  const reqBStolen = {
    user: { id: '1', tokenVersion: 0 },
    headers: { cookie: `__Host-noacare_session=${sessionB}; ${mfaCookieName}=${encodeURIComponent(mfaToken)}` },
  };
  assert.equal(readVerifiedMfaTimestamp(reqBStolen, env), null);

  // Missing session binding (sb) claim is rejected unconditionally
  const unboundToken = signAdminMfaToken({
    userId: '1',
    tokenVersion: 0,
    sessionBinding: null,
    verifiedAtMs: Date.now(),
    secret,
  });
  const reqUnbound = {
    user: { id: '1', tokenVersion: 0 },
    headers: { cookie: `__Host-noacare_session=${sessionA}; ${mfaCookieName}=${encodeURIComponent(unboundToken)}` },
  };
  assert.equal(readVerifiedMfaTimestamp(reqUnbound, env), null);
});

test('1.32: AdminMfaPanel is integrated in both standard and pilot administrator views', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../frontend/src/Dashboard.jsx'), 'utf8');
  const panels = src.match(/<AdminMfaPanel \/>/g) || [];
  assert.equal(panels.length, 2, 'Expected AdminMfaPanel in both standard and pilot admin views');
});

test('1.32: admin identity discovery is placed before MFA gate while privileged routes remain gated', () => {
  const src = fs.readFileSync(path.join(__dirname, '../routes/adminAccounts.js'), 'utf8');
  const accessIdx = src.indexOf('router.get("/access"');
  const gateIdx = src.indexOf('router.use(requireAdminMfa())');
  const pendingIdx = src.indexOf('router.get("/accounts/pending"');
  const decisionIdx = src.indexOf('router.post("/accounts/:accountId/decision"');
  assert.ok(accessIdx > 0 && gateIdx > accessIdx, 'GET /access must precede requireAdminMfa gate');
  assert.ok(pendingIdx > gateIdx && decisionIdx > gateIdx, 'Privileged admin routes must sit behind requireAdminMfa gate');
});

test('1.32: logout and logout-all clear the admin MFA cookie explicitly', () => {
  const src = fs.readFileSync(path.join(__dirname, '../routes/auth.js'), 'utf8');
  const matches = src.match(/getAdminMfaCookieName\(\),\s*getAdminMfaCookieClearOptions\(\)/g) || [];
  assert.equal(matches.length, 2, 'Both /logout-all and /logout must clear admin MFA cookie');
});

test('1.32: concurrent revocation and recovery rotation acquire per-admin FOR UPDATE lock', () => {
  const src = fs.readFileSync(path.join(__dirname, '../security/adminMfaService.js'), 'utf8');
  const locks = src.match(/SELECT id FROM public\.healthcare_professionals WHERE id = \$1 FOR UPDATE/g) || [];
  assert.ok(locks.length >= 2, 'Expected per-admin FOR UPDATE locks in revocation and recovery-code rotation');
});

test('1.32: admin MFA route enforces configured allowed origins and existing-factor step-up', () => {
  const src = fs.readFileSync(path.join(__dirname, '../routes/adminMfa.js'), 'utf8');
  assert.match(src, /getAllowedOrigins\(process\.env\)/);
  assert.match(src, /ADMIN_MFA_STEP_UP_REQUIRED/);
  assert.match(src, /computeSessionBinding\(req\)/);
});
