import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/MedicationDetails.jsx', import.meta.url), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('Update21: lint treats all warnings as failures for subsequent master releases', () => {
  assert.equal(pkg.scripts.lint, 'eslint . --max-warnings 0');
});

test('Update21: Rivaroxaban interaction flag normalization is memoized on clinical inputs', () => {
  assert.match(source, /const rivaroxabanDdiFlags = useMemo\(\(\) => \{/);
  assert.match(source, /\}, \[rivaroxabanReview, medications\]\);/);
});

test('Update21: combined DDI alert list is memoized and its dependency list tracks pending medicine entry', () => {
  assert.match(source, /const combinedInteractionAlerts = useMemo\(\(\) => \[([\s\S]*?)PENDING_MEDICATION_UNRECONCILED/);
  assert.match(source, /\], \[isRivaroxabanForReview, interactionReview\.alerts, rivaroxabanDdiFlags,\s*medications, pendingMedicationIssue\]\);/);
});

test('Update21: UI draft synchronization still publishes the same merged alerts, never an unmerged review', () => {
  assert.match(source, /interactionReviewRef\.current = \{ \.\.\.boundInteractionReview, alerts: combinedInteractionAlerts \};/);
  assert.match(source, /\[onDraftChange, boundInteractionReview, combinedInteractionAlerts, rivaroxabanReview,/);
});

test('Update21: pending medication review alert remains non-informational and dose suppression unchanged', () => {
  assert.match(source, /code: 'PENDING_MEDICATION_UNRECONCILED',[\s\S]*?severity: 'REVIEW'/);
  assert.match(source, /if \(!pendingMedicationIssue\) return reviewed;/);
  assert.match(source, /screeningStatus: pendingMedicationIssue \? 'INCOMPLETE'/);
});

// Update21R: catches the exact unresolved JSX identifier reported by Windows ESLint.
test('Update21R: Rivaroxaban DDI code set is declared once at module scope', () => {
  const declaration = source.indexOf('const rivaroxabanDdiCodes = new Set(');
  const component = source.indexOf('function MedicationDetails(');
  assert.ok(declaration > 0 && component > declaration, 'DDI code set must be visible to JSX');
  assert.equal((source.match(/const rivaroxabanDdiCodes = new Set\(/g) || []).length, 1);
});

test('Update21R: memoized DDI flags and displayed non-DDI flags reuse the shared set', () => {
  assert.match(source, /\.filter\(\(flag\) => rivaroxabanDdiCodes\.has\(flag\.code\)\)/);
  assert.equal((source.match(/!rivaroxabanDdiCodes\.has\(flag\.code\)/g) || []).length, 2);
});
