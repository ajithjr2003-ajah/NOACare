'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateProductionEnv } = require('../config/validateProductionEnv');
const { NEW_REGISTRATION_STATUS, getInactiveAccountMessage } = require('../security/accountStatus');

test('1.33: server retires all /api/admin routes with fail-closed 410 and no-store', () => {
  const src = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  assert.match(src, /app\.use\("\/api\/admin"/);
  assert.match(src, /res\.status\(410\)\.json\(/);
  assert.match(src, /ADMIN_WORKFLOW_RETIRED/);
  assert.match(src, /Cache-Control",\s*"no-store"/);
  assert.ok(!src.includes('require("./routes/adminAccounts")'), 'adminAccounts route must not be mounted');
  assert.ok(!src.includes('require("./routes/pilotAdmin.cjs")'), 'pilotAdmin route must not be mounted');
  assert.ok(!src.includes('require("./routes/adminMfa")'), 'adminMfa route must not be mounted');
});

test('1.33: validateProductionEnv no longer requires NOACARE_ADMIN_USER_IDS', () => {
  const baseEnv = {
    NODE_ENV: 'production',
    JWT_SECRET: 'a'.repeat(40),
    DATABASE_URL: 'postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=verify-full',
    FRONTEND_URL: 'https://noacare.vercel.app',
  };
  assert.equal(validateProductionEnv(baseEnv), true);
  assert.throws(() => validateProductionEnv({ ...baseEnv, NOACARE_ADMIN_USER_IDS: 'not-an-id' }));
  assert.equal(validateProductionEnv({ ...baseEnv, NOACARE_ADMIN_USER_IDS: '1,2' }), true);
});

test('1.33: public self-registration activates accounts automatically while keeping suspended/disabled blocked', () => {
  assert.equal(NEW_REGISTRATION_STATUS, 'active');
  assert.match(getInactiveAccountMessage('suspended'), /suspended or disabled/i);
  assert.match(getInactiveAccountMessage('disabled'), /suspended or disabled/i);
});

test('1.33: Dashboard removes Admin, Super Admin, Account Verification, and AdminMfaPanel UI', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../frontend/src/Dashboard.jsx'), 'utf8');
  assert.ok(!src.includes('/admin/access'));
  assert.ok(!src.includes('AdminMfaPanel'));
  assert.ok(!src.includes('PilotAdminPage'));
  assert.ok(!src.includes("'Account Verification'"));
  assert.ok(!src.includes("'Super Admin'"));
});
