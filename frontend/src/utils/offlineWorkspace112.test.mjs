import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  IDB_SCHEMA_VERSION,
  createMemoryVaultAdapter,
} from './offlineIndexedDbStore.mjs';
import {
  encryptVaultPayload,
  decryptVaultPayload,
} from './offlineEncryptedVault.mjs';
import { evaluateNoacareOffline } from './offlineEngineVersion.mjs';
import {
  SYNC_STATUS,
  createSyncQueueItem,
  reconcileRecordVersions,
} from './offlineSyncQueue.mjs';
import { buildOfflineClinicalReportHtml } from './offlineReportGenerator.mjs';

test('IndexedDB vault adapter rejects plaintext storage and persists AES-GCM envelopes only', async () => {
  assert.equal(IDB_SCHEMA_VERSION, 1);
  const store = createMemoryVaultAdapter();
  await assert.rejects(
    () => store.saveEncryptedDraft({ id: 'BAD-1', envelope: { age: 65, patient: 'plaintext' } }),
    /PLAINTEXT_STORAGE_REJECTED/
  );

  const sampleInput = {
    patient: { age: 64, sex: 'Male', weight: 72, height: 170, creatinine: 0.9, liverStatus: 'Normal' },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No', currentAnticoagulant: 'Acitrom' },
    laboratoryVitals: { serumCreatinine: 0.9, activeBleeding: 'No', renalFunctionStability: 'STABLE', childPughCategory: 'A' },
    medications: ['Ecosprin', 'Naprosyn'],
    medicationReconciliationStatus: 'COMPLETE',
    isSwitching: 'Yes',
  };
  const evaluated = evaluateNoacareOffline(sampleInput);
  const envelope = await encryptVaultPayload(
    { form: sampleInput, inputDigest: evaluated.evaluation.inputDigest, fictional: true },
    'StrongVault!2026',
    { iterations: 10000 }
  );

  await store.saveEncryptedDraft({ id: 'SYN-112', step: 5, engineVersion: evaluated.engineVersion, envelope });
  const list = await store.listEncryptedDrafts();
  assert.equal(list.length, 1);
  assert.equal(list[0].envelope.alg, 'AES-GCM');

  const restored = await decryptVaultPayload(list[0].envelope, 'StrongVault!2026');
  assert.equal(restored.inputDigest, evaluated.evaluation.inputDigest);
  await assert.rejects(() => decryptVaultPayload(list[0].envelope, 'WrongVault!999'), /WRONG_PASSPHRASE_OR_CORRUPTED/);

  const syncItem = createSyncQueueItem({
    idempotencyKey: 'sync-SYN-112',
    ownerId: 'local-device',
    assessmentId: 'SYN-112',
    baseVersion: 1,
    localVersion: 2,
    engineVersion: evaluated.engineVersion,
    expectedEngineVersion: evaluated.engineVersion,
    payload: { inputDigest: evaluated.evaluation.inputDigest },
    isFictional: true,
  });
  await store.putSyncItem(syncItem);
  assert.equal((await store.listSyncItems()).length, 1);
  assert.equal(reconcileRecordVersions({ localVersion: 2, baseVersion: 1, serverVersion: 2 }), SYNC_STATUS.CONFLICT);

  await store.deleteEncryptedDraft('SYN-112');
  assert.equal((await store.listEncryptedDrafts()).length, 0);
});

test('Offline report HTML includes synthetic watermark, escapes XSS, and uses zero external URLs', () => {
  const evaluated = evaluateNoacareOffline({
    patient: { age: 64, sex: 'Male', weight: 72, height: 170, creatinine: 0.9, liverStatus: 'Normal' },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' },
    laboratoryVitals: { serumCreatinine: 0.9, activeBleeding: 'No', renalFunctionStability: 'STABLE', childPughCategory: 'A' },
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  });
  const html = buildOfflineClinicalReportHtml({
    offlineResult: evaluated,
    label: '<script>alert(1)</script>SYN-112',
    isFictional: true,
  });
  assert.match(html, /SYNTHETIC \/ RESEARCH ONLY/);
  assert.doesNotMatch(html, /<script>/i);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /https?:\/\//i);
  assert.match(html, /Apixaban/);
  assert.match(html, /Rivaroxaban/);
  assert.match(html, /Dabigatran/);
  assert.match(html, /Edoxaban/);
  assert.match(html, /EDOXABAN_INDIA_SUPEXA_OD_CONTROLLED_PI_PDF_UNAVAILABLE/);
});

test('ConnectionStatusBadge opens OfflineWorkspacePanel integrated with encrypted vault and report generator', () => {
  const badgeSrc = fs.readFileSync(new URL('../components/ConnectionStatusBadge.jsx', import.meta.url), 'utf8');
  assert.match(badgeSrc, /import OfflineWorkspacePanel from '\.\/OfflineWorkspacePanel\.jsx'/);
  assert.match(badgeSrc, /<OfflineWorkspacePanel onClose=/);

  const panelSrc = fs.readFileSync(new URL('../components/OfflineWorkspacePanel.jsx', import.meta.url), 'utf8');
  assert.match(panelSrc, /evaluateNoacareOffline/);
  assert.match(panelSrc, /encryptVaultPayload/);
  assert.match(panelSrc, /indexedDbVaultAdapter/);
  assert.match(panelSrc, /buildOfflineClinicalReportHtml/);
  assert.match(panelSrc, /clearNoacareStaticCaches/);
});
