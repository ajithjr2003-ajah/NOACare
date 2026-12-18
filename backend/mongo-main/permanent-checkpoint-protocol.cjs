'use strict';
// Transport-independent verification for an independently stored, signed checkpoint response.
// Does not itself provide durable storage or authorize clinical exports.
const crypto=require('node:crypto');const hex=/^[a-f0-9]{64}$/;
const fail=c=>{throw Error(c)},sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function head(h){return h===null||h&&Object.keys(h).sort().join(',')==='count,hash'&&Number.isSafeInteger(h.count)&&h.count>0&&h.count<=2147483647&&hex.test(h.hash);}
function same(a,b){return a===null&&b===null||a!==null&&b!==null&&a?.count===b?.count&&a?.hash===b?.hash;}
function request({operation,subject,previous=null,next=null,deploymentSha256}){
 if(!['read','advance'].includes(operation)||! /^(assessment|correction):[1-9]\d{0,18}$/.test(subject??'')||!hex.test(deploymentSha256??'')||!head(previous)||!head(next))fail('CHECKPOINT_REQUEST');
 if(operation==='read'&&(previous!==null||next!==null)||operation==='advance'&&(next===null||next.count!==(previous?.count??0)+1))fail('CHECKPOINT_REQUEST');
 return Object.freeze({format:'NOACARE_CHECKPOINT_REQUEST_V1',operation,subject,previous:previous&&Object.freeze({...previous}),next:next&&Object.freeze({...next}),deploymentSha256,nonce:crypto.randomBytes(32).toString('hex')});
}
function verifyResponse({request:r,response,publicKeyPem,keyPin,now=Date.now()}){
 if(!r||!hex.test(r.nonce??'')||!hex.test(keyPin??''))fail('CHECKPOINT_TRUST');const k=crypto.createPublicKey(publicKeyPem);
 if(k.asymmetricKeyType!=='ed25519'||sha(k.export({type:'spki',format:'der'}))!==keyPin)fail('CHECKPOINT_TRUST');
 const p=response?.payload;if(!p||p.format!=='NOACARE_CHECKPOINT_RESPONSE_V1'||p.requestSha256!==sha(JSON.stringify(r))||!Number.isSafeInteger(p.issuedAt)||Math.abs(now-p.issuedAt)>30000||!head(p.head)||!['OK','CONFLICT'].includes(p.status)||typeof response.signature!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(response.signature)||!crypto.verify(null,Buffer.from(JSON.stringify(p)),k,Buffer.from(response.signature,'base64')))fail('CHECKPOINT_RESPONSE');
 if(p.status!=='OK')fail('CHECKPOINT_CONFLICT');if(r.operation==='advance'&&!same(p.head,r.next))fail('CHECKPOINT_ADVANCE_MISMATCH');return p.head===null?null:Object.freeze({...p.head});
}
module.exports={request,verifyResponse};
