import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DASHBOARD_EXIT_ACTIONS,
  decideDashboardExit,
} from './saveBeforeDashboard.mjs';

test('decideDashboardExit waits whenever a save is already in flight', () => {
  const res = decideDashboardExit({ saveInFlight: true, needsSave: true, canServerSave: true, online: true });
  assert.equal(res.action, DASHBOARD_EXIT_ACTIONS.WAIT_FOR_SAVE);
  assert.match(res.message, /Wait for the current save/i);
});

test('decideDashboardExit navigates cleanly when there are no unsaved edits', () => {
  const res = decideDashboardExit({ saveInFlight: false, needsSave: false, canServerSave: false, online: false });
  assert.equal(res.action, DASHBOARD_EXIT_ACTIONS.NAVIGATE_CLEAN);
});

test('decideDashboardExit saves before navigating when online with a server-backed draft', () => {
  const res = decideDashboardExit({ saveInFlight: false, needsSave: true, canServerSave: true, online: true });
  assert.equal(res.action, DASHBOARD_EXIT_ACTIONS.SAVE_THEN_NAVIGATE);
  assert.match(res.message, /Saving current draft/i);
});

test('decideDashboardExit warns explicitly when offline or draft is unregistered', () => {
  const offline = decideDashboardExit({ saveInFlight: false, needsSave: true, canServerSave: true, online: false });
  assert.equal(offline.action, DASHBOARD_EXIT_ACTIONS.CONFIRM_OFFLINE_OR_UNREGISTERED);
  assert.match(offline.message, /offline/i);

  const unregistered = decideDashboardExit({ saveInFlight: false, needsSave: true, canServerSave: false, online: true });
  assert.equal(unregistered.action, DASHBOARD_EXIT_ACTIONS.CONFIRM_OFFLINE_OR_UNREGISTERED);
  assert.match(unregistered.message, /not reached the server/i);
});

test('AssessmentFrame brand logo and NOACare wordmark are wired as one clickable save-and-exit button without unnecessary divider', () => {
  const frameSrc = fs.readFileSync(new URL('../components/AssessmentFrame.jsx', import.meta.url), 'utf8');
  assert.match(frameSrc, /className="nc-brand-button"[\s\S]*?onClick=\{onExit\}/);
  assert.match(frameSrc, /className="nc-brand-logo-img"/);
  assert.doesNotMatch(frameSrc, /nc-brand-divider/);
  assert.match(frameSrc, /className="nc-brand-wordmark"/);

  const appSrc = fs.readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
  assert.match(appSrc, /pendingDashboardExit\.current\s*=\s*true/);
  assert.match(appSrc, /setPage\('dashboard'\)/);
});
