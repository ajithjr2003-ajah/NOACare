"use strict";
const test=require('node:test');const assert=require('node:assert/strict');
const {verifyTap}=require('../scripts/verify-release-tests.cjs');
const good='# tests 10\n# suites 0\n# pass 10\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 1.234\n';
test('Update28: accepts exact zero-failure TAP footer including CRLF',()=>{assert.equal(verifyTap('TAP version 13\n'+good,10,0).pass,10);assert.equal(verifyTap(good.replaceAll('\n','\r\n'),10,0).tests,10);});
for(const key of ['fail','cancelled','skipped','todo'])test('Update28: rejects nonzero '+key,()=>assert.throws(()=>verifyTap(good.replace('# '+key+' 0','# '+key+' 1'),10,0)));
test('Update28: rejects short or inflated test count',()=>{assert.throws(()=>verifyTap(good,11,0));assert.throws(()=>verifyTap(good,9,0));assert.throws(()=>verifyTap(good.replace('# pass 10','# pass 9'),10,0));});
test('Update28: rejects failed process, missing footer and extra output',()=>{assert.throws(()=>verifyTap(good,10,1));assert.throws(()=>verifyTap(good,10,null));assert.throws(()=>verifyTap(good.replace('# fail 0\n',''),10,0));assert.throws(()=>verifyTap(good+'unexpected',10,0));});
