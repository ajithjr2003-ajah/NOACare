'use strict';
const RECIPIENT='noacareissue@gmail.com';
const MAX_DESCRIPTION_LENGTH=1000;
function normalizeDescription(value='') {
 if(typeof value!=='string'||value.length>MAX_DESCRIPTION_LENGTH||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value))return null;
 const text=value.replace(/\r\n?/g,'\n').trim();
 // Block common obvious identifier/secret patterns. This cannot detect every private detail.
 const screened=text.normalize('NFKC');
 if(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(screened)||/(?:\d[\s().+-]*){10,}/u.test(screened)||/\b(?:re_[A-Za-z0-9_-]{8,}|sk[-_][A-Za-z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._~-]{8,})\b/i.test(screened)||/\b(?:patient\s*(?:name|id|identifier|number)|MRN|UHID|aadhaar|aadhar|password|passcode|api\s*key|access\s*token|secret|date\s*of\s*birth|DOB)\s*[:=]\s*\S/i.test(screened)||/https?:\/\/|www\./i.test(screened))return null;
 return text;
}

const choices=Object.freeze({
 module:Object.freeze(['Access and registration','Dashboard','Patient selection','NOAC assessment','Clinical report','Drug interactions','Stroke and bleeding risk','Switching','Guidelines','Reports','Settings','Super Admin']),
 type:Object.freeze(['Usability feedback','Technical issue','Potential clinical discrepancy']),
 issue:Object.freeze(['Navigation or layout','Input or validation','Missing or unclear information','Unexpected result','Performance or availability','Accessibility','Other']),
 effort:Object.freeze(['Very easy','Easy','Neutral','Difficult','Very difficult'])
});
const keys=[...Object.keys(choices),'syntheticConfirmed','submissionId'];
function validate(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||keys.some(k=>!Object.hasOwn(body,k))||Object.keys(body).some(k=>!keys.includes(k)&&k!=='description')||body.syntheticConfirmed!==true||typeof body.submissionId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.submissionId)||Object.entries(choices).some(([k,v])=>!v.includes(body[k])))return null;
 const clean=normalizeDescription(Object.hasOwn(body,'description')?body.description:'');
 if(clean===null||Object.hasOwn(body,'description')&&typeof body.description!=='string')return null;
 return {...Object.fromEntries(keys.map(k=>[k,body[k]])),...(clean?{description:clean}:{})};
}
function config(env=process.env){
 const apiKey=env.NOACARE_FEEDBACK_API_KEY,from=env.NOACARE_FEEDBACK_FROM||'onboarding@resend.dev';
 if(env.NOACARE_TEST_MODE!=='true'||env.NOACARE_PILOT_MODE!=='true'||typeof apiKey!=='string'||!/^re_[A-Za-z0-9_-]{10,200}$/.test(apiKey)||!/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(from))return null;
 return {apiKey,from};
}
async function deliver(body,{env=process.env,fetcher=globalThis.fetch}={}){
 const data=validate(body);if(!data)return {status:400,message:'Complete all feedback selections. Descriptions must be 1,000 characters or fewer and contain no identifiers, contact details, links or credentials.'};
 const cfg=config(env);if(!cfg)return {status:503,message:'Feedback email is not configured. Contact NOACare support.'};
 try{
  const response=await fetcher('https://api.resend.com/emails',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+cfg.apiKey,'Content-Type':'application/json','Idempotency-Key':'noacare-pilot-feedback/'+data.submissionId},signal:AbortSignal.timeout(10000),body:JSON.stringify({from:cfg.from,to:[RECIPIENT],subject:'NOACare product feedback — '+data.type,text:['NOACare product feedback','Module: '+data.module,'Type: '+data.type,'Issue: '+data.issue,'Ease of use: '+data.effort,'Synthetic evaluation confirmed.','Not an urgent clinical incident report.',...(data.description?['','Issue description (user supplied; not independently verified):',data.description]:[])].join('\n')})});
  if(!response.ok)return {status:502,message:'Email provider did not confirm acceptance. Try again later.'};
  const receipt=await response.json();if(typeof receipt?.id!=='string'||!receipt.id.trim())return {status:502,message:'Email acceptance could not be confirmed. Try again later.'};
  return {status:202,message:'Feedback accepted by the email service. Inbox delivery is not yet confirmed.'};
 }catch{return {status:502,message:'Feedback delivery could not be confirmed. Retry the same submission or contact NOACare support.'};}
}
module.exports={choices,validate,config,deliver,RECIPIENT,normalizeDescription,MAX_DESCRIPTION_LENGTH};
