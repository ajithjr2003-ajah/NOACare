'use strict';
// Production policy primitives for the planned MongoDB port; no live routes or DB access.
const {id,version}=require('../mongo-rehearsal/repository.cjs');
const {NEW_REGISTRATION_STATUS}=require('../security/accountStatus');
const {validateDecisionInput}=require('../security/adminApprovalPolicy');
const roles=new Set(['doctor','pharmacist','independent_pharmacist','clinical_pharmacist','healthcare_trainee','other_healthcare_professional']);
const fail=code=>{throw Error(code)};
function registration(body){
 if(!body||typeof body!=='object'||Array.isArray(body))fail('INVALID_REGISTRATION');
 const required=['fullName','professionalEmail','username','password','professionRole','registrationNumber','country'];
 if(required.some(k=>typeof body[k]!=='string')||body.institution!=null&&typeof body.institution!=='string')fail('INVALID_REGISTRATION');
 const name=body.fullName.trim(),email=body.professionalEmail.trim().toLowerCase(),username=body.username.trim().toLowerCase(),role=body.professionRole.trim().toLowerCase(),country=body.country.trim(),registrationNumber=body.registrationNumber.trim(),institution=body.institution?.trim()||'Independent Practitioner';
 if(name.length<2||name.length>100||!(/^[a-z0-9._-]{4,30}$/).test(username)||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/).test(email)||email.length>254||body.password.length<10||Buffer.byteLength(body.password,'utf8')>72||!roles.has(role)||country!=='India'||!registrationNumber||registrationNumber.length>100||institution.length>200||body.termsAccepted!==true||body.privacyAccepted!==true||body.professionalDeclaration!==true)fail('INVALID_REGISTRATION');
 return {full_name:name,professional_email:email,email_normalized:email,username,username_normalized:username,professional_role:role,hospital_or_organization:institution,registration_number:registrationNumber,country,terms_accepted:true,privacy_accepted:true,professional_declaration:true,account_status:NEW_REGISTRATION_STATUS,token_version:0};
}
function verificationPlan({actor,sessionActor,account,adminIds,decision}={}){
 if(!Array.isArray(adminIds)||adminIds.some(x=>typeof x!=='string'||id(x)!==x)||!actor||!sessionActor||!account)fail('ADMIN_REQUIRED');
 const actorId=id(actor.id),target=id(account.id);if(actorId!==id(sessionActor.id)||version(actor.tokenVersion)!==version(sessionActor.token_version)||sessionActor.account_status!=='active'||!adminIds.includes(actorId)||actorId===target)fail('ADMIN_REQUIRED');
 if(account.account_status!=='pending'||account.country!=='India'||version(account.token_version)>=2147483647)fail('ACCOUNT_NOT_VERIFIABLE');
 const d=validateDecisionInput(decision);if(!d.valid)fail(d.code);
 return {expected:{id:target,account_status:'pending',token_version:account.token_version},set:{account_status:d.accountStatus,token_version:account.token_version+1},audit:{account_id:target,administrator_id:actorId,decision:d.decision,reason:d.reason,previous_status:'pending',new_status:d.accountStatus},requiresAtomicAudit:true};
}
module.exports={registration,verificationPlan};
