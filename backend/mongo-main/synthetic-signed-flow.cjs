'use strict';
// Shared assertions used by simulated HTTP and real local MongoDB HTTP tests.
const assert=require('node:assert/strict');
const {createPublicKey,verify}=require('node:crypto');
async function runSignedFlow({doctor,other,aid,pid,cid,v,f}){
 const base=`/api/patients/assessment/${aid}`,cor=`/api/patients/${pid}/corrections/${cid}`;
 async function check(c,path,status,method='GET',body,extra){const r=await c(path,method,body,extra);assert.equal(r.status,status,`${method} ${path}: ${JSON.stringify(r.body)}`);return r.body;}
 const body=(decision,expectedHeadHash=null)=>({decision,expectedHeadHash,expectedVersion:v,rationale:'Fictional rehearsal decision only'});
 const get=p=>check(doctor,p+'/authorization',200);
 const write=(p,b,status=201)=>check(doctor,p+'/authorization',status,'POST',b);
 function verifyExport(report,kind,status){assert.equal(report.scope,'SYNTHETIC_REHEARSAL_ONLY');assert.equal(report.clinicalRelease,'NOT_AUTHORIZED');assert.equal(report.actionable,false);const payload=Buffer.from(report.payload,'base64'),key=createPublicKey({key:Buffer.from(report.publicKeySpki,'base64'),type:'spki',format:'der'});assert.ok(verify(null,payload,key,Buffer.from(report.signature,'base64')));const parsed=JSON.parse(payload);const a=parsed[kind==='assessment'?'clinicalAuthorization':'correctionAuthorization'];assert.equal(a.status,status);assert.equal(a.clinicalRelease,'NOT_AUTHORIZED');assert.equal(a.scope,'SYNTHETIC_REHEARSAL_ONLY');assert.equal(a.actionable,false);return parsed;}
 assert.equal((await get(base)).authorization.status,'unreviewed');
 await check(other,base+'/authorization',404);await check(other,cor+'/export?version='+v,404);
 await check(doctor,base+'/authorization',403,'POST',body('approve'),{'X-CSRF-Token':'wrong'});
 await write(base,{...body('approve'),expectedVersion:v+1},409);
 await write(base,{...body('approve'),expectedHeadHash:undefined},400);
 const before=structuredClone(await f.state());f.reject('assessment_authorization_events');await write(base,body('approve'),503);f.reject(null);assert.deepEqual(await f.state(),before);
 const a=await write(base,body('approve'));assert.equal(a.authorization.status,'approved');assert.equal(a.actionable,false);const head=a.authorization.headHash;
 await write(base,body('reject',head),409);await write(base,body('revoke'),409);
 const c=await write(cor,body('reject'));assert.equal(c.authorization.status,'rejected');assert.equal((await get(base)).authorization.status,'approved');
 verifyExport(await check(doctor,base+'/export?version='+v,200),'assessment','approved');
 verifyExport(await check(doctor,cor+'/export?version='+v,200),'correction','rejected');
 await check(doctor,base+'/export?version='+(v+1),409);
 const a2=await write(base,body('revoke',head));assert.equal(a2.authorization.status,'revoked');
 const a3=await write(base,body('approve',a2.authorization.headHash));assert.equal(a3.events.length,3);
 assert.equal((await get(cor)).events.length,1);
 verifyExport(await check(doctor,base+'/export?version='+v,200),'assessment','approved');
 const state=await f.state();assert.equal(state.assessment_authorization_events.length,3);assert.equal(state.correction_authorization_events.length,1);
 console.log('SYNTHETIC SIGNED API: separate decision chains, exact exports, owner/CSRF/version/head checks and rollback PASS');
}
module.exports={runSignedFlow};
