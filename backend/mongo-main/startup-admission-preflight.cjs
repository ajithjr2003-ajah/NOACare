'use strict';
// Production admission preparation only. No HTTP listener, data migration, or writes.
const {HOST,TARGET}=require('./target.cjs');
const {buildPlan,runtimePermissions}=require('./main-initialization-plan.cjs');
const {inspectMainRelease}=require('./release-preflight.cjs');
const RUNTIME_USER='NOACareRuntimeApp';
function runtimeUri(uri){
 if(typeof uri!=='string'||!uri.startsWith('mongodb+srv://')||/[\s]/.test(uri))throw Error('RUNTIME_SRV_REQUIRED');
 let u;try{u=new URL(uri)}catch{throw Error('INVALID_RUNTIME_URI')}
 if(u.hostname!==HOST||u.port||u.pathname!=='/'+TARGET||u.username!==RUNTIME_USER||!u.password||u.hash)throw Error('EXACT_RUNTIME_TARGET_REQUIRED');
 const seen=new Set(),allowed=new Set(['retrywrites','w','authsource','tls','appname']);
 for(const [name,value] of u.searchParams){const k=name.toLowerCase();if(!allowed.has(k)||seen.has(k)||(['tls','retrywrites'].includes(k)&&value!=='true')||(k==='w'&&value!=='majority')||(k==='authsource'&&value!=='admin'))throw Error('UNSAFE_RUNTIME_URI_OPTION');seen.add(k)}
 if(!['retrywrites','w','authsource'].every(k=>seen.has(k)))throw Error('REQUIRED_RUNTIME_URI_OPTIONS');
 return uri;
}
function evaluateRuntimeIdentity(response){
 const expected=runtimePermissions(),required=new Set(expected.flatMap(p=>p.actions.map(a=>JSON.stringify([p.resource.collection,a]))));
 const info=response?.authInfo,users=info?.authenticatedUsers,privs=info?.authenticatedUserPrivileges;
 const unavailable={verified:false,proposalMatches:false,missingCount:required.size,unexpectedCount:null};
 if(response?.ok!==1||!Array.isArray(users)||users.length!==1||users[0]?.user!==RUNTIME_USER||users[0]?.db!=='admin'||!Array.isArray(privs)||!privs.length)return unavailable;
 const names=new Set(expected.map(p=>p.resource.collection)),actual=new Set();let extra=0;
 for(const p of privs){const r=p?.resource;if(!r||!Array.isArray(p.actions)||!p.actions.length||p.actions.some(x=>typeof x!=='string'||!x))return unavailable;
  if(Object.keys(r).sort().join(',')!=='collection,db'||r.db!==TARGET||typeof r.collection!=='string'||!names.has(r.collection)){extra+=p.actions.length;continue;}
  for(const action of p.actions)actual.add(JSON.stringify([r.collection,action]));
 }
 const missing=[...required].filter(x=>!actual.has(x)).length,unexpected=[...actual].filter(x=>!required.has(x)).length+extra;
 return {verified:true,proposalMatches:missing===0&&unexpected===0,missingCount:missing,unexpectedCount:unexpected};
}
async function inspectStartupAdmission(db){
 if(db?.databaseName!==TARGET)throw Error('EXACT_RUNTIME_TARGET_REQUIRED');
 const plan=buildPlan(),role=evaluateRuntimeIdentity(await db.command({connectionStatus:1,showPrivileges:true}));
 const blockers=[];
 if(!role.proposalMatches)blockers.push('RUNTIME_IDENTITY_OR_PRIVILEGES_NOT_VERIFIED');
 let metadata=null;
 // Never enumerate metadata under a mismatched or broad identity.
 if(role.proposalMatches){
  const r=await inspectMainRelease(db);
  metadata={connectivity:r.connectivity,replicaSet:r.replicaSet,expectedCollections:r.expectedCollections,actualCollections:r.actualCollections,missingCollections:r.missingCollections,metadataDrift:r.metadataDrift,unexpectedCollectionCount:r.unexpectedCollectionCount,schemaSha256:r.proposedSchemaSha256,proposalMetadataMatches:r.proposalMetadataMatches};
  if(!r.proposalMetadataMatches||r.proposedSchemaSha256!==plan.schemaSha256)blockers.push('SCHEMA_METADATA_NOT_VERIFIED');
 }
 blockers.push('INDEPENDENT_SCHEMA_AND_MIGRATION_AUTHORIZATION_NOT_VERIFIED','PRODUCTION_REPOSITORIES_AND_SIGNING_CUSTODY_NOT_ADMITTED','LIVE_TRANSACTION_AND_BROWSER_ACCEPTANCE_NOT_VERIFIED','CLINICAL_RELEASE_NOT_AUTHORIZED');
 return {format:'NOACARE_STARTUP_ADMISSION_PREFLIGHT_V1',target:{host:HOST,database:TARGET},runtimeUser:RUNTIME_USER,planSha256:plan.planSha256,schemaSha256:plan.schemaSha256,role,metadata,blockers,patientRecordsRead:0,writeOperations:0,startupAllowed:false,databaseApply:'LOCKED',clinicalRelease:'NOT_AUTHORIZED',deployment:'NOT_AUTHORIZED'};
}
async function main(){
 if(process.version!=='v24.24.0')throw Error('VALIDATED_NODE_REQUIRED');
 const uri=runtimeUri(process.env.NOACARE_MAIN_RUNTIME_URI);
 if(require('mongodb/package.json').version!=='7.10.0')throw Error('VALIDATED_DRIVER_REQUIRED');
 const {MongoClient}=require('mongodb'),client=new MongoClient(uri,{tls:true,serverSelectionTimeoutMS:15000,connectTimeoutMS:10000,appName:'NOACare-startup-admission-preflight'});
 try{await client.connect();const report=await inspectStartupAdmission(client.db(TARGET));console.log(JSON.stringify(report,null,2));process.exitCode=2;}finally{await client.close();}
}
if(require.main===module)main().catch(()=>{console.error('STARTUP_ADMISSION_PREFLIGHT_FAILED; credentials and database details withheld');process.exitCode=1});
module.exports={RUNTIME_USER,runtimeUri,evaluateRuntimeIdentity,inspectStartupAdmission};
