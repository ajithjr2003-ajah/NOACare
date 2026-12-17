'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {loopbackRequest}=require('./loopback-http.cjs');
test('native loopback test transport preserves explicit Host and JSON body and cookies',async t=>{
 const server=http.createServer(async(req,res)=>{let body='';for await(const b of req)body+=b;res.setHeader('Set-Cookie',['a=1; Secure','b=2; HttpOnly']);res.end(JSON.stringify({host:req.headers.host,body:JSON.parse(body),auth:req.headers.authorization}));});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});t.after(()=>new Promise(resolve=>server.close(resolve)));
 const r=await loopbackRequest(`http://127.0.0.1:${server.address().port}`,'/api/auth/login',{method:'POST',headers:{Host:'fictional-noacare.onrender.com',Authorization:'Basic ZmljdGlvbmFs','Content-Type':'application/json'},body:{synthetic:true}});
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{host:'fictional-noacare.onrender.com',body:{synthetic:true},auth:'Basic ZmljdGlvbmFs'});assert.deepEqual(r.headers.getSetCookie(),['a=1; Secure','b=2; HttpOnly']);
});
test('native test transport refuses non-loopback targets and absolute paths',()=>{assert.throws(()=>loopbackRequest('https://example.invalid:443','/'),/LOOPBACK_TEST_TARGET_REQUIRED/);assert.throws(()=>loopbackRequest('http://127.0.0.1:12345','//example.invalid'),/LOOPBACK_TEST_TARGET_REQUIRED/);});
