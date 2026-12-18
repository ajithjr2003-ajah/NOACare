// Deliberately limited to the already-validated fictional localhost API.
export function migrationRehearsalEnabled(flag,hostname,apiBase){return flag==='true'&&['localhost','127.0.0.1','[::1]'].includes(hostname)&&apiBase==='/api';}
export const validId=x=>typeof x==='string'&&/^[1-9]\d{0,18}$/.test(x)&&BigInt(x)<=9223372036854775807n;
export function legacyPath(id){if(!validId(id))throw Error('Invalid patient identifier.');return `/api/patients/${id}/legacy-history`;}
export function issuePath(id){if(!validId(id))throw Error('Invalid account identifier.');return `/api/admin/accounts/${id}/held-recovery-code`;}
const asId=v=>typeof v==='string'?v:Number.isSafeInteger(v)?String(v):null;
const hex=/^[a-f0-9]{64}$/;
const safeRow=(v)=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export async function verifyLegacy(data,patientId,ownerId,subtle=globalThis.crypto?.subtle){
 if(!validId(patientId)||!validId(ownerId)||!subtle||data?.success!==true||data.scope!=='FICTIONAL_LEGACY_HISTORY_REHEARSAL'||data.patientId!==patientId||data.readOnly!==true||data.actionable!==false||data.clinicalAuthorization!=='NOT_ESTABLISHED'||!Array.isArray(data.records)||data.records.length>100)throw Error('Historical record verification failed.');
 const seen=new Set(),out=[];let bytes=0;for(const record of data.records){
  if(!safeRow(record)||!['assessment','correction'].includes(record.kind)||!validId(record.id)||record.verification!=='HISTORICAL_UNVERIFIED_READ_ONLY'||typeof record.originalRowText!=='string'||!hex.test(record.originalRowSha256)||seen.has(record.kind+':'+record.id)||Object.hasOwn(record,'version'))throw Error('Historical record verification failed.');
  const raw=new TextEncoder().encode(record.originalRowText);bytes+=raw.byteLength;if(bytes>1048576)throw Error('Historical record verification failed.');
  const digest=Array.from(new Uint8Array(await subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');
  if(digest!==record.originalRowSha256)throw Error('Historical record verification failed.');
  let row;try{row=JSON.parse(record.originalRowText);}catch{throw Error('Historical record verification failed.');}
  if(!safeRow(row)||asId(row.id)!==record.id||asId(row.patient_id)!==patientId||asId(row.professional_id)!==ownerId||Object.hasOwn(row,'password_hash')||Object.hasOwn(row,'token_version'))throw Error('Historical record verification failed.');
  if(record.kind==='correction'&&(!validId(record.sourceAssessmentId)||asId(row.source_assessment_id)!==record.sourceAssessmentId))throw Error('Historical correction verification failed.');
  if(record.kind==='assessment'&&record.sourceAssessmentId!==null)throw Error('Historical record verification failed.');
  seen.add(record.kind+':'+record.id);out.push({kind:record.kind,id:record.id,sourceAssessmentId:record.sourceAssessmentId,originalRowText:record.originalRowText,originalRowSha256:record.originalRowSha256});
 }
 const assessments=new Set(out.filter(r=>r.kind==='assessment').map(r=>r.id));if(out.some(r=>r.kind==='correction'&&!assessments.has(r.sourceAssessmentId)))throw Error('Historical correction source unavailable.');return out;
}
export function heldIssueBody(currentPassword,reason,identityVerified){if(typeof currentPassword!=='string'||!currentPassword||new TextEncoder().encode(currentPassword).length>72||typeof reason!=='string'||reason.trim().length<10||reason.trim().length>500||identityVerified!==true)throw Error('Administrator reauthentication and identity verification are required.');return {currentPassword,reason:reason.trim(),identityVerified:true};}
export function heldResetBody(username,code,newPassword,confirm){if(typeof username!=='string'||!/^synthetic-[a-z0-9._-]+$/.test(username.trim().toLowerCase())||username.trim().length>30||typeof code!=='string'||code.trim().length!==111||typeof newPassword!=='string'||newPassword.length<10||new TextEncoder().encode(newPassword).length>72||newPassword!==confirm)throw Error('Check the fictional username, recovery code and password confirmation.');return {username:username.trim(),code:code.trim(),newPassword};}
export function verifiedRecoveryCode(data){if(data?.success!==true||typeof data.code!=='string'||data.code.length!==111||data.expiresInMinutes!==15)throw Error('Recovery code unavailable.');return data.code;}
