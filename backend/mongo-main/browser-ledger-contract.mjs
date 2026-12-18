const hash = /^[a-f0-9]{64}$/;
const maxVersion = 2147483647;
const decisions = ['approve', 'reject', 'revoke'];
const statuses = ['unreviewed', 'approved', 'rejected', 'revoked'];
const validVersion = v => Number.isSafeInteger(v) && v > 0 && v <= maxVersion;
const fail = code => { throw new Error(code); };
export function checkedHistory(payload, displayedVersion) {
  const a = payload?.authorization, events = payload?.events;
  if (payload?.success !== true || !a || !validVersion(a.version) || !validVersion(Number(displayedVersion)) || !Array.isArray(events) || events.length > 1000 || !Object.hasOwn(a, 'headHash') || !statuses.includes(a.status) || typeof a.canDecide !== 'boolean' || !Array.isArray(a.allowedDecisions) || a.allowedDecisions.some(d => !decisions.includes(d)) || new Set(a.allowedDecisions).size !== a.allowedDecisions.length || (!a.canDecide && a.allowedDecisions.length)) fail('LEDGER_HISTORY_INVALID');
  if (a.version !== Number(displayedVersion)) fail('ASSESSMENT_VERSION_CHANGED');
  if (events.some((e,i) => !e || e.sequence !== i+1 || !validVersion(e.version) || e.version > a.version || e.version < (events[i-1]?.version ?? 1) || e.previousHash !== (events[i-1]?.eventHash ?? null) || !hash.test(e.eventHash ?? '') || !decisions.includes(e.decision))) fail('LEDGER_HISTORY_INVALID');
  if (a.headHash !== (events.at(-1)?.eventHash ?? null)) fail('LEDGER_HEAD_INVALID');
  const last=events.at(-1), status=last?.version===a.version?({approve:'approved',reject:'rejected',revoke:'revoked'})[last.decision]:'unreviewed';
  if(a.status!==status) fail('LEDGER_HISTORY_INVALID');
  return { authorization:a, events };
}
export function decisionBody(record, displayedVersion, decision, rationale) {
  const {authorization:a}=checkedHistory(record,displayedVersion);
  const reason=typeof rationale==='string'?rationale.trim():'';
  if(!a.canDecide || !a.allowedDecisions.includes(decision) || reason.length<10 || reason.length>1000) fail('DECISION_NOT_AVAILABLE');
  return {expectedVersion:a.version,expectedHeadHash:a.headHash,decision,rationale:reason};
}
export function checkDecisionResponse(payload, previous, body) {
  const {authorization:a,events}=checkedHistory(payload,body.expectedVersion);
  const last=events.at(-1);
  if(a.headHash===body.expectedHeadHash || events.length!==previous.events.length+1 || last?.decision!==body.decision || last?.version!==body.expectedVersion || last?.rationale!==body.rationale || events.slice(0,-1).some((e,i)=>e.eventHash!==previous.events[i].eventHash)) fail('LEDGER_DECISION_UNCONFIRMED');
  return payload;
}
// This checks the server response contract and record binding, not independent key trust.
export function checkExportEnvelope(raw, expected) {
  if(typeof raw!=='string'||raw.length>16*1024*1024)fail('SNAPSHOT_INVALID');
  let envelope,meta;
  const decode=s=>{if(typeof s!=='string'||!s.length||s.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))fail('SNAPSHOT_INVALID');return Uint8Array.from(atob(s),c=>c.charCodeAt(0));};
  try {envelope=JSON.parse(raw);if(envelope.format!=='noacare-signed-snapshot.v1'||envelope.algorithm!=='Ed25519'||!hash.test(envelope.keyFingerprintSha256??'')||decode(envelope.signature).length!==64||decode(envelope.publicKeySpki).length!==44)fail('SNAPSHOT_INVALID');meta=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decode(envelope.payload)));}catch{fail('SNAPSHOT_INVALID');}
  const correction=expected.kind==='correction';const a=correction?meta.correctionAuthorization:meta.clinicalAuthorization;
  if(meta.schema!==(correction?'noacare.correction-snapshot.v1':'noacare.completed-assessment-snapshot.v2')||meta[correction?'correctionId':'assessmentId']!==String(expected.id)||meta.version!==Number(expected.version)||!validVersion(meta.version)||!a||a.version!==meta.version||a.status!=='approved'||a.scope!=='SIGNED_SNAPSHOT_AS_OF_CHECKPOINT'||a.actionable!==false||!hash.test(a.ledgerHeadHash??'')||a.decisionEventHash!==a.ledgerHeadHash||!Object.hasOwn(meta,'content')||meta.patientId!==String(expected.patientId))fail('SNAPSHOT_BINDING_INVALID');
  return raw;
}
