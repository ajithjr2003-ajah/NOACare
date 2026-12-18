'use strict';
// Review candidate: actual DDL/import algorithm, no production connection factory or CLI apply.
// Only a separately approved operator adapter may call the executor after external authorization.
const {createHash,createPublicKey,verify}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {buildPlan}=require('./main-initialization-plan.cjs');
const {inspectIndex}=require('../mongo-rehearsal/preflight.cjs');
const {DISABLED}=require('./main-candidate-scope.cjs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const hex=/^[a-f0-9]{64}$/;
const fail=c=>{throw Error(c)};
const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'&&!(v instanceof Date)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const same=(a,b)=>isDeepStrictEqual(canon(a),canon(b));
const attestations=['schemaAdopted','migrationOperatorAuthorized','sourceWritersQuiesced','targetWritersQuiesced','recoveryAndArchiveCustodyVerified','productionRuntimeReviewed','independentSigningAndCheckpointCustodyVerified','currentClinicalBuildReviewed','deploymentSecurityReviewed'];
function requireReview(request,receipt,trust,now=Date.now()){
 if(!request||request.format!=='NOACARE_ACTIVATION_REVIEW_REQUEST_V1'||!hex.test(request.requestSha256)||sha(JSON.stringify(request.body))!==request.requestSha256||request.body?.target?.database!=='NOACare'||request.body?.target?.host!=='noacare.coan6ou.mongodb.net'||request.body?.schemaSha256!==buildPlan().schemaSha256)fail('REVIEW_REQUEST_INVALID');
 const b=request.body,plan=buildPlan();if(b.planSha256!==plan.planSha256||![b.baselineSha256,b.executorSha256,b.mappingSha256,...['source','bundle','archive','handoff','recovery'].map(k=>b.artifacts?.[k])].every(x=>typeof x==='string'&&hex.test(x))||b.heldAccounts!==2||b.heldPatients!==5||b.legacyRecordsSeparate!==10||b.collections!==11||b.indexes!==24||b.counters!==5||b.clinicalReleaseAuthorized!==false||b.productionCutoverAuthorized!==false||!same(b.requiredIndependentAttestations,attestations))fail('REVIEW_REQUEST_INVALID');
 if(!receipt||!trust||!hex.test(trust.expectedPublicKeySha256)||typeof trust.publicKeyPem!=='string')fail('EXTERNAL_REVIEW_REQUIRED');
 const p=receipt.payload;if(!p||p.format!=='NOACARE_MIGRATION_AUTHORIZATION_V1'||p.requestSha256!==request.requestSha256||p.scope!=='HELD_RECORD_IMPORT_ONLY'||typeof p.reviewerReference!=='string'||!p.reviewerReference.trim()||p.reviewerReference.length>200||!Number.isSafeInteger(p.issuedAt)||!Number.isSafeInteger(p.expiresAt)||p.issuedAt>now||p.expiresAt<=now||p.expiresAt-p.issuedAt>86400000||!attestations.every(k=>p.attestations?.[k]===true)||p.clinicalReleaseAuthorized!==false||p.productionCutoverAuthorized!==false||typeof receipt.signature!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(receipt.signature))fail('REVIEW_SCOPE_OR_EXPIRY_INVALID');
 let key;try{key=createPublicKey(trust.publicKeyPem)}catch{fail('EXTERNAL_REVIEW_KEY_INVALID')}
 if(key.asymmetricKeyType!=='ed25519'||sha(key.export({type:'spki',format:'der'}))!==trust.expectedPublicKeySha256||!verify(null,Buffer.from(JSON.stringify(p)),key,Buffer.from(receipt.signature,'base64')))fail('EXTERNAL_REVIEW_SIGNATURE_INVALID');
 return true;
}
function checkedMapping(mapped){
 const plan=buildPlan(), counters=plan.phases[2].documents.map(d=>d._id).sort();
 if(!mapped||mapped.accounts?.length!==2||mapped.patients?.length!==5||mapped.legacy?.length!==10||mapped.counters?.length!==5||!same(mapped.counters.map(c=>c._id).sort(),counters))fail('MAPPING_SHAPE_INVALID');
 const owners=new Set(mapped.accounts.map(a=>a.id)),pids=new Set(mapped.patients.map(p=>p.id));
 if(owners.size!==2||pids.size!==5||mapped.accounts.some(a=>!['pending','suspended'].includes(a.account_status)||a.password_hash!==DISABLED||a.token_version!==0)||mapped.patients.some(p=>!owners.has(p.professional_id)))fail('MAPPING_IDENTITY_INVALID');
 const high=(rows)=>rows.reduce((n,r)=>BigInt(r.id)>n?BigInt(r.id):n,0n).toString();
 const expected={healthcare_professionals:high(mapped.accounts),patients:high(mapped.patients),assessments:high(mapped.legacy.filter(r=>r.kind==='assessment')),assessment_amendments:high(mapped.legacy.filter(r=>r.kind==='correction')),account_verification_audit:'0'};
 if(mapped.legacy.filter(r=>r.kind==='assessment').length!==8||mapped.legacy.filter(r=>r.kind==='correction').length!==2||mapped.legacy.some(r=>r.verification!=='HISTORICAL_UNVERIFIED_READ_ONLY'||!owners.has(r.ownerId)||!pids.has(r.patientId))||mapped.counters.some(c=>c.last_id!==expected[c._id]))fail('MAPPING_COUNTER_OR_LEGACY_INVALID');
 return {healthcare_professionals:mapped.accounts,patients:mapped.patients,migration_counters:mapped.counters};
}
function mappingDigest(mapped){checkedMapping(mapped);return sha(JSON.stringify(canon(mapped)))}
async function metadata(db,plan){
 const meta=await db.listCollections({}, {nameOnly:false}).toArray();
 if(meta.length!==plan.phases[0].commands.length||new Set(meta.map(c=>c.name)).size!==meta.length)fail('TARGET_METADATA_MISMATCH');
 let total=0;for(const cmd of plan.phases[0].commands){const c=meta.find(x=>x.name===cmd.create);if(!c||c.type!=='collection'||!same(c.options?.validator,cmd.validator)||(c.options?.validationLevel??'strict')!=='strict'||(c.options?.validationAction??'error')!=='error'||Object.keys(c.options??{}).some(k=>!['validator','validationLevel','validationAction'].includes(k)))fail('TARGET_VALIDATOR_MISMATCH');const indexes=await db.collection(cmd.create).listIndexes().toArray(),expected=plan.phases[1].commands.find(x=>x.createIndexes===cmd.create)?.indexes??[];if(indexes.length!==expected.length+1||!indexes.some(x=>x.name==='_id_'&&same(x.key,{_id:1}))||expected.some(e=>!inspectIndex(indexes.find(x=>x.name===e.name),e)))fail('TARGET_INDEX_MISMATCH');total+=expected.length;}
 if(total!==24)fail('TARGET_INDEX_COUNT');
}
// DDL is non-atomic. A partial execution is deliberately not resumed or cleaned up.
// No driver or credentials are accepted by this module. The operator adapter must verify identity,
// topology, source quiescence and exact deployment source independently before it can be used.
async function executeReviewed({db,client,request,receipt,trust,mapped,verifySource,verifyOperator,now=Date.now()}){
 requireReview(request,receipt,trust,now);
 const groups=checkedMapping(mapped), plan=buildPlan();
 if(mappingDigest(mapped)!==request.body.mappingSha256||db?.databaseName!=='NOACare'||typeof verifySource!=='function'||typeof verifyOperator!=='function')fail('EXECUTION_BINDING_INVALID');
 if(await verifyOperator()!==true||await verifySource()!==true)fail('OPERATOR_OR_SOURCE_RECHECK_FAILED');
 if((await db.listCollections().toArray()).length!==0)fail('TARGET_NOT_EMPTY_STOP_REVIEW');
 let phase='DDL_CREATE_COLLECTIONS';try{
 for(const cmd of plan.phases[0].commands)await db.command({...cmd,writeConcern:{w:'majority'}});
 phase='DDL_CREATE_INDEXES';
 for(const cmd of plan.phases[1].commands)await db.command({...cmd,writeConcern:{w:'majority'}});
 phase='METADATA_RECHECK';await metadata(db,plan);if(await verifySource()!==true)fail('SOURCE_RECHECK_FAILED');
 phase='IMPORT_TRANSACTION';
 const s=client.startSession();try{await s.withTransaction(async()=>{
  for(const {create:n} of plan.phases[0].commands)if(await db.collection(n).countDocuments({}, {session:s})!==0)fail('TARGET_NONEMPTY_BEFORE_IMPORT');
  for(const [n,rows] of Object.entries(groups)){const result=await db.collection(n).insertMany(structuredClone(rows),{session:s,ordered:true});if(result.insertedCount!==rows.length)fail('INSERT_COUNT_MISMATCH');}
  for(const [n,rows] of Object.entries(groups)){
   const read=await db.collection(n).find({}, {session:s,projection:n==='migration_counters'?{}:{_id:0}}).toArray();
   const sort=x=>[...x].sort((a,b)=>String(a.id??a._id).localeCompare(String(b.id??b._id)));
   if(!same(sort(read),sort(rows)))fail('IMPORT_READBACK_MISMATCH');
  }
  for(const {create:n} of plan.phases[0].commands)if(!Object.hasOwn(groups,n)&&await db.collection(n).countDocuments({}, {session:s})!==0)fail('UNEXPECTED_HISTORICAL_OR_LEDGER_IMPORT');
 },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}});}finally{await s.endSession()}
 phase='POST_COMMIT_SOURCE_RECHECK';
 // No automatic rollback or retry after uncertain or confirmed commit.
 if(await verifySource()!==true)fail('SOURCE_RECHECK_FAILED_AFTER_COMMIT');
 return {status:'HELD_IMPORT_COMMITTED_NOT_CUTOVER',collections:11,indexes:24,heldAccounts:2,heldPatients:5,counters:5,legacyArchiveSeparate:10,clinicalRelease:'NOT_AUTHORIZED',productionCutoverAllowed:false};
 }catch(e){const err=Error('MIGRATION_STOP_RECONCILE_REQUIRED');err.phase=phase;err.mayHaveWritten=true;err.clinicalRelease='NOT_AUTHORIZED';throw err;}
}
module.exports={sha,attestations,requireReview,checkedMapping,mappingDigest,metadata,executeReviewed};
