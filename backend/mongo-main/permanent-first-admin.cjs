'use strict';
// One-time, offline operator for a NEW independently verified administrator.
// Does not modify held accounts, expose an HTTP route, or authorize clinical use.
const fs=require('node:fs'),path=require('node:path');
const {sha,metadata}=require('./production-activation-core.cjs');
const ad=require('./permanent-admission.cjs');
const {verifyBuild}=require('./permanent-render-deployment.cjs');
const {buildPlan}=require('./main-initialization-plan.cjs');
const {inspectTarget}=require('./main-migration-inventory.cjs');
const {uriCheck}=require('./main-runtime-identity.cjs');
const {registration}=require('./production-account-policy.cjs');
const {DISABLED,eligibleAccount}=require('./main-candidate-scope.cjs');
const {id}=require('../mongo-rehearsal/repository.cjs');
const {durableWrite}=require('./permanent-migration-operator.cjs');
const fail=c=>{throw Error(c)};
const EVENT='4b6d518e-b00f-48bd-bd63-c036aa561b6b';
const hashPattern=/^[a-f0-9]{64}$/;
const bcryptPattern=/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/;
function identity(profile){
 const keys=['fullName','professionalEmail','username','professionRole','registrationNumber','country','institution','termsAccepted','privacyAccepted','professionalDeclaration'];
 if(!profile||Object.keys(profile).some(k=>!keys.includes(k)))fail('ADMIN_PROFILE_FIELDS');
 const row=registration({...profile,password:'Validation-only-placeholder!'});
 if(!eligibleAccount(row)||!['doctor','pharmacist','independent_pharmacist','clinical_pharmacist'].includes(row.professional_role))fail('ADMIN_PROFESSIONAL_ELIGIBILITY');
 return row;
}
function review({receipt,trust,build,request,importReport,profile,sourceSha256,now=Date.now()}){
 const p=ad.verifyAuthorization(receipt,trust,{scope:'ACCOUNT_SERVICE_ONLY',implementationSha256:build.implementationSha256,requestSha256:request.requestSha256,now});
 if(!Buffer.isBuffer(importReport)||sha(importReport)!==p.importReportSha256)fail('ADMIN_IMPORT_BINDING');
 const r=JSON.parse(importReport);
 if(r.status!=='HELD_IMPORT_COMMITTED_NOT_CUTOVER'||r.requestSha256!==request.requestSha256||r.implementationSha256!==build.implementationSha256||r.productionCutoverAllowed!==false||r.clinicalRelease!=='NOT_AUTHORIZED'||r.collections!==11||r.indexes!==24||r.heldAccounts!==2||r.heldPatients!==5||r.counters!==5||r.legacyArchiveSeparate!==10)fail('ADMIN_IMPORT_NOT_RECONCILED');
 const row=identity(profile);
 if(!hashPattern.test(sourceSha256??'')||p.bootstrapSourceSha256!==sourceSha256||!hashPattern.test(build.deploymentSha256??'')||p.bootstrapDeploymentSha256!==build.deploymentSha256||p.bootstrapIdentitySha256!==sha(JSON.stringify(row))||p.adminIds.length!==1||p.attestations?.bootstrapWriterFenceVerified!==true||p.attestations?.firstAdministratorEnrollmentReviewed!==true)fail('ADMIN_BOOTSTRAP_REVIEW_BINDING');
 return {row,adminId:id(p.adminIds[0]),receiptSha256:sha(JSON.stringify(receipt))};
}
async function enroll({db,client,verifyTarget,password,passwords,clock=Date.now,...inputs}){
 const initial=review({...inputs,now:clock()});
 if(db?.databaseName!=='NOACare'||typeof client?.startSession!=='function'||typeof verifyTarget!=='function'||typeof passwords?.hash!=='function')fail('ADMIN_TARGET_REQUIRED');
 if(typeof password!=='string'||password.length<16||Buffer.byteLength(password,'utf8')>72)fail('ADMIN_PASSWORD_POLICY');
 if(await verifyTarget()!==true)fail('ADMIN_TARGET_UNVERIFIED');
 const password_hash=await passwords.hash(password,12);
 if(!bcryptPattern.test(password_hash)||password_hash===password)fail('ADMIN_HASH_INVALID');
 const s=client.startSession();
 try{return await s.withTransaction(async()=>{
  const {row,adminId,receiptSha256}=review({...inputs,now:clock()});
  if(adminId!==initial.adminId||receiptSha256!==initial.receiptSha256)fail('ADMIN_REVIEW_CHANGED');
  const opts={session:s},accounts=db.collection('healthcare_professionals'),counters=db.collection('migration_counters'),audit=db.collection('noacare_workspace_audit');
  if(await audit.findOne({event_id:EVENT,phase:'committed'},opts))fail('ADMIN_BOOTSTRAP_ALREADY_COMMITTED');
  if(await accounts.countDocuments({},opts)!==2||(await accounts.countDocuments({account_status:'pending',password_hash:DISABLED},opts)+await accounts.countDocuments({account_status:'suspended',password_hash:DISABLED},opts))!==2)fail('ADMIN_EXPECTED_TWO_HELD_ACCOUNTS');
  if(await accounts.findOne({$or:[{id:adminId},{email_normalized:row.email_normalized},{username_normalized:row.username_normalized}]},opts))fail('ADMIN_IDENTITY_CONFLICT');
  const c=await counters.findOne({_id:'healthcare_professionals'},opts);
  if(!c||typeof c.last_id!=='string'||!/^([1-9][0-9]{0,18}|0)$/.test(c.last_id)||id((BigInt(c.last_id)+1n).toString())!==adminId)fail('ADMIN_COUNTER_CONFLICT');
  if((await counters.updateOne({_id:'healthcare_professionals',last_id:c.last_id},{$set:{last_id:adminId}},opts)).matchedCount!==1)fail('ADMIN_COUNTER_CONFLICT');
  const now=new Date(clock());
  const doc={...row,id:adminId,account_status:'active',password_hash,created_at:now};
  if(!(await accounts.insertOne(doc,opts)).acknowledged)fail('ADMIN_INSERT_FAILED');
  const event_data={action:'first-verified-administrator-enrollment',administrator_id:adminId,receipt_sha256:receiptSha256,clinical_release:'NOT_AUTHORIZED'};
  for(const phase of ['intent','committed'])if(!(await audit.insertOne({event_id:EVENT,phase,event_data,recorded_at:now},opts)).acknowledged)fail('ADMIN_AUDIT_FAILED');
  return {status:'FIRST_ADMIN_ENROLLED_NOT_CUTOVER',adminId,receiptSha256,clinicalRelease:'NOT_AUTHORIZED',productionCutoverAllowed:false};
 },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});}finally{await s.endSession()}
}
async function run({root,manifestPath,requestPath,receiptPath,reportPath,profilePath,out,env=process.env}){
 if(process.version!=='v24.24.0'||env.NODE_ENV!=='production'||env.NOACARE_TEST_MODE==='true'||env.NOACARE_PILOT_MODE==='true'||env.NOACARE_ISOLATED_TEST_MODE==='true')fail('ADMIN_PRODUCTION_ENV_REQUIRED');
 if(fs.realpathSync(root)!==fs.realpathSync(path.resolve(__dirname,'../..')))fail('ADMIN_SOURCE_ROOT_MISMATCH');
 const build=verifyBuild(root,ad.readJson(manifestPath)),request=ad.readJson(requestPath),receipt=ad.readJson(receiptPath),trust=ad.loadTrust(env),importReport=fs.readFileSync(reportPath),profile=ad.readJson(profilePath),sourceSha256=sha(fs.readFileSync(__filename));
 const inputs={build,request,receipt,trust,importReport,profile,sourceSha256};review(inputs);
 const uri=uriCheck(env.NOACARE_MAIN_RUNTIME_URI);if(require('mongodb/package.json').version!=='7.10.0')fail('PINNED_DRIVER_REQUIRED');
 const password=env.NOACARE_INITIAL_ADMIN_PASSWORD;if(typeof password!=='string'||password.length<16||Buffer.byteLength(password)>72)fail('ADMIN_PASSWORD_POLICY');
 const client=new (require('mongodb').MongoClient)(uri,{tls:true,serverSelectionTimeoutMS:20000,connectTimeoutMS:10000,maxPoolSize:2});
 try{await client.connect();const db=client.db('NOACare');const verifyTarget=async()=>{const t=await inspectTarget(db);await metadata(db,buildPlan());const hello=await db.command({hello:1});return hello.setName==='atlas-wjswp7-shard-0'&&hello.isWritablePrimary===true&&t.connectivity==='PASSED'&&t.replicaSet===true&&t.role.proposalMatches===true&&t.proposalMetadataMatches===true;};
 if(!await verifyTarget())fail('ADMIN_TARGET_UNVERIFIED');
 // Exclusive local intent prevents blind retries after an uncertain commit. The database audit is also unique.
 const priv=path.join(env.LOCALAPPDATA,'NOACare','PrivateMigrationBackups');
 durableWrite(path.join(priv,'FirstAdministratorEnrollment.intent.json'),{status:'RECONCILE_IF_INTERRUPTED',receiptSha256:sha(JSON.stringify(receipt))});
 const result=await enroll({...inputs,db,client,verifyTarget,password,passwords:require('bcryptjs')});durableWrite(path.join(out,'FirstAdministratorEnrollmentReport.json'),result);return result;
 }finally{await client.close()}
}
if(require.main===module){const [root,manifestPath,requestPath,receiptPath,reportPath,profilePath,out]=process.argv.slice(2);run({root,manifestPath,requestPath,receiptPath,reportPath,profilePath,out}).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{console.error('FIRST_ADMIN_STOP; do not retry uncertain writes; private details withheld');process.exitCode=1});}
module.exports={identity,review,enroll};
