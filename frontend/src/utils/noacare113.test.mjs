import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  searchIndianMedications,
  detectDuplicateActiveIngredients,
} from '../components/indianMedicationSearch113.mjs';
import {
  getNoacCounselling,
  listAllNoacCounselling,
} from '../components/noacCounselling113.mjs';
import {
  FOLLOW_UP_STATUSES,
  classifyFollowUpStatus,
  computeMeasurementTrend,
  buildLongitudinalTimeline,
} from '../components/longitudinalMonitoring113.mjs';
import { queryEvidenceLibrary } from '../components/evidenceLibraryIndex113.mjs';

test('Intelligent Indian medication search supports brand, generic, typo-tolerance, and unknown fail-safe', () => {
  const ecosprin = searchIndianMedications('Ecosprin');
  assert.ok(ecosprin.matches.length > 0);
  assert.equal(ecosprin.matches[0].activeIngredient, 'aspirin');
  assert.equal(ecosprin.unknownRequiresReview, false);

  const typo = searchIndianMedications('ketokonazole');
  assert.ok(typo.matches.some((m) => m.activeIngredient === 'ketoconazole'));

  const unknown = searchIndianMedications('UnverifiedBrandXYZ999');
  assert.equal(unknown.matches.length, 0);
  assert.equal(unknown.unknownRequiresReview, true);
  assert.match(unknown.note, /Never assume safe/i);

  const dups = detectDuplicateActiveIngredients(['Ecosprin', 'Loprin', 'Paracetamol']);
  assert.equal(dups.length, 1);
  assert.equal(dups[0].ingredient, 'aspirin');
});

test('NOAC counselling catalog keeps each drug distinct and flags Edoxaban India evidence gap', () => {
  const all = listAllNoacCounselling();
  assert.equal(all.length, 4);
  assert.match(getNoacCounselling('rivaroxaban').foodRequirement, /MUST be taken with food/i);
  assert.match(getNoacCounselling('dabigatran').administration, /WHOLE/i);
  assert.match(getNoacCounselling('dabigatran').missedDose, /6 hours/i);
  assert.match(getNoacCounselling('apixaban').missedDose, /twice-daily/i);
  assert.equal(getNoacCounselling('edoxaban').evidenceStatus, 'EVIDENCE_GAP_CONTROLLED_INDIA_PI_PENDING');
  assert.equal(getNoacCounselling('unknown-drug'), null);
});

test('Longitudinal monitoring classifies follow-ups accurately and rejects unit/method mismatches', () => {
  assert.equal(classifyFollowUpStatus({ scheduledDate: '2026-12-01', nowDate: '2026-12-27' }), FOLLOW_UP_STATUSES.OVERDUE);
  assert.equal(classifyFollowUpStatus({ scheduledDate: '2027-01-15', nowDate: '2026-12-27' }), FOLLOW_UP_STATUSES.SCHEDULED);
  assert.equal(classifyFollowUpStatus({ scheduledDate: '2026-12-01', completed: true }), FOLLOW_UP_STATUSES.COMPLETED);
  assert.equal(classifyFollowUpStatus({ scheduledDate: '2026-12-01', cancelled: true }), FOLLOW_UP_STATUSES.CANCELLED);

  const unitMismatch = computeMeasurementTrend({ previous: 1.0, current: 88, unitPrevious: 'mg/dL', unitCurrent: 'µmol/L' });
  assert.equal(unitMismatch.comparable, false);
  assert.equal(unitMismatch.reason, 'UNIT_MISMATCH');

  const methodMismatch = computeMeasurementTrend({
    previous: 65, current: 60, unitPrevious: 'mL/min', unitCurrent: 'mL/min',
    methodPrevious: 'Cockcroft-Gault', methodCurrent: 'CKD-EPI',
  });
  assert.equal(methodMismatch.comparable, false);
  assert.equal(methodMismatch.reason, 'METHODOLOGY_MISMATCH');

  const timeline = buildLongitudinalTimeline([
    { id: 'v2', date: '2026-12-20', crclMlMin: 58, weightKg: 70 },
    { id: 'v1', date: '2026-11-20', crclMlMin: 66, weightKg: 72 },
  ]);
  assert.equal(timeline[0].id, 'v1');
  assert.equal(timeline[1].crclTrend.delta, -8);
  assert.equal(timeline[1].crclTrend.direction, 'DECREASED');
  assert.equal(timeline[1].weightTrend.delta, -2);
});

test('Clinical evidence library filters authoritative rules and surfaces all 4 retained evidence gaps', () => {
  const all = queryEvidenceLibrary();
  assert.ok(all.totalCatalogRules > 0);
  assert.equal(all.evidenceGaps.length, 4);

  const apix = queryEvidenceLibrary({ drug: 'apixaban', indication: 'NVAF' });
  assert.ok(apix.matchedCount > 0);
  assert.ok(apix.rules.every((r) => String(r.activeIngredient).toLowerCase().includes('apixaban')));
});

test('OfflineWorkspacePanel integrates 1.13 medication search, duplicate alert, counselling, and evidence library', () => {
  const src = fs.readFileSync(new URL('../components/OfflineWorkspacePanel.jsx', import.meta.url), 'utf8');
  assert.match(src, /searchIndianMedications/);
  assert.match(src, /detectDuplicateActiveIngredients/);
  assert.match(src, /listAllNoacCounselling/);
  assert.match(src, /queryEvidenceLibrary/);
});

test('Landing startup auto-registers service worker via CSP-safe sw-bootstrap.js and precaches it', () => {
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const boot = fs.readFileSync(new URL('../../public/sw-bootstrap.js', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');

  assert.match(html, /<script src="\/sw-bootstrap\.js" defer><\/script>/);
  assert.match(boot, /getRegistration\('\/'\)/);
  assert.match(boot, /register\('\/sw\.js', \{ scope: '\/' \}\)/);
  assert.match(boot, /noacareSwState/);
  assert.match(sw, /'\/sw-bootstrap\.js'/);
  assert.match(sw, /const CACHE_VERSION = 'noacare-static-v1\.15';/);
});

test('Access Confirmation landing screen exposes ConnectionStatusBadge for Offline Workspace discoverability', () => {
  const appSrc = fs.readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
  assert.match(appSrc, /import ConnectionStatusBadge from '\.\/components\/ConnectionStatusBadge\.jsx';/);
  assert.match(appSrc, /<ConnectionStatusBadge \/>/);
});
