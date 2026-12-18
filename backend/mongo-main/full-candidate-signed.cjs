'use strict';
// Disposable local test application only. Never accepts production signing keys or an Atlas target.
const {generateKeyPairSync,randomUUID}=require('node:crypto');
const {fictional}=require('./rehearsal-scope.cjs');
const {assertCandidate,TARGET}=require('./main-candidate-scope.cjs');
const services=new WeakSet();
const {id,version}=require('../mongo-rehearsal/repository.cjs');
const {checkAssessment,checkCorrection}=require('../mongo-rehearsal/exact-snapshot.cjs');
const {historicalIndiaApprovalAllowed}=require('../validation/indiaScope.cjs');
const {appendEvent,loadAuthorizationKey,verifyHistory,summarizeAuthorization}=require('../security/clinicalAuthorization');
const {signAssessmentSnapshot,signCorrectionSnapshot}=require('../security/assessmentSnapshot');
const {logSafeError}=require('../security/safeLogger');
const MARK='SYNTHETIC_REHEARSAL_ONLY';
const fail=code=>{throw Object.assign(Error(code),{code});};
const pem=()=>generateKeyPairSync('ed25519').privateKey.export({format:'pem',type:'pkcs8'});
const exactVersion=v=>Number.isInteger(v)&&v>=1&&v<=2147483647;
function buildCandidateSignedApi({db,client,env,syntheticLedger,checkpointStore}={}){
 assertCandidate(db,client,env);
 if(syntheticLedger!==true||env.NOACARE_SYNTHETIC_SIGNED_API!=='true'||db?.databaseName!==TARGET||typeof client?.startSession!=='function'||env.NOACARE_AUTHORIZATION_ED25519_PRIVATE_KEY||env.NOACARE_EXPORT_ED25519_PRIVATE_KEY||env.NOACARE_CLINICAL_AUTHORIZATION_ENABLED==='true'||env.NOACARE_CORRECTION_AUTHORIZATION_ENABLED==='true')fail('SYNTHETIC_SIGNED_API_REQUIRED');
 if(checkpointStore!==undefined&&!require('./synthetic-checkpoint-store.cjs').isSyntheticCheckpoint(checkpointStore))fail('SYNTHETIC_CHECKPOINT_REQUIRED');
 const key=loadAuthorizationKey(checkpointStore?.authorizationPem??pem()), exportPem=checkpointStore?.exportPem??pem(), heads=checkpointStore??new Map();
 let checkpointFailed=false;
 // In-process test checkpoint only. Serialize operations so committed head and reads agree.
 // A persistent independently maintained external checkpoint is still required for production.
 let queue=Promise.resolve();
 const serial=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p;};
 const accounts=db.collection('healthcare_professionals'),patients=db.collection('patients'),assessments=db.collection('assessments'),amendments=db.collection('assessment_amendments');
 const ledger={assessment:db.collection('assessment_authorization_events'),correction:db.collection('correction_authorization_events')};
 async function tx(fn){const s=client.startSession();try{return await s.withTransaction(()=>fn(s),{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});}finally{await s.endSession();}}
 async function subject(actor,scope,s,write){
  const own=id(actor?.id),q={id:own,account_status:'active',token_version:version(actor?.tokenVersion)};
  const account=await accounts.findOne(q,{session:s});if(!account||!fictional(account))fail('ACCOUNT_DENIED');
  if(write&&account.professional_role!=='doctor')fail('DOCTOR_REQUIRED');
  if(write&&(await accounts.updateOne(q,{$set:{migration_write_nonce:randomUUID()}},{session:s})).matchedCount!==1)fail('ACCOUNT_DENIED');
  let c=null,aid;
  if(scope.kind==='correction') {c=await amendments.findOne({id:id(scope.correctionId),patient_id:id(scope.patientId),professional_id:own},{session:s});if(!c)fail('NOT_FOUND');aid=id(c.source_assessment_id);}
  else if(scope.kind==='assessment')aid=id(scope.assessmentId);else fail('INVALID_REQUEST');
  const a=await assessments.findOne({id:aid,professional_id:own},{session:s});if(!a)fail('NOT_FOUND');
  const pq={id:id(a.patient_id),professional_id:own,archived_at:{$type:'null'}};
  const p=await patients.findOne(pq,{session:s});if(!p||!/^SYNTH-[A-Z0-9-]{1,24}$/.test(p.patient_code))fail('NOT_FOUND');
  if(write&&(await patients.updateOne(pq,{$set:{migration_write_nonce:randomUUID()}},{session:s})).matchedCount!==1)fail('NOT_FOUND');
  if(a.status!=='completed'||!exactVersion(a.version))fail('VERSION_CONFLICT');
  checkAssessment(a);if(c)checkCorrection(c,a);
  if(a.patient_data?.regulatoryRegion!=='India'||!historicalIndiaApprovalAllowed(a.patient_data))fail('INDIA_SCOPE_REQUIRED');
  return {...a,professional_role:account.professional_role,exported_at:new Date(),...(c?{correction_id:c.id,correction_data_text:c.correction_data_text,correction_created_at_text:c.correction_created_at_text,correction_reason:c.reason}:{})};
 }
 async function run(actor,scope,operation,input={}){return serial(async()=>{
  if(checkpointFailed)fail('LEDGER_CHECKPOINT_UNAVAILABLE');
  const writing=operation==='decision';
  if(!['history','decision','export'].includes(operation))fail('INVALID_REQUEST');
  if((writing||operation==='export')&&!exactVersion(input.expectedVersion))fail('INVALID_REQUEST');
  if(writing&&(!['approve','reject','revoke'].includes(input.decision)||typeof input.rationale!=='string'||!input.rationale.trim()||input.rationale.trim().length>2000||!(input.expectedHeadHash===null||typeof input.expectedHeadHash==='string'&&/^[a-f0-9]{64}$/.test(input.expectedHeadHash))))fail('INVALID_REQUEST');
  const result=await tx(async s=>{
   const a=await subject(actor,scope,s,writing);
   if((writing||operation==='export')&&a.version!==input.expectedVersion)fail('VERSION_CONFLICT');
   const correction=scope.kind==='correction',field=correction?'correction_id':'assessment_id',hashField=correction?'correction_sha256':'assessment_sha256',sid=correction?a.correction_id:a.id,tag=scope.kind+':'+sid;
   const rows=await ledger[scope.kind].aggregate([{$match:{[field]:sid}},{$sort:{event_sequence:1}},{$limit:1001}],{session:s}).toArray();
   if(rows.length>1000||rows.some(r=>r.actor_id!==a.professional_id||r.assessment_version!==a.version))fail('LEDGER_INTEGRITY_FAILED');
   const head=heads.get(tag),events=verifyHistory(a,rows.map(r=>({...r,assessment_sha256:r[hashField]})),key);
   if((head?.count??0)!==events.length||(head?.hash??null)!==(events.at(-1)?.eventHash??null))fail('LEDGER_CHECKPOINT_MISMATCH');
   if(writing){
    if(input.expectedHeadHash!==(events.at(-1)?.eventHash??null))fail('HEAD_CONFLICT');
    if(events.length>=1000||!summarizeAuthorization(a,events).allowedDecisions.includes(input.decision))fail('INVALID_TRANSITION');
    const e=appendEvent(a,key,events.at(-1),a.professional_id,input.decision,input.rationale.trim());
    const row={[field]:sid,event_sequence:e.sequence,assessment_version:e.version,decision:e.decision,actor_id:e.actorId,rationale:e.rationale,recorded_at_exact:e.recordedAt.slice(0,-1)+'000Z',[hashField]:e.assessmentHash,previous_sha256:e.previousHash,event_sha256:e.eventHash,key_fingerprint:e.keyFingerprint,signature:e.signature};
    if(!(await ledger[scope.kind].insertOne(row,{session:s})).acknowledged)fail('LEDGER_WRITE_FAILED');
    events.push(e);
   }
   const latest=events.at(-1),authorization={...summarizeAuthorization(a,events),headHash:latest?.eventHash??null,scope:MARK,clinicalRelease:'NOT_AUTHORIZED',actionable:false};
   let response={success:true,scope:MARK,clinicalRelease:'NOT_AUTHORIZED',actionable:false,authorization,events};
   if(operation==='export'){
    const metadata={version:a.version,status:authorization.status,asOf:a.exported_at.toISOString(),[correction?'correctionHash':'assessmentHash']:latest?.assessmentHash??null,decisionEventHash:latest?.eventHash??null,decisionRecordedAt:latest?.recordedAt??null,ledgerHeadHash:latest?.eventHash??null,authorizationKeyFingerprint:key.fingerprint,scope:MARK,clinicalRelease:'NOT_AUTHORIZED',actionable:false};
    const report=correction?signCorrectionSnapshot(a,exportPem,metadata):signAssessmentSnapshot(a,exportPem,metadata);
    response={...report,scope:MARK,clinicalRelease:'NOT_AUTHORIZED',actionable:false};
   }
   return {tag,response,head:{count:events.length,hash:latest?.eventHash??null}};
  });
  if(writing){try{heads.set(result.tag,result.head);}catch(e){checkpointFailed=true;fail('LEDGER_CHECKPOINT_UNAVAILABLE');}}
  return result.response;
 });}
 const service=Object.freeze({run});services.add(service);return service;
}
function mountSyntheticSignedApi(router,service){
 const codes={INVALID_ID:400,INVALID_VERSION:400,INVALID_REQUEST:400,ACCOUNT_DENIED:401,DOCTOR_REQUIRED:403,NOT_FOUND:404,VERSION_CONFLICT:409,HEAD_CONFLICT:409,INVALID_TRANSITION:409,INDIA_SCOPE_REQUIRED:409};
 for(const [path,kind] of [['/assessment/:assessmentId','assessment'],['/:patientId/corrections/:correctionId','correction']]){
  const handler=operation=>async(req,res)=>{res.set('Cache-Control','no-store');try{const q=req.query?.version;const input=operation==='export'?{expectedVersion:typeof q==='string'&&/^[1-9]\d{0,9}$/.test(q)?Number(q):NaN}:req.body;const out=await service.run(req.user,{kind,...req.params},operation,input);return res.status(operation==='decision'?201:200).json(out);}catch(e){const code=e?.code??e?.message,status=codes[code]??503;if(status===503)logSafeError('SYNTHETIC SIGNED API ERROR',e);return res.status(status).json({success:false,code:status===503?'AUTHORIZATION_UNAVAILABLE':code,scope:MARK,clinicalRelease:'NOT_AUTHORIZED'});}};
  router.get(path+'/authorization',handler('history'));router.post(path+'/authorization',handler('decision'));router.get(path+'/export',handler('export'));
 }
}
module.exports={buildCandidateSignedApi,mountSyntheticSignedApi,isCandidateSignedApi:s=>services.has(s)};
