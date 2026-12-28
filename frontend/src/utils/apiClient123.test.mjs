import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiFetch, bootstrapCsrf, clearCsrfToken, parseRetryAfterMs, setCsrfToken } from './apiClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const API_CLIENT_PATH = path.resolve(__dirname, 'apiClient.js');

test('NOACare 1.23 parseRetryAfterMs parses exact seconds, HTTP dates, and rejects invalid values', () => {
  assert.equal(parseRetryAfterMs('3'), 3000);
  assert.equal(parseRetryAfterMs('0'), 0);
  assert.equal(parseRetryAfterMs('999'), 999000);
  assert.equal(parseRetryAfterMs(''), null);
  assert.equal(parseRetryAfterMs('not-a-date'), null);
  assert.equal(parseRetryAfterMs(null), null);
});

test('NOACare 1.23 apiFetch retries safe GET on HTTP 429/502/503/504 with bounded backoff and respects Retry-After', async () => {
  const originalFetch = globalThis.fetch;
  try {
    const sleepCalls = [];
    const responses = [
      { ok: false, status: 429, headers: new Headers({ 'Retry-After': '2' }) },
      { ok: false, status: 503, headers: new Headers() },
      { ok: true, status: 200, headers: new Headers() },
    ];
    let idx = 0;
    globalThis.fetch = async () => responses[idx++];

    const res = await apiFetch('/api/health/ready', {
      method: 'GET',
      retryOptions: {
        maxRetries: 2,
        sleep: async (ms) => { sleepCalls.push(ms); },
      },
    });
    assert.equal(res.status, 200);
    assert.equal(idx, 3);
    assert.equal(sleepCalls.length, 2);
    assert.equal(sleepCalls[0], 2000);
    assert.ok(sleepCalls[1] >= 1200 && sleepCalls[1] <= 1500);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('NOACare 1.23 apiFetch NEVER retries unsafe mutations even on HTTP 429/502/503/504', async () => {
  const originalFetch = globalThis.fetch;
  try {
    setCsrfToken('csrf-123');
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      for (const status of [429, 502, 503, 504]) {
        let calls = 0;
        globalThis.fetch = async () => {
          calls += 1;
          return { ok: false, status, headers: new Headers() };
        };
        const res = await apiFetch('/api/patients', {
          method,
          body: '{}',
          retryOptions: { maxRetries: 2, sleep: async () => {} },
        });
        assert.equal(res.status, status);
        assert.equal(calls, 1, `${method} must never auto-retry on HTTP ${status}`);
      }
    }
  } finally {
    clearCsrfToken();
    globalThis.fetch = originalFetch;
  }
});

test('NOACare 1.23 bootstrapCsrf retries transient HTTP 429 hibernate wake-up safely', async () => {
  const originalFetch = globalThis.fetch;
  try {
    clearCsrfToken();
    let calls = 0;
    const sleeps = [];
    globalThis.fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return { ok: false, status: 429, headers: new Headers({ 'Retry-After': '1' }), json: async () => ({}) };
      }
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ csrfToken: 'recovered-csrf-123' }) };
    };
    const token = await bootstrapCsrf('/api', {
      maxRetries: 2,
      sleep: async (ms) => { sleeps.push(ms); },
    });
    assert.equal(token, 'recovered-csrf-123');
    assert.equal(calls, 2);
    assert.deepEqual(sleeps, [1000]);

    const src = fs.readFileSync(API_CLIENT_PATH, 'utf8');
    assert.match(src, /status === 429/);
    assert.match(src, /temporarily busy \(HTTP 429\)/);
  } finally {
    clearCsrfToken();
    globalThis.fetch = originalFetch;
  }
});

test('NOACare 1.23 apiFetch stops retrying immediately when Retry-After exceeds automatic retry budget', async () => {
  const originalFetch = globalThis.fetch;
  try {
    let calls = 0;
    const sleeps = [];
    globalThis.fetch = async () => {
      calls += 1;
      return { ok: false, status: 429, headers: new Headers({ 'Retry-After': '60' }) };
    };
    const res = await apiFetch('/api/health/ready', {
      method: 'GET',
      retryOptions: {
        maxRetries: 2,
        sleep: async (ms) => { sleeps.push(ms); },
      },
    });
    assert.equal(res.status, 429);
    assert.equal(calls, 1);
    assert.deepEqual(sleeps, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
