import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (rel) => fs.readFileSync(new URL('../' + rel, import.meta.url), 'utf8');

test('Inter font and centralized clinical design system are wired', () => {
  const html = read('index.html');
  assert.match(html, /family=Inter/);

  const main = read('src/main.jsx');
  assert.match(main, /theme-appearance\.css/);
  assert.match(main, /clinical-design-system\.css/);

  const css = read('src/ui/clinical-design-system.css');
  for (const token of [
    '--nc-font-sans',
    '--nc-navy-900',
    '--nc-teal-700',
    '--nc-danger-border',
    ':root[data-theme="light"]',
    ':focus-visible',
    'prefers-reduced-motion',
    '@media (max-width: 900px)',
    '@media (max-width: 640px)',
  ]) {
    assert.ok(css.includes(token), `Missing design token/rule: ${token}`);
  }
  assert.equal(css.includes(':root[data-theme="dark"]'), false);
});

test('Dashboard displays required CDSS disclaimer and preserves navigation invariants', () => {
  const dash = read('src/Dashboard.jsx');
  assert.ok(
    dash.includes('This is a clinical decision support tool, not a prescribing order or clinical approval.'),
    'Missing required CDSS disclaimer in Dashboard footer'
  );
  assert.equal((dash.match(/Help & Support/g) || []).length, 3);
  assert.match(dash, /activePage === 'Help & Support' && PILOT_MODE/);
});

test('Light-only theme covers settings tabs, buttons, metadata cards and legal modals', () => {
  const css = read('src/ui/theme-appearance.css');
  assert.match(css, /\.nc-settings-tab\[aria-selected="true"\]/);
  assert.match(css, /\.nc-btn-secondary/);
  assert.match(css, /\.nc-legal-modal/);
  assert.match(css, /\.nc-meta-dl div/);
  assert.equal(css.includes(':root[data-theme="dark"]'), false);
});
