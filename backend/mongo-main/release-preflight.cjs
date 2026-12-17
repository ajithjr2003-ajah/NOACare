'use strict';
// Main NOACare release preflight. Metadata only. Never applies schema, reads clinical records,
// provisions users, or authorizes release. Existing credentials and database remain unchanged.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {HOST,TARGET,USER,mainUri,assertTarget}=require('./target.cjs');
const proposal=require('./proposed-production-schema.cjs');
const {inspectIndex}=require('../mongo-rehearsal/preflight.cjs');
const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const same=(a,b)=>isDeepStrictEqual(canon(a),canon(b));
const ledgerNames=['assessment_authorization_events','correction_authorization_events','account_verification_audit','noacare_workspace_audit'];
const blocked=new Set(['update','remove','dropCollection','dropDatabase','renameCollectionSameDB','collMod','bypassDocumentValidation','anyAction','dropIndex']);
function analyzePrivileges(response){
 const a=response?.authInfo, users=a?.authenticatedUsers, p=a?.authenticatedUserPrivileges;
 const unavailable={verified:false,authenticatedExpectedUser:false,ledgerMutationGranted:null,unsafeActionCategories:[],runtimeRoleReady:false};
 if(response?.ok!==1||!Array.isArray(users)||!Array.isArray(p)||!p.length||users.length!==1||users[0].user!==USER||users[0].db!=='admin')return unavailable;
 if(p.some(x=>!x?.resource||!Array.isArray(x.actions)||x.actions.some(y=>typeof y!=='string')))return unavailable;
 const categories=new Set();let broad=false;
 for(const {resource:r,actions} of p){
  // anyResource and cluster-wide privileges cannot be treated as a scoped runtime role.
  if(r.anyResource===true||r.cluster===true||r.db===''||typeof r.db!=='string'||typeof r.collection!=='string')broad=true;
  if(r.anyResource===true||r.db===''||r.db===TARGET){
   if(r.anyResource===true||r.collection===''||ledgerNames.includes(r.collection))for(const k of actions)if(blocked.has(k))categories.add(k);
  }
 }
 // Deliberately never certify a role based on a partial deny-list; requires full adopted allowlist.
 return {verified:true,authenticatedExpectedUser:true,ledgerMutationGranted:categories.size>0,unsafeActionCategories:[...categories].sort(),broadPrivilegeObserved:broad,runtimeRoleReady:false};
}
async function inspectMainRelease(db){
 assertTarget(db);
 if((await db.command({ping:1}))?.ok!==1)throw Error('PING_FAILED');
 const hello=await db.command({hello:1});if(!hello?.setName||!Number.isFinite(hello.logicalSessionTimeoutMinutes))throw Error('TRANSACTION_TOPOLOGY_REQUIRED');
 const meta=await db.listCollections({}, {nameOnly:false}).toArray();
 if(!Array.isArray(meta)||new Set(meta.map(x=>x.name)).size!==meta.length)throw Error('INVALID_METADATA');
 const missing=[],drift=[];
 for(const [name,d] of Object.entries(proposal.definitions)){
  const c=meta.find(x=>x.name===name);if(!c){missing.push(name);continue;}
  if(c.type!=='collection'||!same(c.options?.validator,d.validator)||(c.options?.validationAction??'error')!=='error'||(c.options?.validationLevel??'strict')!=='strict'||c.options?.collation||c.options?.capped||c.options?.timeseries||c.options?.clusteredIndex||c.options?.encryptedFields)drift.push(`${name}:COLLECTION_OPTIONS`);
  const indexes=await db.collection(name).listIndexes().toArray();
  if(!indexes.some(x=>x.name==='_id_'&&same(x.key,{_id:1})))drift.push(`${name}:MISSING_ID_INDEX`);
  for(const x of d.indexes)if(!inspectIndex(indexes.find(i=>i.name===x.name),x))drift.push(`${name}:${x.name}:INDEX_MISMATCH`);
  if(indexes.some(x=>x.name!=='_id_'&&!d.indexes.some(i=>i.name===x.name)))drift.push(`${name}:UNEXPECTED_INDEX`);
 }
 let privileges;try{privileges=analyzePrivileges(await db.command({connectionStatus:1,showPrivileges:true}));}catch{privileges=analyzePrivileges(null);}
 const unexpected=meta.filter(x=>!Object.hasOwn(proposal.definitions,x.name)).length;
 const schemaDigest=createHash('sha256').update(JSON.stringify(proposal)).digest('hex');
 return {application:'NOACare',database:TARGET,host:HOST,connectivity:'PASSED',replicaSet:true,proposedSchema:proposal.version,proposedSchemaSha256:schemaDigest,expectedCollections:Object.keys(proposal.definitions).length,actualCollections:meta.length,missingCollections:missing,metadataDrift:drift,unexpectedCollectionCount:unexpected,proposalMetadataMatches:missing.length===0&&drift.length===0&&unexpected===0,privileges,patientRecordsRead:0,writeOperations:0,actualTransactions:'NOT_EXECUTED',databaseApply:'LOCKED',schemaApproval:'NOT_VERIFIED',clinicalRelease:'NOT_AUTHORIZED',deployment:'NOT_AUTHORIZED'};
}
async function main(){
 if(!/^v24\./.test(process.version))throw Error('NODE24_REQUIRED');
 const uri=mainUri(process.env.NOACARE_MAIN_CHECK_URI);
 if(require('mongodb/package.json').version!=='7.10.0')throw Error('VALIDATED_DRIVER_REQUIRED');
 const {MongoClient}=require('mongodb');const c=new MongoClient(uri,{tls:true,serverSelectionTimeoutMS:15000,connectTimeoutMS:10000,appName:'NOACare-main-release-preflight'});
 try{await c.connect();console.log(JSON.stringify(await inspectMainRelease(c.db(TARGET)),null,2));}finally{await c.close();}
}
if(require.main===module)main().catch(()=>{console.error('MAIN_RELEASE_PREFLIGHT_FAILED; credentials and database details withheld');process.exitCode=1});
module.exports={inspectMainRelease,analyzePrivileges};
