'use strict';
// Pure offline engineering fixture reconciliation; no driver, files, database, or production import.
const {id}=require('../mongo-rehearsal/repository.cjs');
const {definitions}=require('../mongo-rehearsal/schema-contract-v4.cjs');
const {createHash}=require('node:crypto');
const tables=['healthcare_professionals','patients','assessments','assessment_amendments','account_verification_audit','users','schema_migrations'];
const counterTables=['healthcare_professionals','patients','assessments','assessment_amendments'];
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
function reconcile(input){
 if(!isObj(input)||input.scope!=='OFFLINE_SYNTHETIC_FIXTURE'||!isObj(input.tables))throw Error('SYNTHETIC_FIXTURE_REQUIRED');
 const rows=input.tables,errors=new Set(),maps={};const mark=(t,e)=>errors.add(`${t}:${e}`);
 if(Object.keys(rows).some(k=>!tables.includes(k)))mark('source','UNMAPPED_TABLE');
 for(const t of tables){if(!Array.isArray(rows[t]))throw Error('EXPLICIT_TABLE_INVENTORY_REQUIRED');maps[t]=new Map();const key=t==='schema_migrations'?'version':'id';for(const r of rows[t]){if(!isObj(r)){mark(t,'MALFORMED_ROW');continue}let k;try{k=key==='id'?id(r.id):r.version;if(typeof k!=='string'||!k)throw Error();}catch{mark(t,'INVALID_KEY');continue}if(maps[t].has(k))mark(t,'DUPLICATE_KEY');else maps[t].set(k,r);
 const props=definitions[t].validator.$jsonSchema.properties;const required=definitions[t].validator.$jsonSchema.required.filter(x=>!['email_normalized','username_normalized'].includes(x));for(const f of required)if(!Object.hasOwn(r,f))mark(t,'MISSING_REQUIRED_FIELD');
 for(const [f,v] of Object.entries(r)){const spec=props[f];if(!spec){mark(t,'UNMAPPED_FIELD');continue;}if(spec.enum&&!spec.enum.includes(v))mark(t,'INVALID_ENUM');if(spec.bsonType==='int'&&(!Number.isInteger(v)||v<(spec.minimum??-2147483648)||v>(spec.maximum??2147483647)))mark(t,'INVALID_INTEGER');if(spec.bsonType==='bool'&&typeof v!=='boolean')mark(t,'INVALID_BOOLEAN');if(spec.bsonType==='object'&&!isObj(v))mark(t,'INVALID_OBJECT');if(spec.bsonType==='string'&&(typeof v!=='string'||(spec.maxLength!==undefined&&[...v].length>spec.maxLength)||(spec.minLength!==undefined&&[...v].length<spec.minLength)||(spec.pattern&&!new RegExp(spec.pattern).test(v))))mark(t,'INVALID_STRING');if(spec.bsonType==='date'||Array.isArray(spec.bsonType)&&spec.bsonType.includes('date')){if(v!==null||spec.bsonType==='date'){if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)mark(t,'TIMESTAMP_PRECISION_REVIEW');}}}
 }}
 const uniq=(t,fn,err)=>{const seen=new Set();for(const r of maps[t].values()){const k=fn(r);if(k===null){mark(t,'INVALID_UNIQUE_FIELD');continue}if(seen.has(k))mark(t,err);seen.add(k);}};
 const norm=v=>typeof v==='string'&&v.trim()?v.trim().toLowerCase():null;
 for(const f of ['professional_email','username'])uniq('healthcare_professionals',r=>norm(r[f]),'NORMALIZED_DUPLICATE');
 for(const f of ['email','username'])uniq('users',r=>typeof r[f]==='string'?r[f]:null,'DUPLICATE_LEGACY_IDENTITY');
 uniq('patients',r=>typeof r.patient_code==='string'?JSON.stringify([r.professional_id,r.patient_code]):null,'DUPLICATE_OWNER_CODE');
 const drafts=new Set();for(const r of maps.assessments.values()){const p=maps.patients.get(r.patient_id);if(!p||p.professional_id!==r.professional_id||!maps.healthcare_professionals.has(r.professional_id))mark('assessments','OWNER_OR_PARENT_MISMATCH');if(r.status==='draft'){const k=JSON.stringify([r.professional_id,r.patient_id]);if(drafts.has(k))mark('assessments','MULTIPLE_OPEN_DRAFTS');drafts.add(k);}}
 for(const r of maps.patients.values())if(!maps.healthcare_professionals.has(r.professional_id))mark('patients','MISSING_OWNER');
 for(const r of maps.assessment_amendments.values()){const p=maps.patients.get(r.patient_id),a=maps.assessments.get(r.source_assessment_id);if(!p||!a||p.professional_id!==r.professional_id||a.professional_id!==r.professional_id||a.patient_id!==r.patient_id)mark('assessment_amendments','SOURCE_OWNERSHIP_MISMATCH');if(!Number.isInteger(r.source_assessment_version)||!a||r.source_assessment_version!==a.version||a.status!=='completed')mark('assessment_amendments','EXACT_SOURCE_VERSION_UNVERIFIED');}
 for(const r of maps.account_verification_audit.values())if(!maps.healthcare_professionals.has(r.account_id)||!maps.healthcare_professionals.has(r.administrator_id))mark('account_verification_audit','AUDIT_ACTOR_UNRESOLVED');
 for(const t of ['healthcare_professionals','users'])for(const r of maps[t].values()){const email=r[t==='users'?'email':'professional_email'];if(typeof email!=='string'||!email.endsWith('@example.invalid')||typeof r.username!=='string'||!r.username.startsWith('synthetic-'))throw Error('FICTIONAL_IDENTITY_REQUIRED');}
 for(const r of maps.patients.values())if(typeof r.patient_code!=='string'||!/^SYNTH-[A-Z0-9-]+$/.test(r.patient_code))throw Error('FICTIONAL_PATIENT_REQUIRED');
 const counters={};for(const t of counterTables){let max=0n;for(const k of maps[t].keys())if(BigInt(k)>max)max=BigInt(k);counters[t]=max.toString();}
 const counts=Object.fromEntries(tables.map(t=>[t,{source:rows[t].length,distinctKeys:maps[t].size}]));
 return {scope:input.scope,counts,proposedCounterMinimums:counters,issues:[...errors].sort(),fixtureConsistent:errors.size===0,reportFingerprint:createHash('sha256').update(JSON.stringify(canonical({counts,counters,issues:[...errors].sort()}))).digest('hex'),sourceDataExported:false,productionMigrationApproved:false,databaseApply:'LOCKED',clinicalRelease:'NOT_AUTHORIZED',deployment:'NOT_AUTHORIZED'};
}
module.exports={reconcile,tables};
