const test = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, verify } = require('node:crypto');
const { signAssessmentSnapshot } = require('../security/assessmentSnapshot');
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const pem = privateKey.export({type:'pkcs8',format:'pem'});
const row = {id:'1',patient_id:'2',version:1,completed_at_text:'2026-12-12T00:00:00.123456Z',patient_data_text:'{"number": 9007199254740993}',patient_data:{number:9007199254740992}};
for (const authorization of [null,{version:1,status:'unreviewed'}]) {
  test(`exact stored bytes with authorization ${Boolean(authorization)}`,()=>{
    const envelope=signAssessmentSnapshot(row,pem,authorization);
    const payload=Buffer.from(envelope.payload,'base64');
    assert.ok(payload.toString().includes('"content":'+row.patient_data_text));
    assert.equal(JSON.parse(payload).completedAt,row.completed_at_text);
    assert.ok(verify(null,payload,publicKey,Buffer.from(envelope.signature,'base64')));
  });
}
test('missing exact content or timestamp fails closed',()=>{
  for(const field of ['patient_data_text','completed_at_text']) assert.throws(()=>signAssessmentSnapshot({...row,[field]:undefined},pem),/Exact persisted/);
});
