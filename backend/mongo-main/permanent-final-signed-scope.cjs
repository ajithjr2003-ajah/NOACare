'use strict';
// Supplementary signed-export scope. Existing unsigned scope is not sufficient.
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const {assertClinicalContext}=require('./permanent-clinical-admission.cjs');
const {assertService}=require('./permanent-services.cjs');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),hex=/^[a-f0-9]{64}$/;
const fail=c=>{throw Error(c)};
const attestationNames=['signedLedgerRoutesValidated','independentCheckpointCustodyVerified','keyCustodyVerified','checkpointRecoveryValidated','clinicalExportAcceptance','browserHeadHashValidated'];
const bindingNames=['runtimeSha256','requestSha256','clinicalScopeSha256','servicesScopeSha256','deploymentScopeSha256','authorizationPin','exportPin','checkpointClientPin','checkpointServicePin'];
function verifySignature(payload,sig,trust){const k=crypto.createPublicKey(trust.publicKeyPem);if(k.asymmetricKeyType!=='ed25519'||sha(k.export({type:'spki',format:'der'}))!==trust.expectedPublicKeySha256||typeof sig!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(sig)||!crypto.verify(null,Buffer.from(JSON.stringify(payload)),k,Buffer.from(sig,'base64')))fail('SIGNED_SCOPE_SIGNATURE');}
function verifyScope(grant,{bindings,clinicalTrust,deploymentTrust,accountTrustPin,now=Date.now()}){
 const p=grant?.payload; if(!p||p.format!=='NOACARE_SIGNED_LEDGER_SCOPE_V1'||p.scope!=='INDIA_SIGNED_NONACTIONABLE_SNAPSHOT_ONLY'||p.target!=='NOACare'||p.signedExportsEnabled!==true||p.actionable!==false||p.origin!==bindings.origin||p.checkpointOrigin!==bindings.checkpointOrigin||!Number.isSafeInteger(p.issuedAt)||!Number.isSafeInteger(p.expiresAt)||p.issuedAt>now||p.expiresAt<=now||p.expiresAt-p.issuedAt>86400000||!attestationNames.every(k=>p.attestations?.[k]===true))fail('SIGNED_SCOPE_REQUIRED');
 for(const k of bindingNames)if(!hex.test(bindings[k]??'')||p[k]!==bindings[k])fail('SIGNED_SCOPE_BINDING');
 for(const url of [p.origin,p.checkpointOrigin]){const u=new URL(url);if(u.protocol!=='https:'||u.origin!==url||u.username||u.password)fail('SIGNED_SCOPE_ORIGIN');}if(p.origin===p.checkpointOrigin)fail('CHECKPOINT_INDEPENDENT_ORIGIN_REQUIRED');
 const pins=[accountTrustPin,clinicalTrust?.expectedPublicKeySha256,deploymentTrust?.expectedPublicKeySha256,p.authorizationPin,p.exportPin,p.checkpointClientPin,p.checkpointServicePin];if(pins.some(x=>!hex.test(x??''))||new Set(pins).size!==pins.length)fail('SIGNED_SCOPE_DISTINCT_KEYS');
 verifySignature(p,grant.clinicalSignature,clinicalTrust);verifySignature(p,grant.deploymentSignature,deploymentTrust);return p.expiresAt;
}
function privateFile(file,max=65536){if(typeof file!=='string'||!path.isAbsolute(file))fail('SIGNED_KEY_PATH');const s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.size<1||s.size>max||process.platform!=='win32'&&(s.mode&0o077)!==0)fail('SIGNED_KEY_FILE');const b=fs.readFileSync(file);if(b.length!==s.size)fail('SIGNED_KEY_FILE');return b;}
const admitted=new WeakMap();
function admit({ctx,service,grant,bindings,clinicalTrust,deploymentTrust,accountTrustPin}){
 assertClinicalContext(ctx,ctx?.db,ctx?.client);assertService(service,ctx);if(ctx.db.databaseName!=='NOACare'||bindings.origin!==ctx.env.FRONTEND_URL)fail('SIGNED_SCOPE_CONTEXT');
 const expiresAt=Math.min(ctx.expiresAt,service.expiresAt,verifyScope(grant,{bindings,clinicalTrust,deploymentTrust,accountTrustPin}));if(!Number.isSafeInteger(expiresAt)||expiresAt<=Date.now())fail('SIGNED_SCOPE_EXPIRED');
 const scope=Object.freeze({expiresAt});admitted.set(scope,{ctx,service});return scope;
}
function assertScope(scope,ctx){const a=admitted.get(scope);if(!a||a.ctx!==ctx||Date.now()>=scope.expiresAt)fail('SIGNED_SCOPE_REQUIRED');assertClinicalContext(ctx,ctx.db,ctx.client);assertService(a.service,ctx);}
module.exports={verifyScope,admit,assertScope,privateFile,attestationNames};
