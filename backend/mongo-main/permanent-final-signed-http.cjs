'use strict';
const {id}=require('../mongo-rehearsal/repository.cjs');
const {createCsrfProtection}=require('../security/csrfProtection');
const hex=/^[a-f0-9]{64}$/;
const fail=c=>{throw Error(c)};
function requestInput(req,operation){
 if(operation==='history')return {};
 if(operation==='export'){const v=req.query?.version;if(typeof v!=='string'||!/^[1-9]\d{0,9}$/.test(v)||Number(v)>2147483647||Object.keys(req.query).length!==1)fail('INVALID_REQUEST');return {expectedVersion:Number(v)};}
 const b=req.body;if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='decision,expectedHeadHash,expectedVersion,rationale'||!Number.isInteger(b.expectedVersion)||b.expectedVersion<1||b.expectedVersion>2147483647||!['approve','reject','revoke'].includes(b.decision)||typeof b.rationale!=='string'||b.rationale.trim().length<10||b.rationale.trim().length>1000||!(b.expectedHeadHash===null||typeof b.expectedHeadHash==='string'&&hex.test(b.expectedHeadHash)))fail('INVALID_REQUEST');return {expectedVersion:b.expectedVersion,expectedHeadHash:b.expectedHeadHash,decision:b.decision,rationale:b.rationale.trim()};
}
function mount(app,{ctx,service,authenticate,rateLimit}){
 if(!service)return; // Original locked routes remain when signed scope is absent.
 service.assertActive();
 const limit=rateLimit({windowMs:900000,limit:60,keyGenerator:req=>`professional:${req.user.id}`,standardHeaders:true,legacyHeaders:false}),strict=createCsrfProtection({env:ctx.env});
 const statuses={INVALID_REQUEST:400,INVALID_ID:400,INVALID_VERSION:400,ACCOUNT_DENIED:401,DOCTOR_REQUIRED:403,NOT_FOUND:404,VERSION_CONFLICT:409,HEAD_CONFLICT:409,INVALID_TRANSITION:409,CURRENT_APPROVAL_REQUIRED:409,LEDGER_COMMITTED_CHECKPOINT_UNCONFIRMED:503,LEDGER_CHECKPOINT_MISMATCH:503};
 function handle(kind,operation){return async(req,res)=>{res.set('Cache-Control','no-store');try{service.assertActive();const scope=kind==='assessment'?{kind,id:id(req.params.assessmentId)}:{kind,id:id(req.params.correctionId),patientId:id(req.params.patientId)};const input=requestInput(req,operation),response=await service.run(req.user,scope,operation,input);service.assertActive();return res.json(response);}catch(e){const c=e?.message,code=Object.hasOwn(statuses,c)?c:'SIGNED_SERVICE_UNAVAILABLE';return res.status(statuses[code]??503).json({success:false,code,message:code==='LEDGER_COMMITTED_CHECKPOINT_UNCONFIRMED'?'The write outcome requires reconciliation. Do not retry.':'Signed clinical operation could not be accepted.'});}};}
 for(const [kind,base] of [['assessment','/api/patients/assessment/:assessmentId'],['correction','/api/patients/:patientId/corrections/:correctionId']]){app.get(base+'/authorization',authenticate,strict,limit,handle(kind,'history'));app.post(base+'/authorization',authenticate,strict,limit,handle(kind,'decision'));app.get(base+'/export',authenticate,strict,limit,handle(kind,'export'));}
}
module.exports={mount,requestInput};
