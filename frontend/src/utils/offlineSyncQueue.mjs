/**
 * NOACare 1.11 — Conflict-Safe Offline/Online Synchronization Helpers.
 *
 * Guarantees idempotency, explicit conflict detection (never silently
 * overwriting newer server records), credential stripping, and strict
 * engine-version compatibility checks.
 */

const FORBIDDEN_SYNC_KEYS = new Set([
  'password',
  'passphrase',
  'token',
  'accessToken',
  'refreshToken',
  'csrfToken',
  'apiKey',
  'secret',
  'encryptionKey',
  'authorization',
]);

export const SYNC_STATUS = Object.freeze({
  IN_SYNC: 'IN_SYNC',
  LOCAL_AHEAD: 'LOCAL_AHEAD',
  SERVER_AHEAD: 'SERVER_AHEAD',
  CONFLICT: 'CONFLICT',
});

export function stripForbiddenSyncFields(value) {
  if (Array.isArray(value)) return value.map(stripForbiddenSyncFields);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_SYNC_KEYS.has(k)) continue;
    out[k] = stripForbiddenSyncFields(v);
  }
  return out;
}

export function reconcileRecordVersions({ localVersion, baseVersion, serverVersion } = {}) {
  const local = Number.isInteger(localVersion) ? localVersion : 0;
  const base = Number.isInteger(baseVersion) ? baseVersion : 0;
  const server = Number.isInteger(serverVersion) ? serverVersion : 0;

  if (local === base && server === base) return SYNC_STATUS.IN_SYNC;
  if (local > base && server === base) return SYNC_STATUS.LOCAL_AHEAD;
  if (local === base && server > base) return SYNC_STATUS.SERVER_AHEAD;
  return SYNC_STATUS.CONFLICT;
}

export function createSyncQueueItem({
  idempotencyKey,
  ownerId,
  assessmentId,
  baseVersion = 0,
  localVersion = 1,
  engineVersion,
  expectedEngineVersion,
  payload,
  clinicalDataAuthorized = false,
  isFictional = true,
} = {}) {
  if (!idempotencyKey || !ownerId || !assessmentId) {
    throw new Error('SYNC_ITEM_MISSING_IDENTITY');
  }
  if (!isFictional && !clinicalDataAuthorized) {
    throw new Error('REAL_PATIENT_SYNC_NOT_AUTHORIZED');
  }
  if (expectedEngineVersion && engineVersion !== expectedEngineVersion) {
    throw new Error('ENGINE_VERSION_MISMATCH');
  }
  return {
    idempotencyKey: String(idempotencyKey),
    ownerId: String(ownerId),
    assessmentId: String(assessmentId),
    baseVersion,
    localVersion,
    engineVersion,
    payload: stripForbiddenSyncFields(payload),
    queuedAt: new Date().toISOString(),
  };
}

export function deduplicateSyncQueue(items = []) {
  const byKey = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item?.idempotencyKey) continue;
    const prev = byKey.get(item.idempotencyKey);
    if (!prev || (item.localVersion ?? 0) >= (prev.localVersion ?? 0)) {
      byKey.set(item.idempotencyKey, item);
    }
  }
  return [...byKey.values()];
}
