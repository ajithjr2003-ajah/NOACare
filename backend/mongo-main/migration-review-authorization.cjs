'use strict';
// Offline review and verification contract. Does not connect to MongoDB or grant write access.
const {createHash,createPublicKey,verify}=require('node:crypto');
const {buildPlan}=require('./main-initialization-plan.cjs');
const HEX=/^[a-f0-9]{64}$/, COMMIT=/^[a-f0-9]{40}$/, ID=/^[A-Za-z0-9][A-Za-z0-9._@-]{2,127}$/;
const MAX_MS=7*24*60*60*1000;
function fail(code){throw Error(code)}
function exact(obj,keys){return !!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join('|')===[...keys].sort().join('|')}
function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}
function bytes(v){return Buffer.from(JSON.stringify(canonical(v)),'utf8')}
function hash(v){return createHash('sha256').update(bytes(v)).digest('hex')}
function iso(s){if(typeof s!=='string')fail('INVALID_REVIEW_WINDOW');const t=Date.parse(s);if(!Number.isFinite(t)||new Date(t).toISOString()!==s)fail('INVALID_REVIEW_WINDOW');return t}
function identity(s){if(typeof s!=='string'||!ID.test(s))fail('INVALID_REVIEW_IDENTITY');return s}
function publicKey(pem,fingerprint){
 if(typeof pem!=='string'||!pem.startsWith('-----BEGIN PUBLIC KEY-----')||!HEX.test(fingerprint??''))fail('TRUST_ANCHOR_REQUIRED');
 let k;try{k=createPublicKey(pem)}catch{fail('INVALID_REVIEW_KEY')}
 if(k.asymmetricKeyType!=='ed25519')fail('ED25519_REVIEW_KEY_REQUIRED');
 const actual=createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex');
 if(actual!==fingerprint)fail('TRUST_FINGERPRINT_MISMATCH');return k;
}
function buildRequests({releaseCommit,reviewerId,operatorId,issuedAt,expiresAt}={}){
 const p=buildPlan();if(typeof releaseCommit!=='string'||!COMMIT.test(releaseCommit))fail('EXACT_RELEASE_COMMIT_REQUIRED');
 identity(reviewerId);identity(operatorId);if(reviewerId.toLowerCase()===operatorId.toLowerCase())fail('INDEPENDENT_REVIEWER_REQUIRED');
 const start=iso(issuedAt),end=iso(expiresAt);if(end<=start||end-start>MAX_MS)fail('INVALID_REVIEW_WINDOW');
 const common={format:'NOACARE_REVIEW_AUTHORIZATION_V1',releaseCommit,target:p.target,schemaSha256:p.schemaSha256,planSha256:p.planSha256,reviewerId,operatorId,issuedAt,expiresAt};
 const schema={...common,kind:'SCHEMA_ADOPTION',scope:'EMPTY_MAIN_SCHEMA_AND_INDEXES_ONLY'};
 const operator={...common,kind:'MIGRATION_OPERATOR',scope:'EMPTY_MAIN_INITIALIZATION_ONLY',schemaRequestSha256:hash(schema)};
 return {schema,operator};
}
function verifyEnvelope(envelope,expected,key){
 if(!exact(envelope,['payload','signature'])||!envelope.payload||!bytes(envelope.payload).equals(bytes(expected)))fail('REVIEW_PAYLOAD_MISMATCH');
 const sig=envelope.signature;if(typeof sig!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(sig))fail('INVALID_REVIEW_SIGNATURE');
 const raw=Buffer.from(sig,'base64');if(raw.length!==64||raw.toString('base64')!==sig||!verify(null,bytes(expected),key,raw))fail('INVALID_REVIEW_SIGNATURE');
}
function verifyReviewPackage({requests,signedSchema,signedOperator,reviewerPublicPem,expectedFingerprint,expectedReleaseCommit,now=Date.now()}={}){
 if(!exact(requests,['schema','operator'])||!requests.schema)fail('REVIEW_REQUESTS_REQUIRED');
 const s=requests.schema,expected=buildRequests({releaseCommit:expectedReleaseCommit,reviewerId:s.reviewerId,operatorId:s.operatorId,issuedAt:s.issuedAt,expiresAt:s.expiresAt});
 if(!bytes(requests).equals(bytes(expected)))fail('REVIEW_REQUEST_MISMATCH');
 if(!Number.isFinite(now)||now<iso(s.issuedAt)||now>=iso(s.expiresAt))fail('REVIEW_EXPIRED_OR_NOT_YET_VALID');
 const k=publicKey(reviewerPublicPem,expectedFingerprint);
 verifyEnvelope(signedSchema,expected.schema,k);verifyEnvelope(signedOperator,expected.operator,k);
 return {format:'NOACARE_OFFLINE_REVIEW_RESULT_V1',releaseCommit:expectedReleaseCommit,schemaSha256:s.schemaSha256,planSha256:s.planSha256,reviewerFingerprint:expectedFingerprint,signatureVerification:'PASSED',scope:'EMPTY_MAIN_INITIALIZATION_ONLY',liveApplyAllowed:false,startupAllowed:false,clinicalRelease:'NOT_AUTHORIZED',databaseWrites:0,remaining:['INDEPENDENT_TRUST_CUSTODY_AND_IDENTITY_VERIFICATION','LIVE_EMPTY_TARGET_AND_OPERATOR_PRIVILEGE_VERIFICATION','BACKUP_RESTORE_AND_QUIESCENCE_VERIFICATION','APPROVED_LIVE_OPERATOR_NOT_IMPLEMENTED']};
}
module.exports={buildRequests,verifyReviewPackage,bytes};
if(require.main===module){
 try{
  const fs=require('node:fs'),mode=process.argv[2],path=process.argv[3];
  if(!path||process.argv.length!==4||!['requests','verify'].includes(mode))fail('USAGE_REQUESTS_OR_VERIFY_JSON');
  const input=JSON.parse(fs.readFileSync(path,'utf8'));
  console.log(JSON.stringify(mode==='requests'?buildRequests(input):verifyReviewPackage({...input,now:Date.now()}),null,2));
 }catch{console.error('REVIEW_PACKAGE_REJECTED; inspect inputs locally');process.exitCode=1}
}
