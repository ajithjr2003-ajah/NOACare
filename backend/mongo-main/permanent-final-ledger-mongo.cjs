'use strict';
// Main Atlas ledger adapter; restricted to the separately admitted signed scope.
const {randomUUID}=require('node:crypto');
const {id,version}=require('../mongo-rehearsal/repository.cjs');
const {eligibleAccount,patientCode}=require('./main-candidate-scope.cjs');
const {checkAssessment,checkCorrection}=require('../mongo-rehearsal/exact-snapshot.cjs');
const {historicalIndiaApprovalAllowed}=require('../validation/indiaScope.cjs');
const fail=c=>{throw Error(c)};
function repository({ctx,scope}){
 const {db,client}=ctx??{};const assertScope=()=>require('./permanent-final-signed-scope.cjs').assertScope(scope,ctx);assertScope();
 if(db?.databaseName!=='NOACare')fail('SIGNED_PRODUCTION_SCOPE_NOT_INTEGRATED');
 if(typeof assertScope!=='function'||typeof client?.startSession!=='function'||typeof db?.collection!=='function')fail('LEDGER_SCOPE_REQUIRED');
 const accounts=db.collection('healthcare_professionals'),patients=db.collection('patients'),assessments=db.collection('assessments'),corrections=db.collection('assessment_amendments'),ledgers={assessment:db.collection('assessment_authorization_events'),correction:db.collection('correction_authorization_events')};
 async function transaction(fn){assertScope();const s=client.startSession();try{return await s.withTransaction(async()=>{assertScope();const r=await fn(s);assertScope();return r;},{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});}finally{await s.endSession();}}
 async function load(s,actor,scope,writing){assertScope();const own=id(actor?.id),q={id:own,account_status:'active',token_version:version(actor?.tokenVersion)},a=await accounts.findOne(q,{session:s});if(!a||!eligibleAccount(a)||!/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(a.password_hash??''))fail('ACCOUNT_DENIED');if(writing&&a.professional_role!=='doctor')fail('DOCTOR_REQUIRED');
  if(!['assessment','correction'].includes(scope.kind))fail('INVALID_REQUEST');const sid=id(scope.id),c=scope.kind==='correction'?await corrections.findOne({id:sid,professional_id:own,patient_id:id(scope.patientId)},{session:s}):null;if(scope.kind==='correction'&&!c)fail('NOT_FOUND');const assessment=await assessments.findOne({id:c?id(c.source_assessment_id):sid,professional_id:own,status:'completed'},{session:s});if(!assessment)fail('NOT_FOUND');const pq={id:id(assessment.patient_id),professional_id:own,archived_at:{$type:'null'}},p=await patients.findOne(pq,{session:s});if(!p)fail('NOT_FOUND');patientCode(p.patient_code);checkAssessment(assessment);if(c)checkCorrection(c,assessment);if(!Number.isInteger(assessment.version)||assessment.version<1||assessment.version>2147483647||assessment.patient_data?.regulatoryRegion!=='India'||!historicalIndiaApprovalAllowed(assessment.patient_data)||assessment.patient_data?.patientId!==p.patient_code)fail('INDIA_SCOPE_REQUIRED');
  if(writing){for(const [coll,query] of [[accounts,q],[patients,pq]])if((await coll.updateOne(query,{$set:{migration_write_nonce:randomUUID()}},{session:s})).matchedCount!==1)fail('OWNER_FENCE_FAILED');}
  const field=c?'correction_id':'assessment_id',rows=await ledgers[scope.kind].aggregate([{$match:{[field]:sid}},{$sort:{event_sequence:1}},{$limit:1001}],{session:s}).toArray();const subject={...assessment,professional_role:a.professional_role,...(c?{correction_id:c.id,correction_data_text:c.correction_data_text,correction_created_at_text:c.correction_created_at_text,correction_reason:c.reason}:{})};return {subject,rows};
 }
 async function insert(s,scope,row){assertScope();if(!['assessment','correction'].includes(scope.kind)||row[scope.kind==='assessment'?'assessment_id':'correction_id']!==scope.id)fail('LEDGER_SUBJECT_MISMATCH');if(!(await ledgers[scope.kind].insertOne(row,{session:s})).acknowledged)fail('LEDGER_WRITE_FAILED');}
 return Object.freeze({transaction,load,insert});
}
module.exports={repository};
