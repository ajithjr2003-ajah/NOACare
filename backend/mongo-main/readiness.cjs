'use strict';
// Read-only production-target metadata inspection. Never reads patient documents or writes collections.
const {HOST,TARGET,mainUri,assertTarget}=require('./target.cjs');
const {inspectIndex}=require('../mongo-rehearsal/preflight.cjs');
const {definitions}=require('../mongo-rehearsal/schema-contract-v4.cjs');
const {isDeepStrictEqual}=require('node:util');
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const equal=(a,b)=>isDeepStrictEqual(canonical(a),canonical(b));
async function inspect(db){
 assertTarget(db);const ping=await db.command({ping:1});if(ping?.ok!==1)throw Error('PING_FAILED');
 const hello=await db.command({hello:1});if(!hello?.setName||!Number.isFinite(hello.logicalSessionTimeoutMinutes))throw Error('TRANSACTION_TOPOLOGY_REQUIRED');
 const meta=await db.listCollections({}, {nameOnly:false}).toArray();
 const absent=[],differences=[];for(const [name,d] of Object.entries(definitions)){
  const c=meta.find(x=>x.name===name);if(!c){absent.push(name);continue;}
  if(c.type!=='collection'||!equal(c.options?.validator,d.validator)||(c.options?.validationAction??'error')!=='error'||(c.options?.validationLevel??'strict')!=='strict'||c.options?.collation)differences.push(`${name}:VALIDATOR`);
  const indexes=await db.collection(name).listIndexes().toArray();for(const i of d.indexes)if(!inspectIndex(indexes.find(x=>x.name===i.name),i))differences.push(`${name}:${i.name}`);
  if(indexes.some(i=>i.name!=='_id_'&&!d.indexes.some(x=>x.name===i.name)))differences.push(`${name}:EXTRA_INDEX`);
 }
 return {target:TARGET,host:HOST,connectivity:'PASSED',replicaSet:true,collections:meta.length,emptyCollectionSet:meta.length===0,referenceSchema:'SYNTHETIC_V4_COMPARISON_ONLY',referenceCollections:Object.keys(definitions).length,missingReferenceCollections:absent,referenceMetadataDifferences:differences,unexpectedCollectionCount:meta.filter(c=>!Object.hasOwn(definitions,c.name)).length,productionSchemaApproved:false,productionSchemaMatched:false,patientDocumentsRead:0,writeOperations:0,transactions:'NOT_EXECUTED',databaseApply:'LOCKED',deployment:'NOT_AUTHORIZED',clinicalRelease:'NOT_AUTHORIZED'};
}
async function main(){if(!/^v24\./.test(process.version))throw Error('NODE24_REQUIRED');const uri=mainUri(process.env.NOACARE_MAIN_CHECK_URI);if(require('mongodb/package.json').version!=='7.10.0')throw Error('VALIDATED_DRIVER_REQUIRED');const {MongoClient}=require('mongodb');const c=new MongoClient(uri,{tls:true,serverSelectionTimeoutMS:15000,connectTimeoutMS:10000,appName:'NOACare-main-readonly-readiness'});try{await c.connect();console.log(JSON.stringify(await inspect(c.db(TARGET)),null,2));}finally{await c.close();}}
if(require.main===module)main().catch(()=>{console.error('MAIN_READ_ONLY_PREFLIGHT_FAILED; credentials and data withheld');process.exitCode=1});
module.exports={inspect};
