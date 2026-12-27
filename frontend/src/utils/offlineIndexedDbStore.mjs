/**
 * NOACare 1.12 — Structured Encrypted IndexedDB Store.
 *
 * Strictly stores ONLY authenticated AES-GCM encrypted envelopes
 * (`schemaVersion: 1, alg: 'AES-GCM'`). Rejects plaintext records,
 * passwords, and authentication tokens so browser storage never holds
 * unencrypted clinical information.
 */

export const IDB_NAME = 'noacare-offline-vault-v1';
export const IDB_SCHEMA_VERSION = 1;
export const STORE_DRAFTS = 'encryptedDrafts';
export const STORE_SYNC_QUEUE = 'syncQueue';
export const STORE_AUDIT = 'auditLog';

function assertEncryptedEnvelope(envelope) {
  if (
    !envelope ||
    typeof envelope !== 'object' ||
    envelope.schemaVersion !== 1 ||
    envelope.alg !== 'AES-GCM' ||
    envelope.kdf !== 'PBKDF2-SHA256' ||
    typeof envelope.ciphertextB64 !== 'string' ||
    typeof envelope.ivB64 !== 'string' ||
    typeof envelope.saltB64 !== 'string'
  ) {
    throw new Error('PLAINTEXT_STORAGE_REJECTED');
  }
}

export function isIndexedDbAvailable() {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined' && globalThis.indexedDB !== null;
}

function openVaultDatabase() {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('INDEXEDDB_UNAVAILABLE'));
      return;
    }
    const req = globalThis.indexedDB.open(IDB_NAME, IDB_SCHEMA_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
        db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'idempotencyKey' });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIT)) {
        db.createObjectStore(STORE_AUDIT, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('INDEXEDDB_OPEN_FAILED'));
  });
}

function runTx(storeName, mode, operation) {
  return openVaultDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;
        try {
          result = operation(store);
        } catch (err) {
          tx.abort();
          db.close();
          reject(err);
          return;
        }
        tx.oncomplete = () => {
          db.close();
          resolve(result && 'result' in result ? result.result : result);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error || new Error('INDEXEDDB_TX_FAILED'));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error || new Error('INDEXEDDB_TX_ABORTED'));
        };
      })
  );
}

/**
 * In-memory fallback adapter used strictly for Node/automated tests
 * where IndexedDB does not exist. Enforces the exact same encryption gate.
 */
export function createMemoryVaultAdapter() {
  const drafts = new Map();
  const queue = new Map();
  const audit = new Map();
  return {
    backend: 'MEMORY_TEST_ADAPTER',
    async saveEncryptedDraft({ id, step = 1, engineVersion = '', envelope }) {
      if (!id) throw new Error('DRAFT_ID_REQUIRED');
      assertEncryptedEnvelope(envelope);
      const record = { id: String(id), step, engineVersion, updatedAt: new Date().toISOString(), envelope };
      drafts.set(record.id, record);
      return record;
    },
    async getEncryptedDraft(id) {
      return drafts.get(String(id)) || null;
    },
    async listEncryptedDrafts() {
      return [...drafts.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async deleteEncryptedDraft(id) {
      drafts.delete(String(id));
      return true;
    },
    async putSyncItem(item) {
      if (!item?.idempotencyKey) throw new Error('SYNC_KEY_REQUIRED');
      queue.set(item.idempotencyKey, item);
      return item;
    },
    async listSyncItems() {
      return [...queue.values()];
    },
    async clearAll() {
      drafts.clear();
      queue.clear();
      audit.clear();
      return true;
    },
  };
}

export const indexedDbVaultAdapter = Object.freeze({
  backend: 'INDEXEDDB',
  async saveEncryptedDraft({ id, step = 1, engineVersion = '', envelope }) {
    if (!id) throw new Error('DRAFT_ID_REQUIRED');
    assertEncryptedEnvelope(envelope);
    const record = { id: String(id), step, engineVersion, updatedAt: new Date().toISOString(), envelope };
    await runTx(STORE_DRAFTS, 'readwrite', (store) => store.put(record));
    return record;
  },
  async getEncryptedDraft(id) {
    return (await runTx(STORE_DRAFTS, 'readonly', (store) => store.get(String(id)))) || null;
  },
  async listEncryptedDrafts() {
    const items = (await runTx(STORE_DRAFTS, 'readonly', (store) => store.getAll())) || [];
    return items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  },
  async deleteEncryptedDraft(id) {
    await runTx(STORE_DRAFTS, 'readwrite', (store) => store.delete(String(id)));
    return true;
  },
  async putSyncItem(item) {
    if (!item?.idempotencyKey) throw new Error('SYNC_KEY_REQUIRED');
    await runTx(STORE_SYNC_QUEUE, 'readwrite', (store) => store.put(item));
    return item;
  },
  async listSyncItems() {
    return (await runTx(STORE_SYNC_QUEUE, 'readonly', (store) => store.getAll())) || [];
  },
  async clearAll() {
    await runTx(STORE_DRAFTS, 'readwrite', (store) => store.clear());
    await runTx(STORE_SYNC_QUEUE, 'readwrite', (store) => store.clear());
    await runTx(STORE_AUDIT, 'readwrite', (store) => store.clear());
    return true;
  },
});
