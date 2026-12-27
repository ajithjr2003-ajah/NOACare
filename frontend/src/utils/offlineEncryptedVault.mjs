/**
 * NOACare 1.11 — Authenticated Encrypted Offline Vault (Web Crypto API).
 *
 * Uses AES-GCM (256-bit) with PBKDF2-SHA256 key derivation and fresh random
 * 16-byte salt + 12-byte IV on every write. Never stores raw passphrases,
 * plaintext patient data, or authentication tokens in Web Storage.
 *
 * Real-patient local persistence remains gated until clinicalReleaseAuthorization
 * is formally established.
 */

export const VAULT_SCHEMA_VERSION = 1;
export const DEFAULT_PBKDF2_ITERATIONS = 150000;
export const DEFAULT_INACTIVITY_LOCK_MS = 15 * 60 * 1000;

export function isRealPatientPersistenceAllowed(clinicalReleaseAuthorization = 'NOT_ESTABLISHED') {
  return clinicalReleaseAuthorization === 'ESTABLISHED';
}

function getSubtleCrypto() {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WEB_CRYPTO_UNAVAILABLE');
  }
  return subtle;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return globalThis.btoa(binary);
}

function base64ToBytes(b64) {
  const binary = globalThis.atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export async function deriveVaultKey(passphrase, saltBytes, iterations = DEFAULT_PBKDF2_ITERATIONS) {
  if (typeof passphrase !== 'string' || passphrase.length < 8) {
    throw new Error('PASSPHRASE_TOO_SHORT');
  }
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptVaultPayload(payload, passphrase, { iterations = DEFAULT_PBKDF2_ITERATIONS } = {}) {
  const subtle = getSubtleCrypto();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveVaultKey(passphrase, salt, iterations);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return {
    schemaVersion: VAULT_SCHEMA_VERSION,
    alg: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations,
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(cipherBuf)),
    createdAt: new Date().toISOString(),
  };
}

export async function decryptVaultPayload(envelope, passphrase) {
  if (
    !envelope ||
    typeof envelope !== 'object' ||
    envelope.schemaVersion !== VAULT_SCHEMA_VERSION ||
    envelope.alg !== 'AES-GCM' ||
    envelope.kdf !== 'PBKDF2-SHA256' ||
    typeof envelope.saltB64 !== 'string' ||
    typeof envelope.ivB64 !== 'string' ||
    typeof envelope.ciphertextB64 !== 'string'
  ) {
    throw new Error('CORRUPTED_VAULT_ENVELOPE');
  }
  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(envelope.saltB64);
  const iv = base64ToBytes(envelope.ivB64);
  const ciphertext = base64ToBytes(envelope.ciphertextB64);
  const key = await deriveVaultKey(passphrase, salt, envelope.iterations || DEFAULT_PBKDF2_ITERATIONS);
  try {
    const plainBuf = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return JSON.parse(new TextDecoder().decode(plainBuf));
  } catch {
    throw new Error('WRONG_PASSPHRASE_OR_CORRUPTED');
  }
}

export function createLocalLockController({ inactivityMs = DEFAULT_INACTIVITY_LOCK_MS, now = () => Date.now() } = {}) {
  let locked = true;
  let lastActivityMs = 0;

  return {
    unlock() {
      locked = false;
      lastActivityMs = now();
    },
    touch() {
      if (!locked) lastActivityMs = now();
    },
    lock() {
      locked = true;
      lastActivityMs = 0;
    },
    isLocked() {
      if (!locked && now() - lastActivityMs >= inactivityMs) {
        locked = true;
        lastActivityMs = 0;
      }
      return locked;
    },
  };
}
