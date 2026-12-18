'use strict';
// Read-only schema/replica set validation. No DDL, seed, CRUD mutation, or server listen.
const {isDeepStrictEqual}=require('node:util');
const {TARGET,id}=require('./repository.cjs');
const contract=require('./schema-contract-v4.cjs');
function safeUri(uri,host){
 if(typeof host!=='string'||!/^[-a-z0-9.]+\.mongodb\.net$/.test(host)||typeof uri!=='string'||!uri.startsWith('mongodb+srv://'))throw Error('ATLAS_SRV_REQUIRED');
 let u;try{u=new URL(uri)}catch{throw Error('INVALID_URI')}
 if(u.hostname!==host||u.port||u.pathname!==`/${TARGET}`||!u.username||!u.password||u.hash)throw Error('EXACT_SYNTHETIC_TARGET_REQUIRED');
 const allowed=new Set(['retrywrites','w','appname','authsource','tls','ssl']);const seen=new Set();
 for(const [key,val] of u.searchParams){const k=key.toLowerCase();if(!allowed.has(k)||seen.has(k)||(['tls','ssl','retrywrites'].includes(k)&&val.toLowerCase()!=='true')||(k==='w'&&val!=='majority')||(k==='authsource'&&val!=='admin'))throw Error('UNSAFE_URI_OPTION');seen.add(k)}
 return uri;
}
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
const same=(a,b)=>isDeepStrictEqual(canonical(a),canonical(b));
function inspectIndex(actual,expected){return !!actual&&isDeepStrictEqual(Object.entries(actual.key||{}),Object.entries(expected.key))&&!!actual.unique===!!expected.unique&&same(actual.partialFilterExpression??null,expected.partialFilterExpression??null)&&!actual.sparse&&!actual.hidden&&!Object.hasOwn(actual,"expireAfterSeconds")&&!actual.collation;}
async function verifySchema(db){
 if(db?.databaseName!==TARGET)throw Error('SYNTHETIC_TARGET_REQUIRED');
 const hello=await db.command({hello:1});if(!hello.setName||!Number.isFinite(hello.logicalSessionTimeoutMinutes))throw Error('TRANSACTION_TOPOLOGY_REQUIRED');
 const collectionInfo=await db.listCollections({}, {nameOnly:false}).toArray(),errors=[];
 const expectedNames=Object.keys(contract.definitions).sort();
 if(!same(collectionInfo.map(c=>c.name).sort(),expectedNames))errors.push('COLLECTION_SET_MISMATCH');
 for(const [name,d] of Object.entries(contract.definitions)){
  const c=collectionInfo.find(x=>x.name===name);if(!c)continue;
  if(c.type!=='collection'||!same(c.options?.validator,d.validator)||(c.options?.validationLevel??'strict')!=='strict'||(c.options?.validationAction??'error')!=='error'||c.options?.collation)errors.push(`${name}:VALIDATOR_MISMATCH`);
  const indexes=await db.collection(name).listIndexes().toArray();
  for(const i of d.indexes)if(!inspectIndex(indexes.find(x=>x.name===i.name),i))errors.push(`${name}:${i.name}:INDEX_MISMATCH`);
  if(indexes.some(i=>i.name!=='_id_'&&!d.indexes.some(x=>x.name===i.name)))errors.push(`${name}:UNEXPECTED_INDEX`);
 }
 if(!errors.length){const counters=await db.collection('migration_counters').find({}, {projection:{_id:1,last_id:1}}).toArray();if(counters.length!==4||contract.counterSeedForEmptySyntheticDb.some(seed=>!counters.some(c=>c._id===seed._id)))errors.push('COUNTER_SET_MISMATCH');
  for(const c of counters){try{if(c.last_id!=='0')id(c.last_id);const rows=await db.collection(c._id).aggregate([{$project:{id:1,len:{$strLenBytes:'$id'}}},{$sort:{len:-1,id:-1}},{$limit:1}]).toArray();if(rows.length&&BigInt(id(rows[0].id))>BigInt(c.last_id))errors.push(`${c._id}:COUNTER_BEHIND`)}catch{errors.push('INVALID_COUNTER')}}}
 return {schemaMatched:errors.length===0,errors,databaseApply:'LOCKED',clinicalRelease:'NOT_AUTHORIZED',runtimeReady:false};
}
async function main(){const uri=safeUri(process.env.NOACARE_MONGO_URI,process.env.NOACARE_MONGO_EXPECTED_HOST);const {MongoClient}=require('mongodb');const client=new MongoClient(uri,{tls:true,serverSelectionTimeoutMS:10000,connectTimeoutMS:10000,appName:'NOACare-readonly-preflight'});try{await client.connect();const r=await verifySchema(client.db(TARGET));console.log(JSON.stringify(r,null,2));if(!r.schemaMatched)process.exitCode=1;}finally{await client.close()}}
if(require.main===module)main().catch(()=>{console.error('READ_ONLY_PREFLIGHT_FAILED (details withheld to protect credentials)');process.exitCode=1});
module.exports={safeUri,inspectIndex,verifySchema};
