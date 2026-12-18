'use strict';
// Operator-side HTTPS liveness check. No patient data, tokens, or secret headers.
async function probe(origin,{fetcher=fetch,timeoutMs=8000}={}){
 const u=new URL(origin);if(u.protocol!=='https:'||u.origin!==origin||u.username||u.password||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>15000)throw Error('HEALTH_ORIGIN');
 const start=Date.now();try{const r=await fetcher(new URL('/healthz',u),{redirect:'error',signal:AbortSignal.timeout(timeoutMs),headers:{Accept:'application/json'}});if(r.status!==200||!r.headers.get('content-type')?.toLowerCase().includes('application/json'))return {status:'UNAVAILABLE',httpStatus:r.status};
 let size=0;const parts=[];for await(const chunk of r.body){size+=chunk.length;if(size>8192)throw Error('HEALTH_BODY_LIMIT');parts.push(Buffer.from(chunk));}const body=JSON.parse(Buffer.concat(parts).toString('utf8'));
 if(body.status!=='ok'||body.scope!=='REVIEWED_CLINICAL_WORKFLOW'||body.signedExport!=='LOCKED')return {status:'UNEXPECTED_SCOPE',httpStatus:r.status};return {status:'HEALTHY_UNSIGNED_WORKFLOW',httpStatus:r.status,latencyMs:Date.now()-start};
 }catch{return {status:'UNAVAILABLE'};}
}
if(require.main===module)probe(process.argv[2]).then(r=>{console.log(JSON.stringify(r,null,2));if(r.status!=='HEALTHY_UNSIGNED_WORKFLOW')process.exitCode=1}).catch(()=>{console.error('HEALTH_CONFIGURATION_INVALID');process.exitCode=1});module.exports={probe};
