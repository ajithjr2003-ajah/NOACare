import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DASHBOARD_EXIT_ACTIONS, decideDashboardExit } from './saveBeforeDashboard.mjs';

test('NOACare 1.17 Dashboard topbar logo is an accessible button that skips redundant Home navigation', () => {
  const dash = fs.readFileSync(new URL('../Dashboard.jsx', import.meta.url), 'utf8');
  assert.match(dash, /className="topbar-brand topbar-brand-button"/);
  assert.match(dash, /aria-label="Go to NOACare dashboard"/);
  assert.match(dash, /if \(activePage !== 'Home'\) openPage\('Home'\);/);
  assert.match(dash, /setProfileOpen\(false\);/);
});

test('NOACare 1.17 Dashboard CSS styles .topbar-brand-button with pointer cursor and focus-visible ring', () => {
  const css = fs.readFileSync(new URL('../Dashboard.css', import.meta.url), 'utf8');
  assert.match(css, /\.topbar-brand-button\s*\{/);
  assert.match(css, /cursor:\s*pointer;/);
  assert.match(css, /\.topbar-brand-button:focus-visible\s*\{/);
});

test('NOACare 1.17 AssessmentFrame routes all 5 assessment steps through safe goToDashboard exit handler', () => {
  const app = fs.readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
  const matches = app.match(/onExit=\{goToDashboard\}/g) || [];
  assert.equal(matches.length, 5);
  const frame = fs.readFileSync(new URL('../components/AssessmentFrame.jsx', import.meta.url), 'utf8');
  assert.match(frame, /className="nc-brand-button"/);
  assert.match(frame, /onClick=\{onExit\}/);
});

test('NOACare 1.17 decideDashboardExit handles in-flight save, dirty save, offline warning, and clean exit', () => {
  assert.equal(
    decideDashboardExit({ saveInFlight: true, needsSave: true, canServerSave: true, online: true }).action,
    DASHBOARD_EXIT_ACTIONS.WAIT_FOR_SAVE
  );
  assert.equal(
    decideDashboardExit({ saveInFlight: false, needsSave: true, canServerSave: true, online: true }).action,
    DASHBOARD_EXIT_ACTIONS.SAVE_THEN_NAVIGATE
  );
  assert.equal(
    decideDashboardExit({ saveInFlight: false, needsSave: true, canServerSave: true, online: false }).action,
    DASHBOARD_EXIT_ACTIONS.CONFIRM_OFFLINE_OR_UNREGISTERED
  );
  assert.equal(
    decideDashboardExit({ saveInFlight: false, needsSave: false, canServerSave: true, online: true }).action,
    DASHBOARD_EXIT_ACTIONS.NAVIGATE_CLEAN
  );
});

test('NOACare 1.17 service worker and offlineEngineVersion agree on noacare-static-v1.17', () => {
  const sw = fs.readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
  const engineVer = fs.readFileSync(new URL('./offlineEngineVersion.mjs', import.meta.url), 'utf8');
  assert.match(sw, /const CACHE_VERSION = 'noacare-static-v1\.17';/);
  assert.match(engineVer, /export const OFFLINE_CACHE_VERSION = 'noacare-static-v1\.17';/);
});
