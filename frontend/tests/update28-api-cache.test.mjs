import test from 'node:test';
import assert from 'node:assert/strict';
import { apiFetch, setCsrfToken, clearCsrfToken, bootstrapCsrf } from '../src/utils/apiClient.js';
for (const method of ['GET','HEAD','POST','PATCH','DELETE']) {
  test(`Update28: ${method} cannot override the no-store API policy`, async () => {
    const original=globalThis.fetch;
    try {
      setCsrfToken('synthetic-token');
      globalThis.fetch=async (_url,options)=>{
        assert.equal(options.cache,'no-store');
        assert.equal(options.credentials,'include');
        assert.equal(options.method,method);
        if (['POST','PATCH','DELETE'].includes(method)) assert.equal(options.headers.get('X-CSRF-Token'),'synthetic-token');
        return new Response(null,{status:204});
      };
      await apiFetch('/api/synthetic',{method,cache:'force-cache',credentials:'omit'});
    } finally {globalThis.fetch=original;clearCsrfToken();}
  });
}
test('Update28: CSRF bootstrap also uses no-store',async()=>{
  const original=globalThis.fetch;
  try{globalThis.fetch=async (_url,options)=>{assert.equal(options.cache,'no-store');return new Response(JSON.stringify({csrfToken:'synthetic'}));};await bootstrapCsrf();}
  finally{globalThis.fetch=original;clearCsrfToken();}
});
