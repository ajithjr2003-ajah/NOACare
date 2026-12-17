import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const css = read('./workspace.generated.css');
test('compiled Tailwind theme is imported by the existing entry stylesheet', () => {
  assert.match(read('../index.css'), /^@import "\.\/ui\/workspace\.generated\.css";/);
  assert.match(css, /tailwindcss v4\.1\.10/);
  assert.doesNotMatch(css, /@apply|@tailwind|@theme|@import|@property/);
});
test('presentation CSS is scoped and never hides or disables clinical content', () => {
  assert.doesNotMatch(css, /display\s*:\s*none|visibility\s*:\s*hidden|pointer-events\s*:|opacity\s*:|content\s*:|!important|:root|:host/);
  for (const block of css.matchAll(/([^{}]+)\{/g)) {
    const selector = block[1].trim();
    if (selector.startsWith('@media') || selector.startsWith('/*!')) continue;
    assert.ok(selector.replace(/\([^()]*\)/g, '').split(',').every(s => s.trim().startsWith('#root')), selector);
  }
});
test('existing keyboard focus, motion preference and region control hooks are present', () => {
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /nc-region-panel select/);
  assert.match(read('../components/AssessmentFrame.jsx'), /disabled=\{indiaOnly \|\| activeStep === 5\}/);
  assert.match(read('../components/AssessmentFrame.jsx'), /inert=\{saving\}/);
});
