import test from 'node:test';
import assert from 'node:assert/strict';
import { getIndiaDoseLabelReference as get } from './indiaDoseLabelReference.js';
const base = {region:'INDIA',drug:'Apixaban',profile:'PFIZER_INDIA_PI',indication:'NVAF'};
for (const indication of ['NVAF','DVT','PE']) test(`India label ${indication}`,()=>{const r=get({...base,indication}); assert.equal(r.referenceOnly,true); assert.equal(r.actionable,false); assert.equal(r.requiresClinicianApproval,true); assert.equal(r.rows.length,2); assert.equal(r.candidate,undefined);});
for (const [key,value] of [['region','USA'],['region','EU'],['profile',''],['profile','DR_REDDY_PI'],['drug','Dabigatran'],['indication','LVT'],['indication',undefined]]) test(`Reject ${key} ${value}`,()=>assert.equal(get({...base,[key]:value}),null));
