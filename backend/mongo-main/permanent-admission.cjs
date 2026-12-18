'use strict';
// Production admission; no trust anchor, approval, credentials or production data is shipped.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {sha,requireReview}=require('./production-activation-core.cjs');
const {buildPlan}=require('./main-initialization-plan.cjs');
const {verifyManifest}=require('./production-activation-preflight.cjs');
const hex=/^[a-f0-9]{64}$/;const fail=c=>{throw Error(c)};
function readJson(p){return JSON.parse(fs.readFileSync(p,'utf8'));}
function verifyFiles(root,manifest){
 if(!Array.isArray(manifest?.files)||manifest.files.length!==560||!Array.isArray(manifest.additions)||manifest.additions.length!==6)fail('PERMANENT_MANIFEST_SHAPE');
 const all=[...manifest.files,...manifest.additions];if(new Set(all.map(x=>x.path)).size!==all.length)fail('PERMANENT_MANIFEST_DUPLICATE');
 const original=verifyManifest(root,{files:manifest.files.slice(0,557)});
 for(const f of all.slice(557)){if(!/^backend\/mongo-main\/[a-z0-9-]+(?:\.test)?\.cjs$/.test(f.path)||!hex.test(f.sha256))fail('PERMANENT_MANIFEST_PATH');const p=path.resolve(root,f.path);if(!fs.lstatSync(p).isFile()||path.relative(path.resolve(root),fs.realpathSync(p)).split(path.sep).join('/')!==f.path||sha(fs.readFileSync(p))!==f.sha256)fail('PERMANENT_SOURCE_CHANGED');}
 return {baselineSha256:original,implementationSha256:sha(JSON.stringify(all)),executorSha256:all.find(x=>x.path==='backend/mongo-main/production-activation-core.cjs')?.sha256};
}
function verifyAuthorization(receipt,trust,{scope,implementationSha256,requestSha256,now=Date.now()}){
 if(!trust||!hex.test(trust.expectedPublicKeySha256)||typeof trust.publicKeyPem!=='string')fail('EXTERNAL_TRUST_REQUIRED');
 const p=receipt?.payload;if(!p||p.format!=='NOACARE_PERMANENT_AUTHORIZATION_V1'||p.scope!==scope||p.implementationSha256!==implementationSha256||p.requestSha256!==requestSha256||p.schemaSha256!==buildPlan().schemaSha256||p.target!=='NOACare'||p.clinicalReleaseAuthorized!==false||p.productionCutoverAuthorized!==false||typeof p.reviewerReference!=='string'||!p.reviewerReference.trim()||p.reviewerReference.length>200||!Number.isSafeInteger(p.issuedAt)||!Number.isSafeInteger(p.expiresAt)||p.issuedAt>now||p.expiresAt<=now||p.expiresAt-p.issuedAt>86400000||!['OPERATOR_IMPORT','ACCOUNT_SERVICE_ONLY'].includes(scope))fail('PERMANENT_AUTHORIZATION_SCOPE');
 const key=crypto.createPublicKey(trust.publicKeyPem);if(key.asymmetricKeyType!=='ed25519'||sha(key.export({type:'spki',format:'der'}))!==trust.expectedPublicKeySha256||typeof receipt.signature!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(receipt.signature)||!crypto.verify(null,Buffer.from(JSON.stringify(p)),key,Buffer.from(receipt.signature,'base64')))fail('PERMANENT_AUTHORIZATION_SIGNATURE');
 if(scope==='OPERATOR_IMPORT'&&(!['sourceWriterFenceVerified','targetWriterFenceVerified','maintenanceCredentialCustodyVerified','operatorImplementationReviewed'].every(k=>p.attestations?.[k]===true)))fail('OPERATOR_REVIEW_REQUIRED');
 if(scope==='ACCOUNT_SERVICE_ONLY'&&(!['accountServiceReviewed','importReconciled','administratorIdentityVerified','tlsIngressReviewed','clinicalRoutesLocked'].every(k=>p.attestations?.[k]===true)||!hex.test(p.importReportSha256)||!Array.isArray(p.adminIds)||!p.adminIds.length||p.adminIds.some(x=>typeof x!=='string'||!(/^[1-9]\d{0,18}$/).test(x))||new Set(p.adminIds).size!==p.adminIds.length))fail('ACCOUNT_SERVICE_REVIEW_REQUIRED');
 return p;
}
function bindReview(request,receipt,trust,build){requireReview(request,receipt,trust);if(request.body.baselineSha256!==build.baselineSha256||request.body.executorSha256!==build.executorSha256)fail('REVIEW_BUILD_MISMATCH');}
function loadTrust(env){if(!env.NOACARE_EXTERNAL_REVIEW_PUBLIC_KEY_FILE||!env.NOACARE_EXTERNAL_REVIEW_KEY_PIN)fail('EXTERNAL_TRUST_REQUIRED');return {publicKeyPem:fs.readFileSync(env.NOACARE_EXTERNAL_REVIEW_PUBLIC_KEY_FILE,'utf8'),expectedPublicKeySha256:env.NOACARE_EXTERNAL_REVIEW_KEY_PIN};}
const approved=new WeakMap();
async function admitAccountContext({db,client,receipt,trust,build,request,importReport,env,verifyTarget}){
 const p=verifyAuthorization(receipt,trust,{scope:'ACCOUNT_SERVICE_ONLY',implementationSha256:build.implementationSha256,requestSha256:request.requestSha256});
 if(sha(importReport)!==p.importReportSha256)fail('IMPORT_REPORT_BINDING');const report=JSON.parse(importReport);
 if(report.status!=='HELD_IMPORT_COMMITTED_NOT_CUTOVER'||report.requestSha256!==request.requestSha256||report.implementationSha256!==build.implementationSha256||report.productionCutoverAllowed!==false||report.clinicalRelease!=='NOT_AUTHORIZED')fail('IMPORT_NOT_RECONCILED');
 if(db?.databaseName!=='NOACare'||typeof client?.startSession!=='function'||env.NODE_ENV!=='production'||env.NOACARE_TEST_MODE==='true'||env.NOACARE_PILOT_MODE==='true'||typeof env.JWT_SECRET!=='string'||Buffer.byteLength(env.JWT_SECRET)<48)fail('ACCOUNT_RUNTIME_CONFIGURATION');
 let origin;try{origin=new URL(env.FRONTEND_URL)}catch{fail('HTTPS_ORIGIN_REQUIRED')}
 if(origin.protocol!=='https:'||origin.origin!==env.FRONTEND_URL||p.origin!==origin.origin||env.FRONTEND_URLS||env.NOACARE_ISOLATED_TEST_MODE==='true')fail('HTTPS_ORIGIN_REQUIRED');
 if(await verifyTarget()!==true)fail('ACCOUNT_TARGET_UNVERIFIED');
 // Migration does not activate anyone. A separately verified administrator must already exist.
 for(const id of p.adminIds){const row=await db.collection('healthcare_professionals').findOne({id,account_status:'active',country:'India'});if(!require('./main-candidate-scope.cjs').eligibleAccount(row)||!/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(row.password_hash??''))fail('ADMIN_BOOTSTRAP_REQUIRED');}
 const ctx=Object.freeze({db,client,env:Object.freeze({NODE_ENV:'production',FRONTEND_URL:origin.origin,JWT_SECRET:env.JWT_SECRET}),adminIds:Object.freeze([...p.adminIds]),expiresAt:p.expiresAt});approved.set(ctx,true);return ctx;
}
function assertAccountContext(ctx,db,client){if(!approved.has(ctx)||ctx.db!==db||ctx.client!==client||Date.now()>=ctx.expiresAt)fail('PRODUCTION_ACCOUNT_CONTEXT_REQUIRED');}
module.exports={verifyFiles,verifyAuthorization,bindReview,loadTrust,readJson,admitAccountContext,assertAccountContext};

if(require.main===module){try{const b=verifyFiles(process.argv[2],readJson(process.argv[3]));console.log(JSON.stringify({status:"PERMANENT_ADAPTERS_INSTALLED_REVIEW_REQUIRED",...b,filesVerified:566,productionWrites:0,clinicalRelease:"NOT_AUTHORIZED",productionStartup:"NOT_STARTED"},null,2));}catch{console.error("INSTALLED_MANIFEST_VERIFICATION_FAILED");process.exitCode=1;}}
