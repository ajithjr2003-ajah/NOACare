'use strict';
const assert=require('node:assert/strict'),http=require('node:http');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function client({port,origin,accessCode}){
 assert.ok(Number.isInteger(port)&&port>0&&port<=65535);const host=new URL(origin).host;const auth='Basic '+Buffer.from('preview:'+accessCode).toString('base64');
 return (url,method='GET',body,headers={})=>new Promise((resolve,reject)=>{const data=body===undefined?undefined:JSON.stringify(body);const req=http.request({host:'127.0.0.1',port,path:url,method,headers:{host,'x-forwarded-proto':'https',authorization:auth,...(data?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)}:{}),...headers}},r=>{let text='';r.on('data',c=>text+=c);r.on('error',reject);r.on('end',()=>resolve({status:r.statusCode,headers:r.headers,text}));});req.on('error',reject);req.setTimeout(5000,()=>req.destroy(Error('Timeout')));req.end(data);});
}
async function run({call,origin,password,attempts=180,pause=sleep,report=console.log}){
 let stage='health';try{
 let h,last='no response';for(let i=0;i<attempts;i++){try{h=await call('/healthz');last='HTTP '+h.status;if(h.status===200)break;}catch(e){last=e.code||e.name||'request failed';}if(i+1<attempts)await pause(1000);}
 assert.equal(h?.status,200,'Health endpoint not ready; last result: '+last);assert.equal(JSON.parse(h.text).clinicalRelease,'NOT_AUTHORIZED');report('CONTAINER HEALTH: PASS');
 stage='anonymous access';assert.equal((await call('/','GET',undefined,{authorization:''})).status,401);
 stage='compiled frontend';const page=await call('/');assert.equal(page.status,200);assert.match(page.text,/NOT FOR PATIENT CARE/);const js=page.text.match(/<script\b[^>]*\bsrc=["']([^"']+\.js)["']/i);assert.ok(js,'Compiled JS entry not found');const bundle=await call(js[1]);assert.equal(bundle.status,200);assert.match(bundle.headers['content-type'],/javascript/);for(const [asset,type] of [['/assets/noacare-logo.png',/image\/png/],['/favicon.svg',/image\/svg\+xml/]]){stage='static asset '+asset;const response=await call(asset);assert.equal(response.status,200);assert.match(response.headers['content-type'],type);}report('INVITE ACCESS / COMPILED FRONTEND / ASSETS: PASS');
 stage='CSRF';const csrf=await call('/api/auth/csrf');assert.equal(csrf.status,200);const token=JSON.parse(csrf.text).csrfToken;assert.ok(typeof token==='string'&&token.length>0);const cookies=csrf.headers['set-cookie'];assert.ok(Array.isArray(cookies)&&cookies.length&&cookies.every(x=>/; Secure(?:;|$)/i.test(x)));
 stage='login';const login=await call('/api/auth/login','POST',{username:'synthetic-doctor',password},{origin,cookie:cookies.map(x=>x.split(';')[0]).join('; '),'x-csrf-token':token});assert.equal(login.status,200);assert.ok(Array.isArray(login.headers['set-cookie'])&&login.headers['set-cookie'].length);
 stage='session';const session=await call('/api/auth/session','GET',undefined,{cookie:login.headers['set-cookie'].map(x=>x.split(';')[0]).join('; ')});assert.equal(session.status,200);
 stage='export lock';assert.equal((await call('/api/patients/assessment/1/export')).status,403);report('CONTAINER HEALTH / INVITE ACCESS / FRONTEND / CSRF / LOGIN / SESSION / EXPORT LOCK: PASS');
 }catch(e){throw new Error('Smoke stage '+stage+': '+(stage==='health'?e.message:'assertion or request failed ('+(e.code||e.name)+')'));}
}
module.exports={client,run};
if(require.main===module){const origin=process.env.PREVIEW_PUBLIC_ORIGIN;run({call:client({port:Number(process.argv[2]),origin,accessCode:process.env.PREVIEW_ACCESS_CODE}),origin,password:process.env.PREVIEW_DOCTOR_PASSWORD}).catch(e=>{console.error('Container smoke test failed:',e.message);process.exitCode=1;});}
