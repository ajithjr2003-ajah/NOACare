'use strict';
// Local fictional rehearsal only. No archive files, real credentials or external clients are accepted.
const {fictional}=require('./rehearsal-scope.cjs');
const {assertCandidate,eligibleAccount,DISABLED}=require('./main-candidate-scope.cjs');
const {fixture}=require('./main-consolidated-release.cjs');
const {compile,selectLegacy}=require('./main-migration-bundle.cjs');
const {id,version}=require('../mongo-rehearsal/repository.cjs');
const fail=code=>{throw Error(code)};
function buildIntegratedLegacy({env,db,client}={}){
 assertCandidate(db,client,env);
 const bundle=compile(fixture());
 const accounts=db.collection('healthcare_professionals'),patients=db.collection('patients');
 async function read(actor,patientId){
  if(typeof actor?.id!=='string'||typeof patientId!=='string')fail('INVALID_ID');
  const owner=id(actor.id),pid=id(patientId),tokenVersion=version(actor.tokenVersion);
  const session=client.startSession();try{return await session.withTransaction(async()=>{
   const account=await accounts.findOne({id:owner,account_status:'active',token_version:tokenVersion,country:'India'},{session});
   if(!fictional(account)||!eligibleAccount(account)||account.password_hash===DISABLED)fail('ACCOUNT_DENIED');
   const source=bundle.heldAccounts.find(x=>x.metadata.id===owner);
   // Require identity binding in addition to the numeric ID. Suspended source is never exposed.
   if(!source||source.proposedStatus==='suspended'||source.metadata.username_normalized!==account.username_normalized||source.metadata.email_normalized!==account.email_normalized||source.metadata.registration_number!==account.registration_number)fail('NOT_FOUND');
   const patient=await patients.findOne({id:pid,professional_id:owner,archived_at:{$type:'null'}},{session});
   const held=bundle.heldPatients.find(x=>x.metadata.id===pid&&x.metadata.professional_id===owner);
   if(!patient||!held||patient.patient_code!==held.metadata.patient_code)fail('NOT_FOUND');
   const records=selectLegacy(bundle,owner,pid).map(x=>({kind:x.kind,id:x.id,sourceAssessmentId:x.sourceAssessmentId,originalRowText:x.originalRowText,originalRowSha256:x.originalRowSha256,verification:'HISTORICAL_UNVERIFIED_READ_ONLY'}));
   if(records.length>100||Buffer.byteLength(JSON.stringify(records))>1024*1024)fail('LEGACY_RESPONSE_LIMIT');
   return {success:true,scope:'FICTIONAL_LEGACY_HISTORY_REHEARSAL',patientId:pid,records,readOnly:true,clinicalAuthorization:'NOT_ESTABLISHED',actionable:false};
  },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});}finally{await session.endSession();}
 }
 return Object.freeze({read});
}
module.exports={buildIntegratedLegacy};
