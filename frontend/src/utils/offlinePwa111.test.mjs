import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  encryptVaultPayload,
  decryptVaultPayload,
  createLocalLockController,
  isRealPatientPersistenceAllowed,
} from './offlineEncryptedVault.mjs';
import {
  SYNC_STATUS,
  reconcileRecordVersions,
  createSyncQueueItem,
  deduplicateSyncQueue,
} from './offlineSyncQueue.mjs';
import {
  OFFLINE_CACHE_VERSION,
  CLINICAL_RELEASE_AUTHORIZATION,
  RETAINED_INDIA_EVIDENCE_GAPS,
  checkEngineVersionCompatibility,
  evaluateNoacareOffline,
} from './offlineEngineVersion.mjs';
import { evaluateAllIndiaHybridNoacs } from '../components/indiaHybridAdaptiveEngine.mjs';

test('PWA manifest.webmanifest is valid standalone NOACare manifest with icons', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../../public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.short_name, 'NOACare');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.theme_color, '#0f2b40');
  assert.equal(manifest.background_color, '#f4f7f9');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
});

test('Service worker strictly excludes API, auth headers, and JSON responses from cache', () => {
  const sw = fs.readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
  assert.match(sw, /noacare-static-v1\.15/);
  assert.match(sw, /\/api\//);
  assert.match(sw, /authorization/i);
  assert.match(sw, /SKIP_WAITING/);
  assert.match(sw, /caches\.delete/);
  assert.match(sw, /!\/json\/i\.test\(ct\)/);
});

test('Encrypted offline vault round-trips AES-GCM payloads with unique salt/IV and rejects wrong passphrase or tampering', async () => {
  const payload = { draftId: 'SYN-OFFLINE-1', step: 2, indication: 'NVAF', fictional: true };
  const env1 = await encryptVaultPayload(payload, 'StrongPass!123', { iterations: 10000 });
  const env2 = await encryptVaultPayload(payload, 'StrongPass!123', { iterations: 10000 });
  assert.equal(env1.alg, 'AES-GCM');
  assert.notEqual(env1.saltB64, env2.saltB64);
  assert.notEqual(env1.ivB64, env2.ivB64);

  const decrypted = await decryptVaultPayload(env1, 'StrongPass!123');
  assert.deepEqual(decrypted, payload);

  await assert.rejects(() => decryptVaultPayload(env1, 'WrongPass!999'), /WRONG_PASSPHRASE_OR_CORRUPTED/);

  const tampered = { ...env1, ciphertextB64: env1.ciphertextB64.slice(0, -2) + (env1.ciphertextB64.endsWith('AA') ? 'BB' : 'AA') };
  await assert.rejects(() => decryptVaultPayload(tampered, 'StrongPass!123'), /WRONG_PASSPHRASE_OR_CORRUPTED/);
  await assert.rejects(() => decryptVaultPayload({ bad: true }, 'StrongPass!123'), /CORRUPTED_VAULT_ENVELOPE/);
});

test('Local lock controller enforces inactivity auto-lock and real-patient persistence remains gated', () => {
  let clock = 1000;
  const locker = createLocalLockController({ inactivityMs: 5000, now: () => clock });
  assert.equal(locker.isLocked(), true);
  locker.unlock();
  assert.equal(locker.isLocked(), false);
  clock += 4000;
  assert.equal(locker.isLocked(), false);
  locker.touch();
  clock += 4000;
  assert.equal(locker.isLocked(), false);
  clock += 1000;
  assert.equal(locker.isLocked(), true);

  assert.equal(isRealPatientPersistenceAllowed('NOT_ESTABLISHED'), false);
  assert.equal(isRealPatientPersistenceAllowed(undefined), false);
  assert.equal(isRealPatientPersistenceAllowed('ESTABLISHED'), true);
});

test('Offline sync queue detects conflicts, strips credentials, deduplicates idempotently, and blocks unapproved real-patient sync', () => {
  assert.equal(reconcileRecordVersions({ localVersion: 2, baseVersion: 2, serverVersion: 2 }), SYNC_STATUS.IN_SYNC);
  assert.equal(reconcileRecordVersions({ localVersion: 3, baseVersion: 2, serverVersion: 2 }), SYNC_STATUS.LOCAL_AHEAD);
  assert.equal(reconcileRecordVersions({ localVersion: 2, baseVersion: 2, serverVersion: 3 }), SYNC_STATUS.SERVER_AHEAD);
  assert.equal(reconcileRecordVersions({ localVersion: 3, baseVersion: 2, serverVersion: 3 }), SYNC_STATUS.CONFLICT);

  const q1 = createSyncQueueItem({
    idempotencyKey: 'k-1',
    ownerId: 'u-1',
    assessmentId: 'a-1',
    baseVersion: 1,
    localVersion: 2,
    engineVersion: '2.4.0-india-hybrid-stage7',
    expectedEngineVersion: '2.4.0-india-hybrid-stage7',
    payload: { age: 65, password: 'secret', token: 'jwt', nested: { apiKey: 'x', ok: true } },
    isFictional: true,
  });
  assert.equal(q1.payload.password, undefined);
  assert.equal(q1.payload.token, undefined);
  assert.equal(q1.payload.nested.apiKey, undefined);
  assert.equal(q1.payload.nested.ok, true);

  const q2 = { ...q1, localVersion: 3 };
  const deduped = deduplicateSyncQueue([q1, q2]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].localVersion, 3);

  assert.throws(() => createSyncQueueItem({
    idempotencyKey: 'k-2', ownerId: 'u-1', assessmentId: 'a-2',
    engineVersion: '2.4.0-india-hybrid-stage7', payload: {}, isFictional: false, clinicalDataAuthorized: false,
  }), /REAL_PATIENT_SYNC_NOT_AUTHORIZED/);

  assert.throws(() => createSyncQueueItem({
    idempotencyKey: 'k-3', ownerId: 'u-1', assessmentId: 'a-3',
    engineVersion: '1.0.0-old', expectedEngineVersion: '2.4.0-india-hybrid-stage7', payload: {}, isFictional: true,
  }), /ENGINE_VERSION_MISMATCH/);
});

