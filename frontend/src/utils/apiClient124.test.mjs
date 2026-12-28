import test from 'node:test';
import assert from 'node:assert/strict';
import { parseApiResponseJson } from './apiClient.js';

function makeResponse({ status = 200, ok = status >= 200 && status < 300, body = '', contentType = 'text/plain; charset=utf-8', retryAfter = null } = {}) {
  const headers = new Headers();
  if (contentType) headers.set('content-type', contentType);
  if (retryAfter !== null) headers.set('Retry-After', retryAfter);
  return {
    status,
    ok,
    headers,
    text: async () => body,
  };
}

test('NOACare 1.24 parseApiResponseJson parses valid JSON for success and error responses', async () => {
  const okData = await parseApiResponseJson(makeResponse({
    status: 201,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify({ success: true, patient: { id: 1 }, assessment: { id: 2, version: 1 } }),
  }));
  assert.equal(okData.success, true);
  assert.equal(okData.patient.id, 1);

  const errData = await parseApiResponseJson(makeResponse({
    status: 409,
    ok: false,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify({ success: false, message: 'This patient ID already exists in your patient list.' }),
  }));
  assert.equal(errData.success, false);
  assert.match(errData.message, /already exists/);
});

test('NOACare 1.24 parseApiResponseJson surfaces Render plain-text HTTP 429 with Retry-After cleanly', async () => {
  await assert.rejects(
    () => parseApiResponseJson(makeResponse({
      status: 429,
      ok: false,
      contentType: 'text/plain; charset=utf-8',
      body: 'Too Many Requests',
      retryAfter: '5',
    })),
    (err) => /HTTP 429/.test(err.message) && /5 seconds/.test(err.message) && !/Invalid response from NOACare server/.test(err.message)
  );
});

test('NOACare 1.24 parseApiResponseJson surfaces HTML HTTP 502/503/504 gateway pages cleanly', async () => {
  for (const status of [502, 503, 504]) {
    await assert.rejects(
      () => parseApiResponseJson(makeResponse({
        status,
        ok: false,
        contentType: 'text/html; charset=utf-8',
        body: `<html><body>${status} Bad Gateway</body></html>`,
      })),
      (err) => err.message.includes(`HTTP ${status}`) && /restarting or busy/.test(err.message)
    );
  }
});

test('NOACare 1.24 parseApiResponseJson fails closed on HTTP 200 malformed non-JSON body', async () => {
  await assert.rejects(
    () => parseApiResponseJson(makeResponse({
      status: 200,
      ok: true,
      contentType: 'text/html; charset=utf-8',
      body: '<html>not json</html>',
    })),
    /Invalid response from NOACare server\./
  );
});

test('NOACare 1.24 parseApiResponseJson surfaces empty HTTP 500 error body cleanly', async () => {
  await assert.rejects(
    () => parseApiResponseJson(makeResponse({
      status: 500,
      ok: false,
      contentType: '',
      body: '',
    })),
    /empty error response \(HTTP 500\)/
  );
});
