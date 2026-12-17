'use strict';
const test=require('node:test'),assert=require('node:assert/strict');const {bootstrapReplica,waitFor}=require('./startup-bootstrap.cjs');
const name='nc_'+'a'.repeat(32),wait=(fn,label)=>waitFor(fn,label,{attempts:3,delay:0,pause:async()=>{}});
test('initializes only the named loopback replica and waits for matching primary',async()=>{const calls=[];await bootstrapReplica(name,{wait,run:async s=>calls.push(s)});assert.equal(calls.length,3);assert.match(calls[1],/rs\.initiate/);assert.match(calls[1],/"host":"127\.0\.0\.1:37018"/);assert.ok(calls[2].includes(name));assert.match(calls[2],/isWritablePrimary/);});
test('rejects foreign replica name before shell access',async()=>{await assert.rejects(bootstrapReplica('NOACare',{run:async()=>assert.fail(),wait}),/INVALID_REPLICA_NAME/);});
test('ping retry then success',async()=>{let n=0;await wait(async()=>++n===2,'FAIL');assert.equal(n,2);});
test('ping timeout refuses initiation',async()=>{let n=0;await assert.rejects(bootstrapReplica(name,{wait,run:async s=>{n++;assert.match(s,/ping/);throw Error();}}),/MONGOSH_PING_TIMEOUT/);assert.equal(n,3);});
test('failed replica initiation stops before primary wait',async()=>{await assert.rejects(bootstrapReplica(name,{wait,run:async s=>{if(s.includes('initiate'))throw Error('INIT_FAIL');assert.match(s,/ping/);}}),/INIT_FAIL/);});
test('primary timeout does not proceed',async()=>{await assert.rejects(bootstrapReplica(name,{wait,run:async s=>{if(s.includes('hello'))throw Error();}}),/REPLICA_PRIMARY_TIMEOUT/);});
