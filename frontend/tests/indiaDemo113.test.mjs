import test from 'node:test';
import assert from 'node:assert/strict';
import {runDemo113} from '../scripts/demo113.mjs';
test('Thursday synthetic demonstration: all six products and five engines replay and match fixed expectations without authorization',async()=>{const rows=await runDemo113();assert.equal(rows.length,32);for(const r of rows){assert.equal(r.passed,true,`${r.id}: ${r.differences.join('; ')}`);assert.equal(r.server.valid,true);assert.equal(r.clinicalRelease,'NOT_AUTHORIZED');assert.equal(r.integrated.length,5);}assert.equal(rows.filter(r=>r.actual.dose).length,11);assert.equal(rows.filter(r=>r.actual.reference).length,7);assert.equal(rows.filter(r=>!r.actual.dose&&!r.actual.reference).length,14);});
