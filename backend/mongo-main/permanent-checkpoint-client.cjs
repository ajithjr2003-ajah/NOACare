'use strict';
// Authenticated transport for the independent checkpoint service. No implicit advance retries.
const crypto=require('node:crypto'),https=require('node:https');
const {request,verifyResponse}=require('./permanent-checkpoint-protocol.cjs');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),hex=/^[a-f0-9]{64}$/;
function createClient({origin,clientPrivatePem,clientKeyPin,servicePublicPem,serviceKeyPin,deploymentSha256,timeoutMs=8000}){
 const u=new URL(origin);if(u.protocol!=='https:'||u.origin!==origin||u.username||u.password||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>15000||!hex.test(deploymentSha256??''))throw Error('CHECKPOINT_CLIENT_CONFIG');
 const key=crypto.createPrivateKey(clientPrivatePem),pub=crypto.createPublicKey(key),service=crypto.createPublicKey(servicePublicPem);
 if(key.asymmetricKeyType!=='ed25519'||service.asymmetricKeyType!=='ed25519'||sha(pub.export({type:'spki',format:'der'}))!==clientKeyPin||sha(service.export({type:'spki',format:'der'}))!==serviceKeyPin||clientKeyPin===serviceKeyPin)throw Error('CHECKPOINT_CLIENT_KEYS');
 async function call(operation,subject,previous=null,next=null){
 const r=request({operation,subject,previous,next,deploymentSha256});const payload={format:'NOACARE_CHECKPOINT_AUTH_REQUEST_V1',issuedAt:Date.now(),request:r},body=JSON.stringify({payload,signature:crypto.sign(null,Buffer.from(JSON.stringify(payload)),key).toString('base64')});
 const response=await new Promise((resolve,reject)=>{const fail=()=>reject(Error('CHECKPOINT_TRANSPORT_UNAVAILABLE'));const req=https.request(new URL('/v1/checkpoint',u),{method:'POST',rejectUnauthorized:true,minVersion:'TLSv1.2',signal:AbortSignal.timeout(timeoutMs),headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body),'Accept':'application/json'}},res=>{if(res.statusCode!==200||res.headers['content-type']!=='application/json'){res.destroy();fail();return;}let size=0;const parts=[];res.on('data',chunk=>{size+=chunk.length;if(size>8192){res.destroy();fail();}else parts.push(chunk);});res.on('error',fail);res.on('aborted',fail);res.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(parts).toString('utf8')));}catch{fail();}});});req.on('error',fail);req.end(body);});
 return verifyResponse({request:r,response,publicKeyPem:servicePublicPem,keyPin:serviceKeyPin});
 }
 return Object.freeze({read:subject=>call('read',subject),advance:(subject,previous,next)=>call('advance',subject,previous,next)});
}
module.exports={createClient};
