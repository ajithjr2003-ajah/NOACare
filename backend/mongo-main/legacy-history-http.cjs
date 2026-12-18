'use strict';
// Local fictional rehearsal only. No archive files, real credentials or external clients are accepted.
const {requireScope,TARGET,fictional}=require('./rehearsal-scope.cjs');
const {fixture}=require('./main-consolidated-release.cjs');
const {compile,selectLegacy}=require('./main-migration-bundle.cjs');
const {id,version}=require('../mongo-rehearsal/repository.cjs');
const fail=code=>{throw Error(code)};
function buildLegacyHistoryRehearsal({env,db,client}={}){
 requireScope(env);if(db?.databaseName!==TARGET||typeof client?.startSession!=='function')fail('ISOLATED_LEGACY_REHEARSAL_REQUIRED');
 const bundle=compile(fixture());
 const accounts=db.collection('healthcare_professionals'),patients=db.collection('patients');
 async function read(actor,patientId){
  if(typeof actor?.id!=='string'||typeof patientId!=='string')fail('INVALID_ID');
  const owner=id(actor.id),pid=id(patientId),tokenVersion=version(actor.tokenVersion);
  const session=client.startSession();try{return await session.withTransaction(async()=>{
   const account=await accounts.findOne({id:owner,account_status:'active',token_version:tokenVersion,country:'India'},{session});
   if(!fictional(account))fail('ACCOUNT_DENIED');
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
function mountLegacyHistoryRehearsal(app,{env,db,client,authenticate,readLimit}){
 const service=buildLegacyHistoryRehearsal({env,db,client});
 app.get('/api/patients/:patientId/legacy-history',authenticate,readLimit,async(req,res)=>{
  res.set('Cache-Control','no-store');try{return res.json(await service.read(req.user,req.params.patientId));}catch(e){const code=e?.message;const status=code==='INVALID_ID'||code==='INVALID_VERSION'?400:code==='ACCOUNT_DENIED'?401:code==='NOT_FOUND'?404:503;return res.status(status).json({success:false,code:status===503?'LEGACY_HISTORY_UNAVAILABLE':code,message:'Legacy history could not be retrieved.'});}
 });
}
module.exports={buildLegacyHistoryRehearsal,mountLegacyHistoryRehearsal};
