import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { APP_METADATA } from '../config/appMetadata.mjs';

const read = (rel) => fs.readFileSync(new URL('../../' + rel, import.meta.url), 'utf8');

test('appMetadata reports honest versioning and pending clinical release status', () => {
  assert.equal(APP_METADATA.supportEmail, 'noacareissue@gmail.com');
  assert.equal(APP_METADATA.clinicalEngineVersion, '2.4.0-india-hybrid-stage7');
  assert.match(APP_METADATA.clinicalReleaseStatus, /Pending independent clinical release/i);
});

test('SettingsWorkspace provides all required Settings, Feedback, Legal and Appearance sections', () => {
  const src = read('src/components/SettingsWorkspace.jsx');
  const legal = read('src/components/legalDocuments.mjs');
  for (const label of [
    'My Profile',
    'Account & Security',
    'Clinical Preferences',
    'Feedback & Support',
    'Privacy & Legal',
    'About NOACare',
    'Sign out',
    'Edit profile',
    'Save changes',
    'Cancel changes',
    'Change password',
    'Sign out from all devices',
    '/auth/profile',
    '/auth/preferences',
    '/auth/change-password',
    '/auth/logout',
    'await onReauthenticate(true)',
    '/feedback',
  ]) {
    assert.ok(src.includes(label), `Missing SettingsWorkspace requirement: ${label}`);
  }
  const recovery = read('src/components/PasswordRecovery.jsx');
  for (const route of ['request-otp', 'verify-otp', 'confirm']) {
    assert.ok(recovery.includes('/auth/password-reset/' + route));
    assert.ok(read('../backend/routes/auth.js').includes('/password-reset/' + route));
  }
  assert.match(read('src/App.jsx'), /if \(recover\) setPage\('recover'\)/);
  for (const title of ['Privacy Policy', 'Terms and Conditions', 'Clinical Disclaimer']) {
    assert.ok(legal.includes(title), `Missing legal document: ${title}`);
  }
});

test('theme stylesheet supports light-only tokens and is imported by main.jsx', () => {
  assert.match(read('src/main.jsx'), /theme-appearance\.css/);
  const css = read('src/ui/theme-appearance.css');
  assert.match(css, /\[data-theme="light"\]/);
  assert.equal(css.includes('[data-theme="dark"]'), false);
});

test('existing static regex contracts in WorkspaceReferencePages and Dashboard stay intact', () => {
  const ref = read('src/components/WorkspaceReferencePages.jsx');
  assert.ok(ref.includes('apiFetch(`${API_BASE_URL}/patients/reports`'));
  assert.equal(ref.includes('Session check'), false);
  assert.equal(ref.includes('Access and deployment status'), false);
  assert.doesNotMatch(ref, /localStorage|sessionStorage|method\s*:|\/admin\//);

  const dash = read('src/Dashboard.jsx');
  assert.equal((dash.match(/Help & Support/g) || []).length, 3);
  assert.match(dash, /activePage === 'Help & Support' && PILOT_MODE/);
});
