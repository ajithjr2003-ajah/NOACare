'use strict';
// Offline, read-only verification of fictional historical authorization fixtures.
// Reuses the existing signature algorithm; never holds a private key or signs an event.
const {createPublicKey,createHash}=require('node:crypto');
const {verifyHistory}=require('../security/clinicalAuthorization');
const {id}=require('../mongo-rehearsal/repository.cjs');
const hash=s=>createHash('sha256').update(s).digest('hex');
const HEX=/^[a-f0-9]{64}$/;
const INT=x=>Number.isInteger(x)&&x>=1&&x<=2147483647;
const exact=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}000Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x.slice(0,-4)+'Z';
const fail=code=>{throw Error(code)};
const canonicalId=x=>{if(typeof x!=='string'||id(x)!==x)fail('INVALID_ID');return x;};
function trust(publicKeys,checkpoints){
 if(!Array.isArray(publicKeys)||publicKeys.length<1||publicKeys.length>33||!Array.isArray(checkpoints))fail('TRUST_REQUIRED');
 const verificationKeys=new Map(),anchors=new Map();
 for(const pem of publicKeys){if(typeof pem!=='string'||!pem.trim().startsWith('-----BEGIN PUBLIC KEY-----'))fail('PUBLIC_KEYS_ONLY');const k=createPublicKey(pem);if(k.asymmetricKeyType!=='ed25519')fail('ED25519_REQUIRED');const f=hash(k.export({type:'spki',format:'der'}));if(verificationKeys.has(f))fail('DUPLICATE_TRUST_KEY');verificationKeys.set(f,k);}
 for(const a of checkpoints){if(!a||!['assessment','correction'].includes(a.kind)||!INT(a.sequence)||!HEX.test(a.eventHash??''))fail('INVALID_CHECKPOINT');const k=`${a.kind}:${canonicalId(a.id)}`;if(anchors.has(k))fail('DUPLICATE_CHECKPOINT');anchors.set(k,a);}
 return {verificationKeys,anchors};
}
function verifyFixture({scope,subjects,events,publicKeys,checkpoints}={}){
 if(scope!=='OFFLINE_SYNTHETIC_LEDGER_FIXTURE'||!Array.isArray(subjects)||!Array.isArray(events))fail('SYNTHETIC_SCOPE_REQUIRED');
 const keys=trust(publicKeys,checkpoints),map=new Map(),rows=new Map(),eventHashes=new Set();
 for(const s of subjects){
  if(!s||!['assessment','correction'].includes(s.kind)||!/^SYNTH-[A-Z0-9-]+$/.test(s.patientCode??'')||s.status!=='completed'||!INT(s.version))fail('INVALID_SYNTHETIC_SUBJECT');
  canonicalId(s.id);canonicalId(s.patient_id);canonicalId(s.professional_id);
  if(typeof s.patient_data_text!=='string'||!exact(s.completed_at_text))fail('EXACT_SOURCE_BYTES_REQUIRED');
  const parsed=JSON.parse(s.patient_data_text);if(parsed.patientId!==s.patientCode||parsed.regulatoryRegion!=='India')fail('SYNTHETIC_SOURCE_BINDING');
  if(s.kind==='correction'){canonicalId(s.correction_id);if(s.source_assessment_version!==s.version||typeof s.correction_data_text!=='string'||!exact(s.correction_created_at_text)||typeof s.correction_reason!=='string'||!s.correction_reason.trim())fail('EXACT_CORRECTION_SOURCE_REQUIRED');const data=JSON.parse(s.correction_data_text);if(data.patientId!==s.patientCode||data.regulatoryRegion!=='India')fail('SYNTHETIC_SOURCE_BINDING');}
  else if(Object.hasOwn(s,'correction_id'))fail('SUBJECT_KIND_MISMATCH');
  const k=`${s.kind}:${s.kind==='assessment'?s.id:s.correction_id}`;if(map.has(k))fail('DUPLICATE_SUBJECT');map.set(k,s);rows.set(k,[]);
 }
 for(const r of events){
  if(!r||!['assessment','correction'].includes(r.kind)||!INT(r.event_sequence)||!INT(r.assessment_version)||!['approve','reject','revoke'].includes(r.decision)||!exact(r.recorded_at_exact)||typeof r.rationale!=='string'||!r.rationale.trim()||[...r.rationale].length>2000||!HEX.test(r.event_sha256??'')||!HEX.test(r.key_fingerprint??'')||!(/^[A-Za-z0-9+/]{86}==$/.test(r.signature??''))||!(r.previous_sha256===null||HEX.test(r.previous_sha256??'')))fail('INVALID_LEDGER_ROW');
  const field=r.kind==='assessment'?'assessment_id':'correction_id',content=r.kind==='assessment'?'assessment_sha256':'correction_sha256',k=`${r.kind}:${canonicalId(r[field])}`,s=map.get(k);
  if(!s||canonicalId(r.actor_id)!==s.professional_id||!HEX.test(r[content]??''))fail('LEDGER_OWNER_OR_SUBJECT_MISMATCH');
  if(eventHashes.has(r.event_sha256))fail('DUPLICATE_EVENT');eventHashes.add(r.event_sha256);
  // Existing verification utility takes assessment_sha256 for both kinds, exactly as SQL correction SELECT aliases it.
  rows.get(k).push({...r,assessment_sha256:r[content]});
 }
 for(const k of keys.anchors.keys())if(!map.has(k))fail('CHECKPOINT_SUBJECT_MISSING');
 let verifiedEvents=0;
 for(const [k,s] of map){const history=rows.get(k).sort((a,b)=>a.event_sequence-b.event_sequence),anchor=keys.anchors.get(k);if(history.length&&!anchor)fail('EXTERNAL_CHECKPOINT_REQUIRED');if(anchor&&anchor.sequence!==history.length)fail('EXACT_HEAD_CHECKPOINT_REQUIRED');try{verifiedEvents+=verifyHistory(s,history,keys).length;}catch{fail('LEDGER_INTEGRITY_FAILED');}}
 return {subjectCount:map.size,verifiedEvents,checkpointCount:keys.anchors.size,scope,fixtureIntegrity:'PASSED',databaseWrites:0,clinicalRelease:'NOT_AUTHORIZED',productionMigrationApproved:false};
}
module.exports={verifyFixture};
