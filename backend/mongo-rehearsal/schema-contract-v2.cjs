'use strict';
// Review-only declarative candidate. No DDL or seed execution is exported.
const {definitions:baseline}=require('./schema-contract.cjs');
const definitions=structuredClone(baseline);
const nonce={bsonType:'string',pattern:'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'};
for(const name of ['healthcare_professionals','patients'])definitions[name].validator.$jsonSchema.properties.migration_write_nonce=nonce;
definitions.assessments.indexes.push({key:{professional_id:1,patient_id:1},name:'uq_one_draft_per_patient',unique:true,partialFilterExpression:{status:'draft'}});
definitions.migration_counters={validator:{$jsonSchema:{bsonType:'object',required:['_id','last_id'],properties:{_id:{enum:['patients','assessments']},last_id:{bsonType:'string',pattern:'^(0|[1-9][0-9]{0,18})$'}}}},indexes:[]};
const contract={status:'DRAFT_NOT_APPROVED',target:'noacare_mongo_synthetic',databaseApply:'LOCKED',clinicalRelease:'NOT_AUTHORIZED',definitions,counterSeedForEmptySyntheticDb:[{_id:'patients',last_id:'0'},{_id:'assessments',last_id:'0'}]};
module.exports=contract;
if(require.main===module)console.log(JSON.stringify(contract,null,2));
