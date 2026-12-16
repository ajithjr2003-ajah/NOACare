import test from 'node:test';
import assert from 'node:assert/strict';
import {indiaEvidenceOptions as options, indiaEvidenceSelection as select} from './indiaEvidenceNavigator.js';
const drugs={apixaban:['PFIZER_INDIA_PI','SANOXABAN_DOCUMENT_ONLY'],rivaroxaban:['RIVAXA'],dabigatran:['PRADAXA','DABLEXA','AFOGATRAN'],edoxaban:['SUPEXA_OD_INDIA_PI']};
for(const [drug,ids] of Object.entries(drugs)) {
  test(`${drug} exact Indian product list`,()=>assert.deepEqual(options('INDIA',drug).map(x=>x.id),ids));
  test(`${drug} documents cannot authorize or prescribe`,()=>{for(const id of ids){const r=select('IN',drug,id);assert.ok(Object.isFrozen(r));assert.equal(r.referenceOnly,true);assert.equal(r.actionable,false);assert.equal(r.requiresClinicianApproval,true);assert.equal(r.candidate,undefined);assert.equal(r.dose,undefined);assert.equal(new URL(r.url).protocol,'https:');}});
  test(`${drug} non-India regions untouched`,()=>{for(const region of ['USA','EU','AU','',null])assert.deepEqual(options(region,drug),[]);});
}
test('unknown and mismatched product never selected',()=>{for(const id of ['',undefined,'OTHER','RIVAXA','__proto__'])assert.equal(select('INDIA','dabigatran',id),null);});
test('unresolved products visibly held',()=>{for(const [d,id] of [['dabigatran','PRADAXA'],['dabigatran','DABLEXA'],['dabigatran','AFOGATRAN'],['edoxaban','SUPEXA_OD_INDIA_PI']])assert.match(select('INDIA',d,id).status,/held/);});
test('exact product documents distinct',()=>{const rows=Object.keys(drugs).flatMap(d=>options('INDIA',d));assert.equal(new Set(rows.map(r=>r.id)).size,7);assert.equal(new Set(rows.map(r=>r.url)).size,7);});

test('Pfizer India manufacturer PDF fingerprint is recorded without changing authorization',()=>{const r=select('INDIA','apixaban','PFIZER_INDIA_PI');assert.match(r.note,/a61d98694cf55c1f74e50f4dfc77b1352e922f04cf0fb9733aa1bfb173fda8c0/);assert.match(r.note,/30-page/);assert.equal(r.actionable,false);});
