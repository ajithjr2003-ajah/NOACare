'use strict';
// Fixed NLM origin and route-specific parameters. No redirects, cookies, credentials or patient payloads.
const ORIGIN='https://rxnav.nlm.nih.gov';
function validateUrl(raw){
 if(typeof raw!=='string'||raw.length>2048)throw Error('RXNORM_URL_REJECTED');
 const u=new URL(raw);if(u.origin!==ORIGIN||u.username||u.password||u.hash)throw Error('RXNORM_URL_REJECTED');
 const p=u.searchParams,keys=[...p.keys()].sort().join(',');
 if(u.pathname==='/REST/Prescribe/approximateTerm.json'){
  const t=p.get('term');if(keys!=='maxEntries,option,term'||p.get('maxEntries')!=='15'||p.get('option')!=='1'||!t||t.length>100||!/[\p{L}]/u.test(t)||!/^[\p{L}\p{N} .()+,/%-]+$/u.test(t))throw Error('RXNORM_QUERY_REJECTED');
 }else if(/^\/REST\/rxcui\/[0-9]{1,15}\/(properties|historystatus|related)\.json$/.test(u.pathname)){
  if(u.pathname.endsWith('/related.json')){if(keys!=='tty'||!['IN','IN MIN PIN SCD SBD'].includes(p.get('tty')))throw Error('RXNORM_QUERY_REJECTED');}
  else if(keys)throw Error('RXNORM_QUERY_REJECTED');
 }else throw Error('RXNORM_URL_REJECTED');
 return u.href;
}
function createTransport(fetchImpl=globalThis.fetch){
 if(typeof fetchImpl!=='function')throw Error('RXNORM_FETCH_REQUIRED');
 return async(raw,opts={})=>{
  const url=validateUrl(raw),deadline=AbortSignal.timeout(8000),signal=opts.signal?AbortSignal.any([deadline,opts.signal]):deadline;
  const r=await fetchImpl(url,{method:'GET',redirect:'error',credentials:'omit',headers:{Accept:'application/json'},signal});
  if(!r.ok){await r.body?.cancel();return {ok:false,status:r.status};}
  if(!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')??'')){await r.body?.cancel();throw Error('RXNORM_CONTENT_TYPE');}
  const max=2*1024*1024,declared=r.headers.get('content-length');if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>max)){await r.body?.cancel();throw Error('RXNORM_RESPONSE_LIMIT');}
  if(!r.body)throw Error('RXNORM_RESPONSE_EMPTY');const reader=r.body.getReader();let size=0;const chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('RXNORM_RESPONSE_LIMIT');}chunks.push(Buffer.from(value));}}finally{reader.releaseLock();}
  const parsed=JSON.parse(Buffer.concat(chunks,size).toString('utf8'));return {ok:true,status:r.status,json:async()=>parsed};
 };
}
module.exports={validateUrl,createTransport};
