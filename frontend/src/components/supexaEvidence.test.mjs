import test from 'node:test';
import assert from 'node:assert/strict';
import {getIndiaProductEvidence as get} from './indiaProductEvidence.js';
import {gateRegionalCandidate} from '../clinicalRules/clinicalEvidenceRegistry.js';
const base={region:'INDIA',drug:'edoxaban',product:'SUPEXA_OD_INDIA_PI',indication:'NVAF'};
for(const indication of ['NVAF','DVT','PE']) test(`Supexa ${indication} documentary only`,()=>{const r=get({...base,indication});assert.equal(r.actionable,false);assert.equal(r.referenceOnly,true);assert.equal(r.candidate,undefined);assert.ok(r.rows.some(x=>x.includes('Unresolved label conflict')));assert.ok(r.sourceUrl);});
for(const [key,value] of [['region','USA'],['region','EU'],['product','LIXIANA'],['indication','LVT'],['indication','']]) test(`Supexa rejects ${key} ${value}`,()=>assert.equal(get({...base,[key]:value}),null));
test('Supexa cannot activate a candidate',()=>assert.equal(gateRegionalCandidate({candidate:{region:'INDIA',drug:'edoxaban',sourceProfile:base.product},flags:[]},'INDIA','edoxaban').candidate,null));
