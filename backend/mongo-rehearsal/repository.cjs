'use strict';
// Experimental READ-ONLY port, not wired to NOACare routes. No driver or SQL fallback.
// The db parameter must be supplied by a separately validated MongoClient and role.
const MAX_ID = '9223372036854775807';
const TARGET = 'noacare_mongo_synthetic';
const ID_RE = /^[1-9]\d{0,18}$/;
function id(v) {
  if (typeof v === 'number' && !Number.isSafeInteger(v)) throw new Error('INVALID_ID');
  if (typeof v !== 'string' && typeof v !== 'number') throw new Error('INVALID_ID');
  const s=String(v);
  if (!ID_RE.test(s) || (s.length===MAX_ID.length && s>MAX_ID)) throw new Error('INVALID_ID');
  return s;
}
function version(v) { if (!Number.isInteger(v)||v<0||v>2147483647) throw new Error('INVALID_VERSION'); return v; }
const accountProjection = {_id:0,id:1,username:1,registration_number:1,professional_role:1,account_status:1,token_version:1};
const profileProjection = {_id:0,id:1,full_name:1,professional_email:1,username:1,professional_role:1,country:1,account_status:1};
const assessmentProjection = {_id:0,id:1,patient_id:1,professional_id:1,status:1,current_step:1,version:1,patient_data:1,updated_at:1};
function buildReadRepository(db,{syntheticOnly=false}={}) {
  if (!syntheticOnly || db?.databaseName!==TARGET || typeof db.collection!=='function') throw new Error('SYNTHETIC_TARGET_REQUIRED');
  const accounts=db.collection('healthcare_professionals'); const patients=db.collection('patients'); const assessments=db.collection('assessments');
  function sessionOptions(session,projection){if (!session||!session.inTransaction?.()) throw new Error('SNAPSHOT_SESSION_REQUIRED');return {session,projection};}
  async function activeAccount(ownerId,tokenVersion,session) {
    const owner=id(ownerId), token=version(tokenVersion);
    const row=await accounts.findOne({id:owner,account_status:'active',token_version:token},sessionOptions(session,accountProjection));
    // A pilot participant/owner must still pass the original policy in the caller.
    return row??null;
  }
  async function sessionProfile(ownerId,tokenVersion,session) {
    const owner=id(ownerId), token=version(tokenVersion);
    return (await accounts.findOne({id:owner,account_status:'active',token_version:token},sessionOptions(session,profileProjection)))??null;
  }
  async function ownedAssessment(ownerId,tokenVersion,assessmentId,session) {
    const owner=id(ownerId), subject=id(assessmentId);
    if (!await activeAccount(owner,tokenVersion,session)) return null;
    const row=await assessments.findOne({id:subject,professional_id:owner},sessionOptions(session,assessmentProjection));
    if (!row) return null;
    const parent=await patients.findOne({id:id(row.patient_id),professional_id:owner,archived_at:{$type:'null'}},sessionOptions(session,{_id:0,id:1}));
    return parent?row:null;
  }
  return Object.freeze({activeAccount,sessionProfile,ownedAssessment});
}
module.exports={buildReadRepository,id,version,TARGET};
