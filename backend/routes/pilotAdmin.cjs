'use strict';
const express=require('express');
const crypto=require('node:crypto');
const bcrypt=require('bcryptjs');
const recovery=require('../security/pilotPasswordRecovery.cjs');
const {createCsrfProtection}=require('../security/csrfProtection');
const pool=require('../config/db');
const auth=require('../middleware/authMiddleware');
const {requireAdmin}=require('../middleware/requireAdmin');
const {requireAdminMfa}=require('../middleware/requireAdminMfa');
const {createCookieCsrfProtection}=require('../security/csrfProtection');
const {createAdminApiLimiters}=require('../security/adminApiLimiter');
const {normalizePositivePgBigIntId}=require('../security/positivePgBigIntId');
const pilot=require('../pilotAdmin/policy.cjs');
const {logSafeError}=require('../security/safeLogger');
const router=express.Router();
const {adminReadLimiter,adminDecisionLimiter}=createAdminApiLimiters();
router.use((req,res,next)=>pilot.enabled()?next():res.status(404).json({success:false,message:'Access management is not enabled.'}),auth,requireAdmin,createCookieCsrfProtection(),requireAdminMfa());
router.get('/accounts',adminReadLimiter,async(req,res)=>{
 try{
 const c=pilot.config(); const pattern='^'+pilot.prefix(c)+'[a-f0-9]{32}$'; const offset=Math.max(0,Math.min(100000,Number.parseInt(req.query.offset,10)||0));
 const result=await pool.query(`SELECT id,full_name,username,professional_email,hospital_or_organization,account_status,created_at FROM healthcare_professionals WHERE professional_role='healthcare_trainee' AND registration_number ~ $1 AND id<>$2 ORDER BY id LIMIT 101 OFFSET $3`,[pattern,c.ownerId,offset]);
 const counts=await pool.query(`SELECT account_status,count(*)::integer AS count FROM healthcare_professionals WHERE professional_role='healthcare_trainee' AND registration_number ~ $1 AND id<>$2 GROUP BY account_status`,[pattern,c.ownerId]);
 res.json({success:true,accounts:result.rows.slice(0,100),hasMore:result.rows.length>100,offset,counts:counts.rows,pilot:pilot.publicInfo(c)});
 }catch(error){logSafeError('PILOT ACCOUNT LIST ERROR',error);res.status(503).json({success:false,message:'Account list unavailable.'});}
});
router.post('/accounts/:id/status',adminDecisionLimiter,requireAdminMfa({requireStepUp:true}),async(req,res)=>{
 const c=pilot.config(), id=normalizePositivePgBigIntId(req.params.id), status=req.body?.status, reason=req.body?.reason;
 if(!id||id===c.ownerId||!['active','suspended'].includes(status)||typeof reason!=='string'||reason.trim().length<10||reason.length>500)return res.status(400).json({success:false,message:'Valid participant, status and reason of 10–500 characters required.'});
 const eventId=crypto.randomUUID(); let client,committed=false,discard;
 try{
 client=await pool.connect();await client.query('BEGIN');
 const selected=await client.query('SELECT id,username,professional_role,registration_number,account_status FROM healthcare_professionals WHERE id=$1 FOR UPDATE',[id]);
 const row=selected.rows[0];
 if(!pilot.isParticipant(c,row)||!['active','suspended'].includes(row.account_status)||row.account_status===status){await client.query('ROLLBACK');return res.status(409).json({success:false,message:'Participant not found, unchanged, or not eligible.'});}
 pilot.appendAudit({eventId,phase:'intent',actor:c.ownerId,participant:id,previous:row.account_status,next:status,reason:reason.trim()});
 const result=await client.query('UPDATE healthcare_professionals SET account_status=$1,token_version=COALESCE(token_version,0)+1 WHERE id=$2 AND account_status=$3 RETURNING id,account_status',[status,id,row.account_status]);
 if(result.rowCount!==1)throw Error('Account status conflict');
 await client.query('COMMIT');committed=true;
 pilot.appendAudit({eventId,phase:'committed',actor:c.ownerId,participant:id,next:status});
 return res.json({success:true,message:'Account status changed; previous sessions revoked.',account:result.rows[0]});
 }catch(error){if(client&&!committed){try{await client.query('ROLLBACK');}catch(e){discard=e;}}logSafeError('PILOT STATUS CHANGE ERROR',error);return res.status(503).json({success:false,message:'Status or audit confirmation unavailable. Refresh the list and inspect the local audit log before retrying.'});}finally{client?.release(discard);}
});
// Reauthentication plus explicit identity-verification reason before issuing a code.
router.post('/accounts/:id/recovery-code',adminDecisionLimiter,requireAdminMfa({requireStepUp:true}),createCsrfProtection(),async(req,res)=>{
 res.set('Cache-Control','no-store');
 try {
  const c=pilot.config(),id=normalizePositivePgBigIntId(req.params.id),{reason,currentPassword,identityVerified}=req.body||{};
  if(!id||id===c.ownerId||identityVerified!==true||typeof reason!=='string'||reason.trim().length<10||reason.length>500||typeof currentPassword!=='string'||!currentPassword||Buffer.byteLength(currentPassword,'utf8')>72)return res.status(400).json({success:false,message:'Verify participant identity, enter your password and supply a 10–500 character reason.'});
  const owner=(await pool.query('SELECT id,username,account_status,password_hash FROM healthcare_professionals WHERE id=$1',[c.ownerId])).rows[0];
  if(!pilot.isOwner(c,owner)||!await bcrypt.compare(currentPassword,owner.password_hash))return res.status(403).json({success:false,message:'Administrator reauthentication failed.'});
  const row=(await pool.query('SELECT id,username,professional_role,registration_number,account_status,password_hash,token_version FROM healthcare_professionals WHERE id=$1',[id])).rows[0];
  if(!pilot.isParticipant(c,row)||row.account_status!=='active')return res.status(409).json({success:false,message:'Participant not eligible for password recovery.'});
  const code=recovery.issue(c,row,process.env.JWT_SECRET);
  pilot.appendAudit({eventId:crypto.randomUUID(),phase:'issued',action:'participant-recovery-code',actor:c.ownerId,participant:id,reason:reason.trim()});
  return res.json({success:true,code,expiresInMinutes:15});
 } catch(error){logSafeError('PILOT RECOVERY ISSUE ERROR',error);return res.status(503).json({success:false,message:'Recovery code unavailable.'});}
});
module.exports=router;
