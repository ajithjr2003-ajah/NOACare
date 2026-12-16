'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {buildReadRepository,id,version,TARGET}=require('./repository.cjs');const {definitions}=require('./schema-contract.cjs');
const session={inTransaction:()=>true};
function fixture({accountStatus='active',token=3,parentOwner='1',parentArchived=null,assessmentOwner='1',parentExists=true}={}) {
 const calls=[]; const docs={healthcare_professionals:[{id:'1',account_status:accountStatus,token_version:token,username:'fictional',professional_role:'healthcare_trainee',password_hash:'NOT_A_REAL_HASH',full_name:'Synthetic Tester'}],patients:parentExists?[{id:'3',professional_id:parentOwner,archived_at:parentArchived}]:[],assessments:[{id:'9',patient_id:'3',professional_id:assessmentOwner,version:1,status:'draft',patient_data:{synthetic:true}}]};
 const db={databaseName:TARGET,collection(name){return {async findOne(query,opts){calls.push({name,query,opts});const row=docs[name].find(d=>Object.entries(query).every(([k,v])=>v&&typeof v==='object'&&v.$type==='null'?d[k]===null:d[k]===v));if(!row)return null;return Object.fromEntries(Object.entries(row).filter(([k])=>opts.projection[k]===1));}}}};
 return {repo:buildReadRepository(db,{syntheticOnly:true}),calls,db};
}
test('preserves bigint precision',()=>assert.equal(id('9223372036854775807'),'9223372036854775807'));
for(const v of [0,-1,'01','9223372036854775808',9007199254740992,{$ne:''},null])test('rejects invalid id '+JSON.stringify(v),()=>assert.throws(()=>id(v),/INVALID_ID/));
test('rejects invalid token versions',()=>{for(const v of [-1,1.1,'3',2147483648])assert.throws(()=>version(v));});
test('rejects non-synthetic use',()=>assert.throws(()=>buildReadRepository(fixture().db),/SYNTHETIC_TARGET_REQUIRED/));
test('rejects incorrect database',()=>assert.throws(()=>buildReadRepository({databaseName:'production',collection(){}},{syntheticOnly:true}),/SYNTHETIC_TARGET_REQUIRED/));
test('requires active transaction context',async()=>assert.rejects(fixture().repo.sessionProfile('1',3),/SNAPSHOT_SESSION_REQUIRED/));
test('session profile excludes password material',async()=>{const p=await fixture().repo.sessionProfile('1',3,session);assert.equal(p.id,'1');assert.equal(p.password_hash,undefined);assert.equal(p.token_version,undefined);});
test('rejects suspended account',async()=>assert.equal(await fixture({accountStatus:'suspended'}).repo.ownedAssessment('1',3,'9',session),null));
test('rejects revoked token',async()=>assert.equal(await fixture({token:4}).repo.ownedAssessment('1',3,'9',session),null));
test('reads owned assessment in snapshot',async()=>{const f=fixture();assert.equal((await f.repo.ownedAssessment('1',3,'9',session)).id,'9');assert.equal(f.calls.length,3);assert.ok(f.calls.every(c=>c.opts.session===session));});
test('rejects foreign assessment',async()=>assert.equal(await fixture({assessmentOwner:'2'}).repo.ownedAssessment('1',3,'9',session),null));
test('rejects foreign parent',async()=>assert.equal(await fixture({parentOwner:'2'}).repo.ownedAssessment('1',3,'9',session),null));
test('rejects missing parent',async()=>assert.equal(await fixture({parentExists:false}).repo.ownedAssessment('1',3,'9',session),null));
test('rejects archived parent',async()=>assert.equal(await fixture({parentArchived:new Date()}).repo.ownedAssessment('1',3,'9',session),null));
test('rejects missing archive field',async()=>assert.equal(await fixture({parentArchived:false}).repo.ownedAssessment('1',3,'9',session),null));
test('rejects query operator injection',async()=>assert.rejects(fixture().repo.ownedAssessment({$ne:''},3,'9',session),/INVALID_ID/));
test('schema contract includes all synthetic candidate collections',()=>assert.equal(Object.keys(definitions).length,8));
test('owner scoped patient uniqueness is specified',()=>assert.ok(definitions.patients.indexes.some(i=>i.unique&&i.key.professional_id&&i.key.patient_code)));
test('normalized account uniqueness is specified',()=>assert.ok(definitions.healthcare_professionals.indexes.some(i=>i.unique&&i.key.username_normalized)));
test('clinical approval ledgers excluded',()=>assert.equal(definitions.assessment_authorization_events,undefined));
