'use strict';
// Declarative production design, NOT an adopted schema or an initializer.
// Preserve the synthetic contract, add separately reviewed immutable-ledger collections.
const {definitions:base}=require('../mongo-rehearsal/schema-contract-v4.cjs');
const definitions=structuredClone(base);
const id={bsonType:'string',pattern:'^[1-9][0-9]{0,18}$'};
const hash={bsonType:'string',pattern:'^[0-9a-f]{64}$'};
const ver={bsonType:'int',minimum:1,maximum:2147483647};
const exact={bsonType:'string',pattern:'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}000Z$'};
const index=(key,name)=>({key,name,unique:true});
for(const [name,subject] of [['assessment_authorization_events','assessment_id'],['correction_authorization_events','correction_id']]){
 const contentHash=subject==='assessment_id'?'assessment_sha256':'correction_sha256';
 const props={[subject]:id,event_sequence:ver,assessment_version:ver,decision:{enum:['approve','reject','revoke']},actor_id:id,rationale:{bsonType:'string',minLength:1,maxLength:2000},recorded_at_exact:exact,[contentHash]:hash,previous_sha256:{anyOf:[hash,{bsonType:'null'}]},event_sha256:hash,key_fingerprint:hash,signature:{bsonType:'string',pattern:'^[A-Za-z0-9+/]{86}==$'},_id:{bsonType:'objectId'}};
 definitions[name]={validator:{$jsonSchema:{bsonType:'object',required:Object.keys(props).filter(k=>k!=='_id'),properties:props,additionalProperties:false}},indexes:[index({[subject]:1,event_sequence:1},'uq_subject_sequence'),index({event_sha256:1},'uq_event_hash')]};
}
// Exact snapshots retain PostgreSQL bytes used by historical signatures, rather than reserializing JSONB.
for(const [name,fields] of [['assessments',['patient_data_text','completed_at_text']],['assessment_amendments',['correction_data_text','correction_created_at_text']]]){
 const properties=definitions[name].validator.$jsonSchema.properties;
 for(const field of fields)properties[field]={bsonType:'string'};
}
definitions.migration_counters.validator.$jsonSchema.properties._id.enum.push('account_verification_audit');
const proposal={version:'PRODUCTION_DRAFT_1',target:'NOACare',status:'UNAPPROVED',databaseApply:'LOCKED',clinicalRelease:'NOT_AUTHORIZED',deployment:'NOT_AUTHORIZED',definitions,requiredReview:['Do not copy pilot-only account enrollment to production','Validate BSON field types and lengths against approved production source','Validate exact decimal IDs, reference ownership and historical PostgreSQL signed bytes','Require immutable ledger insert/read privileges only; no update/remove/DDL for runtime','Require independently maintained external checkpoints and key trust','Validate schema capability on intended Atlas tier and separate credentials','Prove migration and rollback before cutover'],permissionsProposal:{ledgerActions:['find','insert'],ledgerUpdateDeleteAllowed:false,applicationReadWriteRoleIsSufficient:false,reviewedCustomRoleRequired:true},note:'No apply path, automatic seeding, or clinical authorization is provided. Validators cannot enforce cross-document ownership or ledger chaining alone.'};
module.exports=proposal;
if(require.main===module)console.log(JSON.stringify(proposal,null,2));