test('Offline engine wrapper matches online engine bit-for-bit with identical inputDigest and retained evidence gaps', () => {
  const sample = {
    patient: { age: 64, sex: 'Male', height: 170, weight: 72, weightUnit: 'kg', heightUnit: 'cm', creatinine: 0.9, creatinineUnit: 'mg/dL', liverStatus: 'Normal' },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No', currentAnticoagulant: 'Acitrom' },
    laboratoryVitals: { serumCreatinine: 0.9, serumCreatinineUnit: 'mg/dL', activeBleeding: 'No', renalFunctionStability: 'STABLE', childPughCategory: 'A' },
    medications: ['Ecosprin', 'Naprosyn'],
    medicationReconciliationStatus: 'COMPLETE',
    isSwitching: 'Yes',
  };

  const online = evaluateAllIndiaHybridNoacs(sample);
  const offline = evaluateNoacareOffline(sample);
  assert.equal(offline.executionMode, 'OFFLINE_SHARED_ENGINE');
  assert.equal(offline.clinicalReleaseAuthorization, CLINICAL_RELEASE_AUTHORIZATION);
  assert.equal(offline.clinicalReleaseAuthorization, 'NOT_ESTABLISHED');
  assert.equal(OFFLINE_CACHE_VERSION, 'noacare-static-v1.15');
  assert.equal(RETAINED_INDIA_EVIDENCE_GAPS.length, 4);
  assert.equal(offline.evaluation.inputDigest, online.inputDigest);
  assert.deepEqual(
    offline.evaluation.cards.map((c) => [c.drug, c.status, c.dose, c.frequency, c.ddiSummary.highestSeverity, c.switchingSummary.status]),
    online.cards.map((c) => [c.drug, c.status, c.dose, c.frequency, c.ddiSummary.highestSeverity, c.switchingSummary.status])
  );
  assert.equal(checkEngineVersionCompatibility(online.engineVersion).compatible, true);
  assert.equal(checkEngineVersionCompatibility('0.0.0-stale').compatible, false);
});
