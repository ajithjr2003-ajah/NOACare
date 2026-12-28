import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('NOACare 1.14 design-system.css enforces authoritative light-only clinical tokens and accessibility', () => {
  const css = fs.readFileSync(new URL('../design-system.css', import.meta.url), 'utf8');
  for (const token of [
    '--nc-navy: #163665',
    '--nc-primary: #1769AA',
    '--nc-info: #175CD3',
    '--nc-muted: #52647B',
    '--nc-page: #F5F7FA',
    '--nc-surface: #FFFFFF',
    '--nc-border: #DCE4ED',
    '--nc-success: #167047',
    '--nc-warning: #946200',
    '--nc-danger: #B42318',
    'Inter',
    ':focus-visible',
    'prefers-reduced-motion: reduce',
  ]) {
    assert.ok(css.includes(token), `Missing expected design-system token/rule: ${token}`);
  }
});

test('NOACare 1.14 OfflineWorkspacePanel uses accessible 4-tab clinical layout and preserves safety gates', () => {
  const jsx = fs.readFileSync(new URL('../components/OfflineWorkspacePanel.jsx', import.meta.url), 'utf8');
  assert.match(jsx, /role="tablist"/);
  assert.match(jsx, /role="tab"/);
  assert.match(jsx, /aria-selected=/);
  assert.match(jsx, /role="tabpanel"/);
  assert.match(jsx, /event\.key === 'Escape'/);
  assert.match(jsx, /Counselling & Evidence/);
  assert.match(jsx, /Vault & Reports/);
  assert.match(jsx, /nc-offline-pill/);
  assert.match(jsx, /clinicalReleaseAuthorization/);
  assert.match(jsx, /Synthetic \/ Research Mode Only/);
  assert.match(jsx, /Retained Indian Evidence Gaps/);
});

test('NOACare 1.14 service worker and offlineEngineVersion agree on noacare-static-v1.14', () => {
  const sw = fs.readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
  const engineVer = fs.readFileSync(new URL('./offlineEngineVersion.mjs', import.meta.url), 'utf8');
  assert.match(sw, /const CACHE_VERSION = 'noacare-static-v1\.14';/);
  assert.match(engineVer, /export const OFFLINE_CACHE_VERSION = 'noacare-static-v1\.14';/);
  assert.match(sw, /'\/sw-bootstrap\.js'/);
});
