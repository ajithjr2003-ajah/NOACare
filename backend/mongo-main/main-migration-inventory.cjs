'use strict';
// Main application migration inventory. No DDL, DML, application start or data export.
const {uriCheck,evaluate}=require('./main-runtime-identity.cjs');
const {buildPlan,runtimePermissions}=require('./main-initialization-plan.cjs');
const {inspectMainRelease}=require('./release-preflight.cjs');
const {TARGET}=require('./target.cjs');
const DIGEST='2311c36bcd6a2ddac1958f7bc20b55cb7b257e82d67d55bcb425c098bbcd4ec0';
const proposal=require('./proposed-production-schema.cjs');
const derived={healthcare_professionals:['email_normalized','username_normalized'],assessments:['patient_data_text','completed_at_text'],assessment_amendments:['correction_data_text','correction_created_at_text']};
const names=Object.keys(proposal.definitions).filter(n=>n!=='migration_counters');
function sourceUri(raw){
 if(typeof raw!=='string'||/[\r\n\t]/.test(raw))throw Error('SOURCE_URI_REQUIRED');
 let u;try{u=new URL(raw)}catch{throw Error('SOURCE_URI_INVALID')}
 if(!['postgres:','postgresql:'].includes(u.protocol)||!u.username||!u.password||u.hash||!/^\/[a-zA-Z0-9_-]+$/.test(u.pathname)||/test|synthetic|rehearsal|template/i.test(u.pathname)||u.pathname==='/postgres')throw Error('SOURCE_URI_NOT_MAIN');
 const local=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
 if(!local&&!u.hostname.endsWith('.neon.tech'))throw Error('SOURCE_HOST_NOT_SUPPORTED');
 const allowed=new Set(['sslmode','channel_binding']);const seen=new Set();for(const [k,v] of u.searchParams){if(!allowed.has(k)||seen.has(k)||(k==='sslmode'&&v!=='verify-full')||(k==='channel_binding'&&v!=='require'))throw Error('SOURCE_URI_UNSAFE_OPTION');seen.add(k)}
 if(!local&&u.searchParams.get('sslmode')!=='verify-full')throw Error('SOURCE_TLS_REQUIRED');
 return raw;
}
function describeColumns(table,columns){const expected=proposal.definitions[table].validator.$jsonSchema.required.filter(k=>k!=='_id'&&!(derived[table]||[]).includes(k));return {missingRequiredSourceColumns:expected.filter(x=>!columns.includes(x)),derivedFieldsRequireVerifiedMapping:derived[table]||[],unmappedSourceColumns:columns.filter(x=>!Object.hasOwn(proposal.definitions[table].validator.$jsonSchema.properties,x)).sort()};}
async function inspectSource(client){
 await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 try{
  await client.query("SET LOCAL statement_timeout = '30s'");
  await client.query("SET LOCAL lock_timeout = '5s'");
  await client.query('SET LOCAL row_security = off');
  const settings=(await client.query('SHOW transaction_read_only')).rows;
  if(settings?.[0]?.transaction_read_only!=='on')throw Error('SOURCE_NOT_READ_ONLY');
  const tables=(await client.query("SELECT c.relname AS name FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','f','v','m') ORDER BY c.relname")).rows;
  // Only fixed allowlisted table names are interpolated; no patient rows are exported.
  const actual=new Set(tables.map(t=>t.name));const report=[];
  for(const name of names){
   if(!actual.has(name)){report.push({table:name,present:false});continue;}
   const cols=(await client.query("SELECT a.attname AS name FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid=a.attrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=$1 AND a.attnum>0 AND NOT a.attisdropped AND c.relkind IN ('r','p') ORDER BY a.attnum",[name])).rows.map(x=>x.name);
   if(!cols.length)throw Error('SOURCE_RELATION_NOT_TABLE');
   const count=(await client.query(`SELECT count(*)::text AS count FROM public."${name}"`)).rows?.[0]?.count;
   if(typeof count!=='string'||!/^\d+$/.test(count))throw Error('SOURCE_COUNT_INVALID');
   report.push({table:name,present:true,rowCount:count,...describeColumns(name,cols)});
  }
  return {status:'READ_ONLY_INVENTORY_COMPLETE',tables:report,unexpectedRelationCount:[...actual].filter(n=>!names.includes(n)).length,recordsExported:0,writeOperations:0};
 }finally{await client.query('ROLLBACK');}
}
// Diagnostics contain fixed stage labels and categories only; never emit driver messages,
// topology details, connection strings, database rows or stacks.
const safeCodes=new Set(['INVALID_URI','INCORRECT_RUNTIME_TARGET','UNSAFE_URI_OPTIONS','MISSING_URI_OPTIONS','NODE24_REQUIRED','DRIVER_VERSION_MISMATCH','SCHEMA_PROPOSAL_CHANGED','WRONG_MAIN_DATABASE','MAIN_RUNTIME_ROLE_MISMATCH','EXACT_MAIN_TARGET_REQUIRED','PING_FAILED','TRANSACTION_TOPOLOGY_REQUIRED','INVALID_METADATA','SOURCE_URI_REQUIRED','SOURCE_URI_INVALID','SOURCE_URI_NOT_MAIN','SOURCE_HOST_NOT_SUPPORTED','SOURCE_URI_UNSAFE_OPTION','SOURCE_TLS_REQUIRED','SOURCE_NOT_READ_ONLY','SOURCE_RELATION_NOT_TABLE','SOURCE_COUNT_INVALID']);
function classifyFailure(error){
 const queue=[error],seen=new Set();let selection=false,network=false,timeout=false;
 while(queue.length&&seen.size<40){const e=queue.shift();if(!e||typeof e!=='object'||seen.has(e))continue;seen.add(e);
  if(safeCodes.has(e.message))return e.message;
  const code=e.code, name=e.name, message=typeof e.message==='string'?e.message:'';
  if(code===18||code==='28P01'||code==='28000'||/authentication failed|bad auth|auth failed/i.test(message))return 'AUTHENTICATION_REJECTED';
  if(code===13||code==='42501'||/not authorized|unauthorized/i.test(message))return 'COMMAND_PERMISSION_DENIED';
  if(['ENOTFOUND','EAI_AGAIN','ENODATA','ESERVFAIL','EREFUSED'].includes(code))return 'DNS_LOOKUP_FAILED';
  if(['CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN','ERR_TLS_CERT_ALTNAME_INVALID','UNABLE_TO_GET_ISSUER_CERT_LOCALLY'].includes(code)||/certificate verify|certificate has expired|TLS handshake|SSL routines/i.test(message))return 'TLS_HANDSHAKE_OR_CERTIFICATE_FAILURE';
  if(name==='MongoServerSelectionError')selection=true;
  if(name==='MongoNetworkError'||['ECONNREFUSED','ECONNRESET','ENETUNREACH','EHOSTUNREACH'].includes(code))network=true;
  if(name==='MongoNetworkTimeoutError'||code==='ETIMEDOUT'||code==='57014')timeout=true;
  if(code===8000)return 'ATLAS_COMMAND_REJECTED';
  queue.push(e.cause,e.error,e.reason);
  if(e.servers instanceof Map)for(const server of e.servers.values())queue.push(server.error);
 }
 return selection?'SERVER_SELECTION_FAILED_CHECK_IP_DNS_TLS':timeout?'CONNECTION_OR_QUERY_TIMEOUT':network?'NETWORK_CONNECTION_FAILED':'UNCLASSIFIED_FAILURE';
}
async function inspectTarget(db,mark=()=>{}){
 mark('ATLAS_TARGET_AND_SCHEMA');
 if(db.databaseName!==TARGET)throw Error('WRONG_MAIN_DATABASE');
 if(buildPlan().schemaSha256!==DIGEST)throw Error('SCHEMA_PROPOSAL_CHANGED');
 mark('ATLAS_RUNTIME_PERMISSION_CHECK');
 const role=evaluate(await db.command({connectionStatus:1,showPrivileges:true}),runtimePermissions());
 if(!role.verified||!role.proposalMatches)throw Error('MAIN_RUNTIME_ROLE_MISMATCH');
 // Pass an explicit metadata-only adapter, so the diagnostic stage identifies the exact command.
 const meta=await inspectMainRelease({databaseName:db.databaseName,
  command(q){mark(q.ping?'ATLAS_PING':q.hello?'ATLAS_REPLICA_TOPOLOGY':'ATLAS_METADATA_PERMISSION_RECHECK');return db.command(q);},
  listCollections(...args){mark('ATLAS_COLLECTION_METADATA');return db.listCollections(...args);},
  collection(name){mark('ATLAS_INDEX_METADATA');return {listIndexes(){return db.collection(name).listIndexes();}};}
 });
 mark('ATLAS_REPORT');
 return {database:TARGET,role,connectivity:meta.connectivity,replicaSet:meta.replicaSet,schemaSha256:meta.proposedSchemaSha256,actualCollections:meta.actualCollections,expectedCollections:meta.expectedCollections,missingCollections:meta.missingCollections,metadataDrift:meta.metadataDrift,unexpectedCollectionCount:meta.unexpectedCollectionCount,proposalMetadataMatches:meta.proposalMetadataMatches,patientRecordsRead:0,writeOperations:0};
}
function summarize(target,source){
 const blockers=['RELEASE_SPECIFIC_SCHEMA_ADOPTION_NOT_VERIFIED','PRODUCTION_REPOSITORY_ACTIVATION_NOT_IMPLEMENTED','INDEPENDENT_KEY_CUSTODY_AND_CHECKPOINTS_NOT_CONFIGURED','PRODUCTION_MIGRATION_RESTORE_AND_BROWSER_ACCEPTANCE_NOT_VERIFIED','CURRENT_CLINICAL_BUILD_VALIDATION_PENDING'];
 if(!target.proposalMetadataMatches)blockers.unshift('MAIN_SCHEMA_NOT_MATCHED');
 if(!source)blockers.unshift('POSTGRES_SOURCE_INVENTORY_PENDING');
 else{if(source.tables.some(t=>t.present&&t.missingRequiredSourceColumns.length))blockers.unshift('SOURCE_MAPPING_GAPS');if(source.tables.some(t=>t.present&&t.unmappedSourceColumns.length))blockers.unshift('SOURCE_UNMAPPED_COLUMNS');if(source.unexpectedRelationCount)blockers.unshift('SOURCE_UNEXPECTED_RELATIONS');if(source.tables.some(t=>t.present&&t.rowCount!=='0'))blockers.unshift('EXISTING_RECORD_MIGRATION_REQUIRED');if(source.tables.some(t=>!t.present))blockers.unshift('SOURCE_TABLE_COVERAGE_REVIEW_REQUIRED');}
 return {scope:'MAIN_PRODUCTION_MIGRATION_INVENTORY',target,source:source??{status:'NOT_RUN'},blockers,databaseApply:'LOCKED',clinicalRelease:'NOT_AUTHORIZED',productionCutoverAllowed:false,writeOperations:0};
}
let stage='LOCAL_RUNTIME';
const mark=value=>{stage=value;};
async function main(){
 if(!/^v24\./.test(process.version))throw Error('NODE24_REQUIRED');
 if(require('mongodb/package.json').version!=='7.10.0')throw Error('DRIVER_VERSION_MISMATCH');
 mark('ATLAS_URI_VALIDATION');
 const uri=uriCheck(process.env.NOACARE_ROLE_URI);
 mark('POSTGRES_URI_VALIDATION');
 const pgUri=process.env.NOACARE_MIGRATION_SOURCE_URI?sourceUri(process.env.NOACARE_MIGRATION_SOURCE_URI):null;
 mark('ATLAS_DRIVER_SETUP');
 const {MongoClient}=require('mongodb');const c=new MongoClient(uri,{tls:true,serverSelectionTimeoutMS:20000,connectTimeoutMS:10000,maxPoolSize:2});
 let target,primaryError;try{mark('ATLAS_CONNECT');await c.connect();target=await inspectTarget(c.db(TARGET),mark);}catch(e){primaryError=e;throw e;}finally{try{await c.close();}catch(e){if(!primaryError){mark('ATLAS_CLOSE');throw e;}}}
 let source;if(pgUri){mark('POSTGRES_DRIVER_SETUP');const {Client}=require('pg');const pg=new Client({connectionString:pgUri,connectionTimeoutMillis:10000,query_timeout:35000,enableChannelBinding:true});let failure;try{mark('POSTGRES_CONNECT');await pg.connect();mark('POSTGRES_READ_ONLY_INVENTORY');source=await inspectSource(pg);}catch(e){failure=e;throw e;}finally{try{await pg.end();}catch(e){if(!failure){mark('POSTGRES_CLOSE');throw e;}}}}
 mark('REPORT');console.log(JSON.stringify(summarize(target,source),null,2));
}
if(require.main===module)main().catch(e=>{console.error('MAIN_MIGRATION_INVENTORY_FAILED: '+stage+' / '+classifyFailure(e)+'; credentials and record details withheld');process.exitCode=1});
module.exports={sourceUri,describeColumns,inspectSource,inspectTarget,summarize,classifyFailure};
