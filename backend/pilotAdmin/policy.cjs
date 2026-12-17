'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {normalizePositivePgBigIntId}=require('../security/positivePgBigIntId');
const enabled=(env=process.env)=>env.NOACARE_PILOT_MODE==='true';
function safeEnvironment(env=process.env){return env.NODE_ENV==='test'&&env.NOACARE_TEST_MODE==='true'&&env.NOACARE_ISOLATED_TEST_MODE!=='true'&&env.DB_NAME==='noacare_test'&&env.DB_HOST==='localhost'&&Number(env.DB_PORT)===5433&&Number(env.PORT)===5001&&!env.DATABASE_URL?.trim()&&env.NOACARE_DEPLOYMENT_SCOPE==='india-only';}
const cleanLabel=s=>typeof s==='string'&&s.length>=2&&s.length<=80&&s===s.trim()&&!/[\x00-\x1f\x7f|]/.test(s);
function validateConfig(c){if(!c||c.version!==1||typeof c.ownerId!=='string'||!normalizePositivePgBigIntId(c.ownerId)||typeof c.ownerUsername!=='string'||!/^[a-z0-9._-]{4,30}$/.test(c.ownerUsername)||!(/^[a-f0-9]{32}$/).test(c.namespace)||!(/^[a-f0-9]{64}$/).test(c.codeHash)||!Number.isSafeInteger(c.expiresAt)||!cleanLabel(c.hospital)||!Array.isArray(c.wards)||c.wards.length<1||c.wards.length>30||!c.wards.every(cleanLabel)||new Set(c.wards).size!==c.wards.length)throw Error('Invalid local pilot configuration');return c;}
let loaded;
function config(env=process.env){if(!enabled(env))return null;if(!safeEnvironment(env))throw Error('Pilot requires isolated local synthetic test environment');if(!loaded){const file=env.NOACARE_PILOT_CONFIG;if(!file||!path.isAbsolute(file))throw Error('Pilot configuration path missing');const parsed=validateConfig(JSON.parse(fs.readFileSync(file,'utf8'))); Object.freeze(parsed.wards); loaded=Object.freeze(parsed);}return loaded;}
const hash=code=>crypto.createHash('sha256').update(code,'utf8').digest('hex');
function codeValid(c,code,now=Date.now()){return typeof code==='string'&&/^[a-f0-9]{48}$/.test(code)&&now<c.expiresAt&&crypto.timingSafeEqual(Buffer.from(hash(code),'hex'),Buffer.from(c.codeHash,'hex'));}
const prefix=c=>`PILOT:${c.namespace}:`;
function isParticipant(c,row){return row?.professional_role==='healthcare_trainee'&&typeof row.registration_number==='string'&&row.registration_number.startsWith(prefix(c))&&/^[a-f0-9]{32}$/.test(row.registration_number.slice(prefix(c).length));}
function isOwner(c,row){return String(row?.id)===c.ownerId&&row?.username?.toLowerCase()===c.ownerUsername&&row?.account_status==='active';}
function canLogin(c,row){return !c||isOwner(c,row)||isParticipant(c,row);}
function enrollment(c,body,now=Date.now()){if(!codeValid(c,body?.pilotCode,now)||!c.wards.includes(body?.pilotWard))return null;return {role:'healthcare_trainee',institution:`${c.hospital} | ${body.pilotWard}`,registrationNumber:prefix(c)+crypto.randomBytes(16).toString('hex'),country:'India',status:'active'};}
function publicInfo(c){return c?{enabled:true,hospital:c.hospital,wards:c.wards,registrationOpen:Date.now()<c.expiresAt,syntheticOnly:true}:{enabled:false};}
function auditFile(env=process.env){return path.join(path.dirname(env.NOACARE_PILOT_CONFIG),'pilot-administration.jsonl');}
function appendAudit(event,env=process.env){const fd=fs.openSync(auditFile(env),'a',0o600);try{fs.writeFileSync(fd,JSON.stringify({time:new Date().toISOString(),...event})+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
module.exports={enabled,safeEnvironment,validateConfig,config,hash,codeValid,prefix,isParticipant,isOwner,canLogin,enrollment,publicInfo,auditFile,appendAudit};
