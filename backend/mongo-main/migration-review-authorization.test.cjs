'use strict';
const t=require('node:test'),a=require('node:assert/strict'),{generateKeyPairSync,createHash,sign}=require('node:crypto');
const {buildRequests,verifyReviewPackage,bytes}=require('./migration-review-authorization.cjs');
function fixture(){
 const k=generateKeyPairSync('ed25519'),other=generateKeyPairSync('ed25519');
 const releaseCommit='a'.repeat(40),issuedAt='2026-12-17T00:00:00.000Z',expiresAt='2026-12-18T00:00:00.000Z';
 const requests=buildRequests({releaseCommit,reviewerId:'reviewer-1',operatorId:'operator-1',issuedAt,expiresAt});
 const seal=(p,key=k.privateKey)=>({payload:structuredClone(p),signature:sign(null,bytes(p),key).toString('base64')});
 const input={requests,signedSchema:seal(requests.schema),signedOperator:seal(requests.operator),reviewerPublicPem:k.publicKey.export({format:'pem',type:'spki'}).toString(),expectedFingerprint:createHash('sha256').update(k.publicKey.export({format:'der',type:'spki'})).digest('hex'),expectedReleaseCommit:releaseCommit,now:Date.parse(issuedAt)+1};
 return {input,seal,other};
}
t('valid separately signed requests remain offline only',()=>{const r=verifyReviewPackage(fixture().input);a.equal(r.signatureVerification,'PASSED');a.equal(r.liveApplyAllowed,false);a.equal(r.startupAllowed,false);a.equal(r.databaseWrites,0)});
t('wrong independently supplied fingerprint fails',()=>{const {input}=fixture();input.expectedFingerprint='b'.repeat(64);a.throws(()=>verifyReviewPackage(input),/FINGERPRINT/)});
t('wrong release fails even with genuine signatures',()=>{const {input}=fixture();input.expectedReleaseCommit='b'.repeat(40);a.throws(()=>verifyReviewPackage(input),/REQUEST_MISMATCH/)});
t('scope escalation and target tampering fail',()=>{for(const edit of [p=>p.scope='ALL_DATA',p=>p.target.database='other',p=>p.planSha256='0'.repeat(64)]){const {input}=fixture();edit(input.signedOperator.payload);a.throws(()=>verifyReviewPackage(input),/PAYLOAD_MISMATCH/)}});
t('operator request must bind schema request',()=>{const {input,seal}=fixture();input.requests.operator.schemaRequestSha256='0'.repeat(64);input.signedOperator=seal(input.requests.operator);a.throws(()=>verifyReviewPackage(input),/REQUEST_MISMATCH/)});
t('reject signature from another key',()=>{const {input,seal,other}=fixture();input.signedSchema=seal(input.requests.schema,other.privateKey);a.throws(()=>verifyReviewPackage(input),/INVALID_REVIEW_SIGNATURE/)});
t('both approvals required',()=>{const {input}=fixture();delete input.signedOperator;a.throws(()=>verifyReviewPackage(input),/PAYLOAD_MISMATCH/)});
t('reject expired or future review window',()=>{for(const offset of [-2,86400000]){const {input}=fixture();input.now+=offset;a.throws(()=>verifyReviewPackage(input),/EXPIRED_OR_NOT_YET_VALID/)}});
t('no self approval or excessive validity window',()=>{const {input}=fixture(),s=input.requests.schema;a.throws(()=>buildRequests({...s,operatorId:'REVIEWER-1'}),/INDEPENDENT/);a.throws(()=>buildRequests({...s,expiresAt:'2027-01-01T00:00:00.000Z'}),/WINDOW/)});
t('reject malformed or extra signature envelope fields',()=>{const {input}=fixture();input.signedSchema.extra=true;a.throws(()=>verifyReviewPackage(input),/PAYLOAD_MISMATCH/)});
