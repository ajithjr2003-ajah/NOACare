'use strict';
// Candidate component: call only after primary password authentication, before issuing a session.
// Seed material must be provisioned by a separate secure enrollment mechanism. Never log it.
const crypto=require('node:crypto');
const {assertAccountContext}=require('./permanent-admission.cjs');
const {eligibleAccount,DISABLED}=require('./main-candidate-scope.cjs');
const {id,version}=require('../mongo-rehearsal/repository.cjs');
const fail=c=>{throw Error(c)};
function totp(seed,step){
 if(!Buffer.isBuffer(seed)||seed.length<20||seed.length>64||!Number.isSafeInteger(step)||step<0)fail('MFA_INPUT');
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(step));
 const h=crypto.createHmac('sha1',seed).update(counter).digest(),o=h[h.length-1]&15;
 return String((h.readUInt32BE(o)&0x7fffffff)%1000000).padStart(6,'0');
}
function matchStep(seed,code,now=Date.now()){
 if(typeof code!=='string'||!/^\d{6}$/.test(code)||!Number.isSafeInteger(now)||now<30000)fail('MFA_DENIED');
 const current=Math.floor(now/30000),matched=[];
 for(const s of [current-1,current,current+1])if(crypto.timingSafeEqual(Buffer.from(totp(seed,s)),Buffer.from(code)))matched.push(s);
 if(matched.length!==1)fail('MFA_DENIED');return matched[0];
}
function replayId(accountId,step){const h=crypto.createHash('sha256').update('NOACARE-ADMIN-TOTP-V1\0'+id(accountId)+'\0'+step).digest('hex').slice(0,32);return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');}
async function consume({ctx,actor,seed,code,clock=Date.now}){
 assertAccountContext(ctx,ctx?.db,ctx?.client);const aid=id(actor?.id),v=version(actor?.tokenVersion);
 if(!ctx.adminIds.includes(aid))fail('MFA_ADMIN_REQUIRED');
 const step=matchStep(seed,code,clock()),event_id=replayId(aid,step),s=ctx.client.startSession();
 try{return await s.withTransaction(async()=>{
  assertAccountContext(ctx,ctx.db,ctx.client);if(matchStep(seed,code,clock())!==step)fail('MFA_DENIED');
  const q={id:aid,token_version:v,country:'India',account_status:'active'},accounts=ctx.db.collection('healthcare_professionals');
  const row=await accounts.findOne(q,{session:s});if(!eligibleAccount(row)||row.password_hash===DISABLED)fail('MFA_DENIED');
  if((await accounts.updateOne(q,{$set:{migration_write_nonce:crypto.randomUUID()}},{session:s})).matchedCount!==1)fail('MFA_DENIED');
  const r=await ctx.db.collection('noacare_workspace_audit').insertOne({event_id,phase:'committed',event_data:{action:'administrator-mfa-consumed',administrator_id:aid,step},recorded_at:new Date(clock())},{session:s});
  if(!r.acknowledged)fail('MFA_AUDIT_FAILED');return true;
 },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});}catch(e){if(e?.code===11000)fail('MFA_DENIED');throw e;}finally{await s.endSession();}
}
module.exports={totp,matchStep,replayId,consume};
