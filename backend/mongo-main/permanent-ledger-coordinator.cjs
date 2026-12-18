'use strict';
// Unmounted integration component. Caller must establish authorized clinical scope;
// this module does not start a server, connect to Atlas, or change existing route locks.
const crypto=require('node:crypto');
const {loadAuthorizationKey,verifyHistory,appendEvent,summarizeAuthorization}=require('../security/clinicalAuthorization');
const {signAssessmentSnapshot,signCorrectionSnapshot}=require('../security/assessmentSnapshot');
const {id}=require('../mongo-rehearsal/repository.cjs');
const hex=/^[a-f0-9]{64}$/;const fail=c=>{throw Error(c)};
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const fingerprint=k=>hash(crypto.createPublicKey(k).export({type:'spki',format:'der'}));
const same=(a,b)=>a===null&&b===null||a!==null&&b!==null&&a?.count===b?.count&&a?.hash===b?.hash;
const head=events=>events.length?{count:events.length,hash:events.at(-1).eventHash}:null;
function createCoordinator({repository,checkpoint,authorizationPem,exportPem,authorizationPin,exportPin,checkpointClientPin,checkpointServicePin,retiredPublicKeys=[]}){
 const key=loadAuthorizationKey(authorizationPem,retiredPublicKeys),exportKey=crypto.createPrivateKey(exportPem);
 const pins=[authorizationPin,exportPin,checkpointClientPin,checkpointServicePin];
 if(exportKey.asymmetricKeyType!=='ed25519'||key.fingerprint!==authorizationPin||fingerprint(exportKey)!==exportPin||pins.some(p=>!hex.test(p??''))||new Set(pins).size!==4||[...key.verificationKeys.keys()].some(p=>p!==authorizationPin&&pins.includes(p)))fail('LEDGER_KEY_CONFIGURATION');
 if(typeof repository?.transaction!=='function'||typeof repository?.load!=='function'||typeof repository?.insert!=='function'||typeof checkpoint?.read!=='function'||typeof checkpoint?.advance!=='function')fail('LEDGER_DEPENDENCIES');
 // No external I/O within a driver-retryable MongoDB transaction. No automatic checkpoint repair.
 function checked(subject,rows,scope){
  const correction=scope.kind==='correction',field=correction?'correction_id':'assessment_id',content=correction?'correction_sha256':'assessment_sha256',sid=correction?subject.correction_id:subject.id;
  if(id(sid)!==scope.id||!Array.isArray(rows)||rows.length>1000||rows.some(r=>r[field]!==sid||r.actor_id!==subject.professional_id||r.assessment_version!==subject.version||!hex.test(r[content]??'')))fail('LEDGER_INTEGRITY');
  return verifyHistory(subject,rows.map(r=>({...r,assessment_sha256:r[content]})),key);
 }
 async function run(actor,scope,operation,input={}){
  if(!['assessment','correction'].includes(scope?.kind)||typeof scope.id!=='string'||id(scope.id)!==scope.id||!['history','decision','export'].includes(operation))fail('INVALID_REQUEST');
  const writing=operation==='decision',tag=`${scope.kind}:${scope.id}`;
  if(operation!=='history'&&(!Number.isInteger(input.expectedVersion)||input.expectedVersion<1||input.expectedVersion>2147483647))fail('INVALID_REQUEST');
  if(writing&&(!['approve','reject','revoke'].includes(input.decision)||typeof input.rationale!=='string'||!input.rationale.trim()||input.rationale.trim().length>2000||!(input.expectedHeadHash===null||hex.test(input.expectedHeadHash??''))))fail('INVALID_REQUEST');
  // Authorize subject before requesting its opaque numeric checkpoint identifier.
  const first=await repository.transaction(async s=>{const {subject,rows}=await repository.load(s,actor,scope,false);return head(checked(subject,rows,scope))});
  const anchor=await checkpoint.read(tag);if(!same(anchor,first))fail('LEDGER_CHECKPOINT_MISMATCH');
  const result=await repository.transaction(async s=>{
   const {subject,rows}=await repository.load(s,actor,scope,writing),events=checked(subject,rows,scope),previous=head(events);
   if(!same(previous,anchor))fail('LEDGER_CHECKPOINT_MISMATCH');
   if(operation!=='history'&&subject.version!==input.expectedVersion)fail('VERSION_CONFLICT');
   if(writing){
    if(subject.professional_role!=='doctor')fail('DOCTOR_REQUIRED');
    if(input.expectedHeadHash!==(previous?.hash??null))fail('HEAD_CONFLICT');
    if(events.length>=1000||!summarizeAuthorization(subject,events).allowedDecisions.includes(input.decision))fail('INVALID_TRANSITION');
    const e=appendEvent(subject,key,events.at(-1),subject.professional_id,input.decision,input.rationale.trim()),correction=scope.kind==='correction';
    const row={[correction?'correction_id':'assessment_id']:scope.id,event_sequence:e.sequence,assessment_version:e.version,decision:e.decision,actor_id:e.actorId,rationale:e.rationale,recorded_at_exact:e.recordedAt.slice(0,-1)+'000Z',[correction?'correction_sha256':'assessment_sha256']:e.assessmentHash,previous_sha256:e.previousHash,event_sha256:e.eventHash,key_fingerprint:e.keyFingerprint,signature:e.signature};
    await repository.insert(s,scope,row);events.push(e);
   }
   const latest=events.at(-1),current=head(events),authorization={...summarizeAuthorization(subject,events),headHash:current?.hash??null};
   let response={success:true,authorization,events};
   if(operation==='export'){
    if(authorization.status!=='approved'||!latest||latest.version!==subject.version)fail('CURRENT_APPROVAL_REQUIRED');
    const asOf=new Date().toISOString(),meta={version:subject.version,status:authorization.status,asOf,[scope.kind==='correction'?'correctionHash':'assessmentHash']:latest.assessmentHash,decisionEventHash:latest.eventHash,decisionRecordedAt:latest.recordedAt,ledgerHeadHash:latest.eventHash,authorizationKeyFingerprint:key.fingerprint,scope:'SIGNED_SNAPSHOT_AS_OF_CHECKPOINT',actionable:false};
    response=scope.kind==='correction'?signCorrectionSnapshot({...subject,exported_at:asOf},exportPem,meta):signAssessmentSnapshot(subject,exportPem,meta);
   }
   return {previous,current,response};
  });
  if(writing){try{if(!same(await checkpoint.advance(tag,result.previous,result.current),result.current))fail('CHECKPOINT_MISMATCH');}catch{fail('LEDGER_COMMITTED_CHECKPOINT_UNCONFIRMED');}}
  // Confirm the durable head again before disclosing any response. A later revocation
  // may still supersede this snapshot; consumers must check a fresh head before reuse.
  let final;try{final=await checkpoint.read(tag);}catch{fail(writing?'LEDGER_COMMITTED_CHECKPOINT_UNCONFIRMED':'LEDGER_CHECKPOINT_UNAVAILABLE');}
  if(!same(final,result.current))fail('LEDGER_CHECKPOINT_MISMATCH');
  // Revalidate owner/session and the current local head after external I/O.
  const local=await repository.transaction(async s=>{const {subject,rows}=await repository.load(s,actor,scope,false);return head(checked(subject,rows,scope))});
  if(!same(local,result.current))fail('LEDGER_CHECKPOINT_MISMATCH');return result.response;
 }
 return Object.freeze({run});
}
function createPinnedCoordinator(config){const {checkpointConfig,...rest}=config;const checkpoint=require('./permanent-checkpoint-client.cjs').createClient(checkpointConfig);return createCoordinator({...rest,checkpoint,checkpointClientPin:checkpointConfig.clientKeyPin,checkpointServicePin:checkpointConfig.serviceKeyPin});}
module.exports={createCoordinator,createPinnedCoordinator};
