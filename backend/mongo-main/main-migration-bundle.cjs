'use strict';
// Offline migration staging only. No database client, credentials, DDL or apply path.
const fs=require('node:fs'),crypto=require('node:crypto');
const {seal,unseal,DIGEST}=require('./main-source-preservation.cjs');
const {inspect,parseRow}=require('./main-legacy-mapping.cjs');
const {definitions}=require('./proposed-production-schema.cjs');
const SOURCE='f34d44c823d03123b9e20d998c7332c9d047a111a16e1b622c56233b0891067d';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const fmt='NOACARE_HELD_MIGRATION_BUNDLE_V1';
const normalize=x=>x.trim().toLowerCase();
const refuse=()=>{throw Error('MAPPING_NOT_ELIGIBLE')};
function compile(snapshot){
 const r=inspect(snapshot);
 if(r.accountDisposition.metadataReviewRequired||r.patientDisposition.metadataReviewRequired||r.assessmentDisposition.unknownStatus||r.assessmentDisposition.missingHistoricalVersion!==8||r.correctionDisposition.missingHistoricalSourceVersion!==2)refuse();
 const rows=n=>snapshot.tables.find(t=>t.name===n).rows.map(raw=>({raw,row:parseRow(raw)}));
 const a=rows('healthcare_professionals'),p=rows('patients'),s=rows('assessments'),c=rows('assessment_amendments');
 // Explicit projection, never copy legacy password hash or claim migrated consent/approval.
 const pick=(row,name,exclude)=>Object.fromEntries(definitions[name].validator.$jsonSchema.required.filter(k=>!exclude.includes(k)).map(k=>[k,row[k]]));
 const heldAccounts=a.map(({row})=>({disposition:'RESET_AND_REVERIFY_REQUIRED',sourceStatus:row.account_status,proposedStatus:row.account_status==='suspended'?'suspended':'pending',metadata:{...pick(row,'healthcare_professionals',['password_hash','token_version','account_status','email_normalized','username_normalized']),email_normalized:normalize(row.professional_email),username_normalized:normalize(row.username)},credentialImported:false,sessionImported:false}));
 const heldPatients=p.map(({row})=>({disposition:'HELD_FOR_VALIDATED_IMPORT',metadata:pick(row,'patients',[])}));
 const archive=(items,kind)=>items.map(({raw,row})=>({kind,id:row.id,ownerId:row.professional_id,patientId:row.patient_id,sourceAssessmentId:kind==='correction'?row.source_assessment_id:null,originalRowText:raw,originalRowSha256:hash(raw),verification:'HISTORICAL_UNVERIFIED_READ_ONLY'}));
 const legacy=[...archive(s,'assessment'),...archive(c,'correction')];
 return {format:fmt,schemaSha256:DIGEST,sourceEncryptedSha256:SOURCE,heldAccounts,heldPatients,legacy,counterMinimum:r.proposedCounterMinimum,clinicalRelease:'NOT_AUTHORIZED',databaseApply:'LOCKED',productionCutoverAllowed:false};
}
function summary(b){return {status:'HELD_MIGRATION_BUNDLE_VERIFIED',schemaSha256:b.schemaSha256,sourceEncryptedSha256:b.sourceEncryptedSha256,heldAccounts:b.heldAccounts.length,heldPatients:b.heldPatients.length,legacyAssessments:b.legacy.filter(x=>x.kind==='assessment').length,legacyCorrections:b.legacy.filter(x=>x.kind==='correction').length,counterMinimum:b.counterMinimum,credentialImports:0,clinicalAuthorizationImports:0,liveUi:'NOT_CONNECTED',databaseApply:'LOCKED',clinicalRelease:'NOT_AUTHORIZED',productionCutoverAllowed:false,databaseWrites:0};}
// Future server integration helper only. Caller must supply identity from a verified session,
// NOT client parameters. No network endpoint is created by this patch.
function selectLegacy(bundle,ownerId,patientId){if(typeof ownerId!=='string'||typeof patientId!=='string'||!/^\d+$/.test(ownerId)||!/^\d+$/.test(patientId))throw Error('INVALID_SCOPE');if(!bundle.heldPatients.some(x=>x.metadata.id===patientId&&x.metadata.professional_id===ownerId))return [];return bundle.legacy.filter(x=>x.ownerId===ownerId&&x.patientId===patientId).map(x=>{if(hash(x.originalRowText)!==x.originalRowSha256)throw Error('LEGACY_INTEGRITY_FAILURE');return structuredClone(x)});}
function run(sourceBytes,pass,file){if(hash(sourceBytes)!==SOURCE)throw Error('SOURCE_DIGEST_MISMATCH');const plain=unseal(sourceBytes,pass);let raw,check;try{const bundle=compile(JSON.parse(plain));raw=Buffer.from(JSON.stringify(bundle));const bytes=seal(raw,pass);fs.writeFileSync(file,bytes,{flag:'wx',mode:0o600});check=unseal(fs.readFileSync(file),pass);if(!raw.equals(check))throw Error('BUNDLE_REOPEN_FAILED');return {...summary(bundle),bundleEncryptedSha256:hash(bytes)};}finally{plain.fill(0);raw?.fill(0);check?.fill(0);}}
if(require.main===module){try{if(!/^v24\./.test(process.version))throw Error('NODE24_REQUIRED');const [source,out]=process.argv.slice(2);console.log(JSON.stringify(run(fs.readFileSync(source),process.env.NOACARE_BACKUP_PASSPHRASE,out),null,2));}catch(e){console.error('MIGRATION_BUNDLE_FAILED: '+(['SOURCE_DIGEST_MISMATCH','MAPPING_NOT_ELIGIBLE','BUNDLE_REOPEN_FAILED','NODE24_REQUIRED','EEXIST'].includes(e.message)?e.message:e.code==='EEXIST'?'OUTPUT_EXISTS':'PRIVATE_BACKUP_OR_MAPPING_FAILURE'));process.exitCode=1;}}
module.exports={compile,summary,selectLegacy,run};
