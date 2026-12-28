import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DATE_RANGE_PRESETS,
  resolveDateRange,
  filterAssessments,
  computeDescriptiveAnalytics,
  sanitizeReportFilename,
  verifyHistoricalSnapshotIntegrity,
} from './dashboardAnalytics116.mjs';
import { buildOfflineClinicalReportHtml } from './offlineReportGenerator.mjs';
import { evaluateNoacareOffline } from './offlineEngineVersion.mjs';

test('NOACare 1.16 analytics date-range presets and combined filters stay accurate without double-counting', () => {
  const records = [
    { patientId: 'P1', date: '2026-12-27', indication: 'NVAF', anticoagulant: 'Apixaban', status: 'COMPLETED' },
    { patientId: 'P1', date: '2026-12-20', indication: 'NVAF', anticoagulant: 'Apixaban', status: 'REVIEW_REQUIRED' },
    { patientId: 'P2', date: '2026-12-01', indication: 'DVT', anticoagulant: 'Rivaroxaban', status: 'DRAFT' },
    { patientId: 'P3', date: '2026-08-15', indication: 'PE', anticoagulant: 'Dabigatran', status: 'FINALIZED' },
  ];

  const r7 = resolveDateRange({ preset: DATE_RANGE_PRESETS.LAST_7_DAYS, nowDate: '2026-12-28' });
  assert.equal(r7.start, '2026-12-22');
  assert.equal(r7.end, '2026-12-28');

  const all = computeDescriptiveAnalytics(records);
  assert.equal(all.metricBasis, 'DESCRIPTIVE_ASSESSMENT_COUNTS_NOT_CLINICAL_OUTCOMES');
  assert.equal(all.totalAssessments, 4);
  assert.equal(all.distinctPatients, 3);
  assert.equal(all.completedAssessments, 2);
  assert.equal(all.draftAssessments, 1);
  assert.equal(all.reviewRequiredAssessments, 1);

  const last30 = filterAssessments(records, { preset: DATE_RANGE_PRESETS.LAST_30_DAYS, nowDate: '2026-12-28', indication: 'NVAF' });
  assert.equal(last30.length, 2);
  const customEmpty = filterAssessments(records, { preset: DATE_RANGE_PRESETS.CUSTOM, startDate: '2025-01-01', endDate: '2025-01-31' });
  assert.equal(customEmpty.length, 0);
});

test('NOACare 1.16 sanitizeReportFilename blocks path traversal and reserved characters', () => {
  assert.equal(sanitizeReportFilename('../../etc/passwd', 'pdf'), 'etc-passwd.pdf');
  assert.equal(sanitizeReportFilename('SYN:001*<script>', 'html'), 'SYN-001-script.html');
  assert.equal(sanitizeReportFilename('   ', 'pdf'), 'noacare-report.pdf');
});

test('NOACare 1.16 verifyHistoricalSnapshotIntegrity rejects incomplete snapshots', () => {
  assert.deepEqual(
    verifyHistoricalSnapshotIntegrity({ assessmentId: 'A1', version: 2, engineVersion: '2.4.0', inputDigest: 'abc', timestamp: '2026-12-28T00:00:00Z' }),
    { valid: true, missing: [] }
  );
  const bad = verifyHistoricalSnapshotIntegrity({ assessmentId: 'A1' });
  assert.equal(bad.valid, false);
  assert.ok(bad.missing.includes('engineVersion'));
  assert.ok(bad.missing.includes('inputDigest'));
});

test('NOACare 1.16 A4 report CSS includes @page A4, repeating thead, and row break protection', () => {
  const res = evaluateNoacareOffline({
    patient: { age: '64', sex: 'Male', weight: '72', height: '170', creatinine: '0.9', liverStatus: 'Normal' },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No' },
    laboratoryVitals: { serumCreatinine: '0.9', activeBleeding: 'No' },
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  });
  const html = buildOfflineClinicalReportHtml({ offlineResult: res, label: 'SYN-116-A4', isFictional: true });
  assert.match(html, /@page\s*\{\s*size:\s*A4;/);
  assert.match(html, /thead\s*\{\s*display:\s*table-header-group;/);
  assert.match(html, /break-inside:\s*avoid;/);
  assert.doesNotMatch(html, /https?:\/\//i);
});

test('NOACare 1.16 service worker and offlineEngineVersion agree on noacare-static-v1.17', () => {
  const sw = fs.readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
  const engineVer = fs.readFileSync(new URL('./offlineEngineVersion.mjs', import.meta.url), 'utf8');
  assert.match(sw, /const CACHE_VERSION = 'noacare-static-v1\.17';/);
  assert.match(engineVer, /export const OFFLINE_CACHE_VERSION = 'noacare-static-v1\.17';/);
});
