import test from 'node:test';
import assert from 'node:assert/strict';
import {getIndiaProductEvidence as get} from './indiaProductEvidence.js';
for (const [drug,product] of [['dabigatran','PRADAXA'],['rivaroxaban','RIVAXA']]) {
 const base={region:'INDIA',drug,product,indication:'NVAF'};
 for (const indication of ['NVAF','DVT','PE']) test(`${product} ${indication}`,()=>{const r=get({...base,indication});assert.ok(r.rows.length>=3);assert.ok(r.source);assert.equal(r.actionable,false);assert.equal(r.referenceOnly,true);assert.equal(r.requiresClinicianApproval,true);assert.equal(r.candidate,undefined);});
 for(const [key,value] of [['region','USA'],['region','EU'],['product',''],['product','OTHER'],['indication','LVT']]) test(`${product} rejects ${key} ${value}`,()=>assert.equal(get({...base,[key]:value}),null));
}
test('edoxaban remains evidence pending',()=>{const r=get({region:'INDIA',drug:'edoxaban'});assert.equal(r.source,null);assert.equal(r.actionable,false);assert.equal(r.candidate,undefined);});
