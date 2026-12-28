import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiFetch, bootstrapCsrf, clearCsrfToken, setCsrfToken } from './apiClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const API_CLIENT_PATH = path.resolve(__dirname, 'apiClient.js');

test('NOACare 1.22 apiClient separates production and development error messages', () => {
  const src = fs.readFileSync(API_CLIENT_PATH, 'utf8');
  assert.match(src, /isProductionBuild\s*=\s*Boolean\(import\.meta\?\.env\?\.PROD\)/);
  assert.match(src, /status === 502 \|\| status === 503 \|\| status === 504/);
  assert.match(src, /The NOACare security service is temporarily unavailable \(HTTP \$\{status\}\)/);
  assert.match(src, /The server may be restarting or busy/);
  assert.match(src, /AbortError/);
  assert.match(src, /TimeoutError/);
  assert.match(src, /throw new Error\(requestNetworkErrorMessage\(error\), \{ cause: error \}\)/);
});

test('NOACare 1.22 apiClient enforces CSRF token, credentials include, no-store, and zero auto-retry', async () => {
  const originalFetch = globalThis.fetch;
  try {
    clearCsrfToken();
    await assert.rejects(
      () => apiFetch('/api/patients', { method: 'POST', body: '{}' }),
      /Security token is unavailable/
    );

    let callCount = 0;
    let seenInit = null;
    setCsrfToken('test-csrf-token-122');
    globalThis.fetch = async (url, init) => {
      callCount += 1;
      seenInit = { url, init };
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    };

    const res = await apiFetch('/api/patients', { method: 'POST', body: '{}' });
    assert.equal(res.status, 200);
    assert.equal(callCount, 1);
    assert.equal(seenInit.init.credentials, 'include');
    assert.equal(seenInit.init.cache, 'no-store');
    assert.equal(seenInit.init.headers.get('X-CSRF-Token'), 'test-csrf-token-122');

    // Network failure is wrapped cleanly with original cause and NOT retried.
    let failCount = 0;
    const underlying = new TypeError('Failed to fetch');
    globalThis.fetch = async () => {
      failCount += 1;
      throw underlying;
    };
    await assert.rejects(
      () => apiFetch('/api/patients', { method: 'POST', body: '{}' }),
      (err) => err instanceof Error && err.cause === underlying && /API server|NOACare service/.test(err.message)
    );
    assert.equal(failCount, 1);

    // Timeout failure is surfaced clearly with cause preserved.
    const abortErr = new Error('aborted');
    abortErr.name = 'AbortError';
    globalThis.fetch = async () => {
      throw abortErr;
    };
    await assert.rejects(
      () => apiFetch('/api/patients', { method: 'GET' }),
      (err) => err instanceof Error && err.cause === abortErr && /timed out/i.test(err.message)
    );
  } finally {
    clearCsrfToken();
    globalThis.fetch = originalFetch;
  }
});

test('NOACare 1.22 bootstrapCsrf deduplicates concurrent calls and surfaces HTTP 502 cleanly', async () => {
  const originalFetch = globalThis.fetch;
  try {
    clearCsrfToken();
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true, status: 200, json: async () => ({ csrfToken: 'deduped-token' }) };
    };
    const [a, b] = await Promise.all([bootstrapCsrf('/api'), bootstrapCsrf('/api')]);
    assert.equal(a, 'deduped-token');
    assert.equal(b, 'deduped-token');
    assert.equal(calls, 1);

    clearCsrfToken();
    globalThis.fetch = async () => ({ ok: false, status: 502, json: async () => ({}) });
    await assert.rejects(
      () => bootstrapCsrf('/api'),
      /HTTP 502/
    );
  } finally {
    clearCsrfToken();
    globalThis.fetch = originalFetch;
  }
});
