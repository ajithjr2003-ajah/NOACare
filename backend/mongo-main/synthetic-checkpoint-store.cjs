'use strict';
// LOCAL SYNTHETIC REHEARSAL ONLY. Not independent production key custody or a distributed checkpoint service.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {generateKeyPairSync,createPrivateKey,createHmac,randomBytes,randomUUID,timingSafeEqual}=require('node:crypto');
const {requireScope}=require('./rehearsal-scope.cjs');
const instances=new WeakSet();
const fail=c=>{throw Error(c)};
const hex=/^[a-f0-9]{64}$/, tagPattern=/^(assessment|correction):[1-9]\d{0,18}$/;
const key=()=>generateKeyPairSync('ed25519').privateKey.export({format:'pem',type:'pkcs8'});
function read(file){if(!fs.lstatSync(file).isFile()||fs.statSync(file).size>8*1024*1024)fail('CHECKPOINT_FILE_INVALID');return JSON.parse(fs.readFileSync(file,'utf8'));}
function createFile(file,value){const fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(value));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
function openSyntheticCheckpoint({directory,binding,env,initialize=false}={}){
 requireScope(env);if(env.NOACARE_SYNTHETIC_SIGNED_API!=='true'||!/^nc_[a-f0-9]{32}$/.test(binding??''))fail('SYNTHETIC_CHECKPOINT_SCOPE_REQUIRED');
 if(typeof directory!=='string'||!path.isAbsolute(directory)||!/^noacare-synthetic-checkpoint-[a-zA-Z0-9]+$/.test(path.basename(directory))||fs.realpathSync(path.dirname(directory))!==fs.realpathSync(os.tmpdir())||!fs.lstatSync(directory).isDirectory()||fs.lstatSync(directory).isSymbolicLink())fail('SYNTHETIC_CHECKPOINT_DIRECTORY_REQUIRED');
 const lock=path.join(directory,'exclusive.lock'),keysFile=path.join(directory,'fixture-keys.json'),headFile=path.join(directory,'heads.json');
 // Never auto-clear an abandoned lock. An unclean shutdown requires explicit investigation.
 const fd=fs.openSync(lock,'wx',0o600);fs.closeSync(fd);
 let closed=false,poisoned=false,keys;
 const seal=body=>({body,mac:createHmac('sha256',Buffer.from(keys.macKey,'hex')).update(JSON.stringify(body)).digest('hex')});
 function load(){if(closed||poisoned)fail('CHECKPOINT_UNAVAILABLE');const data=read(headFile),b=data?.body;
  if(!b||b.binding!==binding||b.format!==1||!b.heads||typeof b.heads!=='object'||Array.isArray(b.heads)||!hex.test(data.mac??'')||!timingSafeEqual(Buffer.from(data.mac,'hex'),Buffer.from(seal(b).mac,'hex')))fail('CHECKPOINT_INTEGRITY_FAILED');
  for(const [tag,h] of Object.entries(b.heads))if(!tagPattern.test(tag)||!Number.isInteger(h?.count)||h.count<1||h.count>1000||!hex.test(h.hash??''))fail('CHECKPOINT_INTEGRITY_FAILED');
  return b;
 }
 try{
  if(initialize){if(fs.readdirSync(directory).some(n=>n!=='exclusive.lock'))fail('CHECKPOINT_INITIALIZATION_REQUIRES_EMPTY_DIRECTORY');keys={format:1,binding,authorizationPem:key(),exportPem:key(),macKey:randomBytes(32).toString('hex')};createFile(keysFile,keys);createFile(headFile,seal({format:1,binding,heads:{}}));}
  else keys=read(keysFile);
  if(keys?.format!==1||keys.binding!==binding||!hex.test(keys.macKey??'')||[keys.authorizationPem,keys.exportPem].some(p=>typeof p!=='string'||createPrivateKey(p).asymmetricKeyType!=='ed25519'))fail('CHECKPOINT_KEYS_INVALID');
  load();
  const store=Object.freeze({authorizationPem:keys.authorizationPem,exportPem:keys.exportPem,get(tag){if(!tagPattern.test(tag))fail('CHECKPOINT_TAG_INVALID');return load().heads[tag];},set(tag,h){
   try{const body=load(),old=body.heads[tag];if(!tagPattern.test(tag)||!Number.isInteger(h?.count)||h.count!==(old?.count??0)+1||h.count>1000||!hex.test(h.hash??''))fail('CHECKPOINT_ADVANCE_INVALID');body.heads[tag]={count:h.count,hash:h.hash};const temp=path.join(directory,'heads-'+randomUUID()+'.tmp');createFile(temp,seal(body));fs.renameSync(temp,headFile);load();}catch(e){poisoned=true;throw e;}
  },close(){if(!closed){closed=true;fs.unlinkSync(lock);}}});
  instances.add(store);return store;
 }catch(e){fs.unlinkSync(lock);throw e;}
}
function isSyntheticCheckpoint(store){return instances.has(store);}
module.exports={openSyntheticCheckpoint,isSyntheticCheckpoint};
