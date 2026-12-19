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
  for (const label of [
    'My Profile',
    'Account & Security',
    'Clinical Preferences',
    'Appearance',
    'Feedback & Support',
    'Privacy & Legal',
    'Edit profile',
    'Save changes',
    'Cancel changes',
    'Change password',
    'Sign out from all devices',
    'Privacy policy',
    'Terms and conditions',
    'Clinical disclaimer',
    'About NOACare',
    '/auth/profile',
    '/auth/preferences',
    '/auth/change-password',
    '/auth/forgot-password',
    '/feedback',
  ]) {
    assert.ok(src.includes(label), `Missing SettingsWorkspace requirement: ${label}`);
  }
});

test('theme stylesheet supports light and dark tokens and is imported by main.jsx', () => {
  assert.match(read('src/main.jsx'), /theme-appearance\.css/);
  const css = read('src/ui/theme-appearance.css');
  assert.match(css, /\[data-theme="dark"\]/);
  assert.match(css, /\[data-theme="light"\]/);
});

test('existing static regex contracts in WorkspaceReferencePages and Dashboard stay intact', () => {
  const ref = read('src/components/WorkspaceReferencePages.jsx');
  assert.ok(ref.includes('apiFetch(`${API_BASE_URL}/patients`'));
  assert.ok(ref.includes('apiFetch(`${API_BASE_URL}/auth/session`'));
  assert.ok(ref.includes('NOACare integrated clinical workspace'));
  assert.doesNotMatch(ref, /localStorage|sessionStorage|method\s*:|\/admin\//);

  const dash = read('src/Dashboard.jsx');
  assert.equal((dash.match(/Help & Support/g) || []).length, 3);
  assert.match(dash, /activePage === 'Help & Support' && PILOT_MODE/);
});
