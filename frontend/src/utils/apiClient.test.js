import test from 'node:test';
import assert from 'node:assert/strict';
import { apiFetch, bootstrapCsrf, clearCsrfToken, setCsrfToken } from './apiClient.js';

test('bootstrapCsrf stores the server-issued token and includes cookies', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.credentials, 'include');
    return new Response(JSON.stringify({ success: true, csrfToken: 'csrf-test-token' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };
  try {
    assert.equal(await bootstrapCsrf('/api'), 'csrf-test-token');
    const response = await apiFetch('/api/protected-write', { method: 'POST' });
    assert.equal(response.status, 200);
  } finally {
    globalThis.fetch = originalFetch;
    clearCsrfToken();
  }
});

test('unsafe API methods require the CSRF token and attach it without bearer auth', async () => {
  const originalFetch = globalThis.fetch;
  clearCsrfToken();
  await assert.rejects(() => apiFetch('/api/write', { method: 'POST' }), /Security token is unavailable/);

  let captured;
  globalThis.fetch = async (_url, options) => {
    captured = options;
    return new Response('{}', { status: 200 });
  };
  try {
    setCsrfToken('csrf-123');
    await apiFetch('/api/write', { method: 'PATCH', headers: { 'Content-Type': 'application/json' } });
    const headers = new Headers(captured.headers);
    assert.equal(headers.get('X-CSRF-Token'), 'csrf-123');
    assert.equal(headers.has('Authorization'), false);
    assert.equal(captured.credentials, 'include');
  } finally {
    globalThis.fetch = originalFetch;
    clearCsrfToken();
  }
});

test('safe API methods include cookies without requiring a CSRF token', async () => {
  const originalFetch = globalThis.fetch;
  clearCsrfToken();
  let captured;
  globalThis.fetch = async (_url, options) => {
    captured = options;
    return new Response('{}', { status: 200 });
  };
  try {
    await apiFetch('/api/read');
    assert.equal(captured.credentials, 'include');
    assert.equal(new Headers(captured.headers).has('X-CSRF-Token'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('concurrent CSRF bootstrap calls share one request', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    await Promise.resolve();
    return new Response(JSON.stringify({ success: true, csrfToken: 'shared-csrf-token' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };
  try {
    const results = await Promise.all([bootstrapCsrf('/api'), bootstrapCsrf('/api')]);
    assert.deepEqual(results, ['shared-csrf-token', 'shared-csrf-token']);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    clearCsrfToken();
  }
});

test('failed CSRF bootstrap releases in-flight state and allows a fresh retry', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  clearCsrfToken();
  globalThis.fetch = async () => {
    if (++calls === 1) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify({ csrfToken: 'recovered-token' }), { status: 200 });
  };
  try {
    await assert.rejects(() => bootstrapCsrf('/api'), /Cannot reach the NOACare security service/);
    assert.equal(await bootstrapCsrf('/api'), 'recovered-token');
    assert.equal(calls, 2);
  } finally {
    clearCsrfToken();
    globalThis.fetch = originalFetch;
  }
});
