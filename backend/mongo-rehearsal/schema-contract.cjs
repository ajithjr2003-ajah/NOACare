'use strict';
// Draft MongoDB schema specifications only. This module never connects or applies DDL.
// IDs remain decimal strings to preserve PostgreSQL bigint/API identity without JS rounding.
const id={bsonType:'string',pattern:'^[1-9][0-9]{0,18}$'};
const bounded=(maxLength)=>({bsonType:'string',maxLength});
const integer=(minimum=0,maximum=2147483647)=>({bsonType:'int',minimum,maximum});
const oneOf=(...values)=>({enum:values}); const date={bsonType:'date'}, nullableDate={bsonType:['date','null']}, obj={bsonType:'object'}, bool={bsonType:'bool'}, hash={bsonType:'string',pattern:'^[a-f0-9]{64}$'};
const schema=(properties,required=Object.keys(properties))=>({$jsonSchema:{bsonType:'object',required,properties}});
const ix=(key,name,unique=false)=>({key,name,unique});
const definitions={
 healthcare_professionals:{validator:schema({id,full_name:bounded(150),professional_email:bounded(255),email_normalized:bounded(255),username:bounded(50),username_normalized:bounded(50),password_hash:{bsonType:'string'},professional_role:oneOf('doctor','pharmacist','independent_pharmacist','clinical_pharmacist','healthcare_trainee','other_healthcare_professional'),hospital_or_organization:bounded(200),registration_number:bounded(100),country:bounded(100),terms_accepted:bool,privacy_accepted:bool,professional_declaration:bool,account_status:oneOf('pending','active','suspended'),created_at:date,token_version:integer()}),indexes:[ix({id:1},'uq_id',true),ix({email_normalized:1},'uq_email_normalized',true),ix({username_normalized:1},'uq_username_normalized',true)]},
 patients:{validator:schema({id,professional_id:id,patient_code:bounded(30),created_at:date,updated_at:date,archived_at:nullableDate}),indexes:[ix({id:1},'uq_id',true),ix({professional_id:1,patient_code:1},'uq_owner_code',true),ix({professional_id:1,archived_at:1},'owner_archived')]},
 assessments:{validator:schema({id,patient_id:id,professional_id:id,status:oneOf('draft','completed','archived'),current_step:integer(1,5),patient_data:obj,clinical_info:obj,laboratory_vitals:obj,medication_details:obj,assessment_results:obj,created_at:date,updated_at:date,completed_at:nullableDate,version:integer(1)}),indexes:[ix({id:1},'uq_id',true),ix({professional_id:1,patient_id:1,created_at:-1},'owner_patient_history'),ix({professional_id:1,updated_at:-1},'owner_updated')]},
 assessment_amendments:{validator:schema({id,patient_id:id,source_assessment_id:id,professional_id:id,reason:bounded(500),correction_data:obj,created_at:date}),indexes:[ix({id:1},'uq_id',true),ix({professional_id:1,patient_id:1,created_at:-1},'owner_patient_history')]},
 account_verification_audit:{validator:schema({id,account_id:id,administrator_id:id,decision:oneOf('approve','reject'),reason:{bsonType:'string',minLength:10,maxLength:1000},previous_status:oneOf('pending'),new_status:oneOf('active','suspended'),created_at:date}),indexes:[ix({id:1},'uq_id',true),ix({account_id:1,created_at:-1},'account_history'),ix({administrator_id:1,created_at:-1},'administrator_history')]},
 users:{validator:schema({id,full_name:bounded(150),email:bounded(255),username:bounded(50),password_hash:{bsonType:'string'},profession:oneOf('Doctor','Pharmacist','Authorized Healthcare Trainee'),registration_number:{bsonType:['string','null'],maxLength:100},institution:{bsonType:['string','null'],maxLength:200},country:{bsonType:['string','null'],maxLength:100},verification_status:{enum:['pending','verified','rejected',null]},created_at:nullableDate},['id','full_name','email','username','password_hash','profession']),indexes:[ix({id:1},'uq_id',true),ix({email:1},'uq_email',true),ix({username:1},'uq_username',true)]},
 schema_migrations:{validator:schema({version:{bsonType:'string'},description:{bsonType:'string'},checksum:hash,applied_at:date}),indexes:[ix({version:1},'uq_version',true)]},
 noacare_workspace_audit:{validator:schema({event_id:{bsonType:'string',pattern:'^[a-f0-9-]{36}$'},phase:oneOf('intent','committed','issued'),event_data:obj,recorded_at:date}),indexes:[ix({event_id:1,phase:1},'uq_event_phase',true)]}
};
// Separate proposal ledgers are intentionally excluded from the synthetic release schema.
module.exports={definitions};
if(require.main===module) console.log(JSON.stringify({status:'DRAFT_NOT_APPROVED',target:'noacare_mongo_synthetic',definitions},null,2));
