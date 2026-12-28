import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildOfflineClinicalReportHtml } from './offlineReportGenerator.mjs';
import { evaluateNoacareOffline } from './offlineEngineVersion.mjs';
import { listAllNoacCounselling } from '../components/noacCounselling113.mjs';

test('NOACare 1.15 OfflineWorkspacePanel integrates 5th Follow-up & History tab and correction links', () => {
  const jsx = fs.readFileSync(new URL('../components/OfflineWorkspacePanel.jsx', import.meta.url), 'utf8');
  assert.match(jsx, /classifyFollowUpStatus/);
  assert.match(jsx, /buildLongitudinalTimeline/);
  assert.match(jsx, /Follow-up & History/);
  assert.match(jsx, /Go to fix/);
  assert.match(jsx, /counsellingCards/);
});

test('NOACare 1.15 offline clinical report embeds XSS-escaped drug-specific counselling with zero external URLs', () => {
  const res = evaluateNoacareOffline({
    patient: { age: '64', sex: 'Male', weight: '72', height: '170', creatinine: '0.9', liverStatus: 'Normal' },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', pregnancy: 'No' },
    laboratoryVitals: { serumCreatinine: '0.9', activeBleeding: 'No', childPughCategory: 'A' },
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  });
  const counselling = listAllNoacCounselling().map((c, idx) =>
    idx === 0 ? { ...c, foodRequirement: '<script>alert(1)</script>Take with or without food' } : c
  );
  const html = buildOfflineClinicalReportHtml({
    offlineResult: res,
    label: 'SYN-115-001',
    isFictional: true,
    counsellingCards: counselling,
  });

  assert.match(html, /Drug-Specific Patient Counselling/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /https?:\/\//i);
  assert.match(html, /SYNTHETIC \/ RESEARCH ONLY/);
});

test('NOACare 1.15 offline clinical report keeps backward compatibility when counsellingCards is omitted', () => {
  const res = evaluateNoacareOffline({
    patient: { age: '64', sex: 'Male', weight: '72', height: '170', creatinine: '0.9', liverStatus: 'Normal' },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No' },
    laboratoryVitals: { serumCreatinine: '0.9', activeBleeding: 'No' },
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  });
  const html = buildOfflineClinicalReportHtml({ offlineResult: res, label: 'SYN-115-COMPAT', isFictional: true });
  assert.doesNotMatch(html, /Drug-Specific Patient Counselling/);
  assert.match(html, /Four-NOAC Evaluation Summary/);
});
