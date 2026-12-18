'use strict';
// Independent checkpoint service. No patient content, MongoDB connection, or clinical signing key.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),https=require('node:https');
const {DatabaseSync}=require('node:sqlite');
const {request:makeRequest}=require('./permanent-checkpoint-protocol.cjs');
const hex=/^[a-f0-9]{64}$/, sig=/^[A-Za-z0-9+/]{86}==$/, sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const fail=c=>{throw Error(c)};
const fields=(x,n)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===n.split(',').sort().join(',');
const keyPin=k=>sha(k.export({type:'spki',format:'der'}));
function keys({servicePrivatePem,serviceKeyPin,clientPublicPem,clientKeyPin,deploymentSha256}){
 const signer=crypto.createPrivateKey(servicePrivatePem),pub=crypto.createPublicKey(signer),client=crypto.createPublicKey(clientPublicPem);
 if(signer.asymmetricKeyType!=='ed25519'||client.asymmetricKeyType!=='ed25519'||!hex.test(serviceKeyPin)||!hex.test(clientKeyPin)||!hex.test(deploymentSha256)||keyPin(pub)!==serviceKeyPin||keyPin(client)!==clientKeyPin||serviceKeyPin===clientKeyPin)fail('CHECKPOINT_KEYS');
 return {signer,client,binding:JSON.stringify({format:'NOACARE_CHECKPOINT_STORE_V1',deploymentSha256,serviceKeyPin,clientKeyPin}),deploymentSha256};
}
function validPath(file){if(typeof file!=='string'||!path.isAbsolute(file)||!fs.lstatSync(path.dirname(file)).isDirectory()||fs.realpathSync(path.dirname(file))!==path.dirname(file))fail('CHECKPOINT_STORAGE_PATH');if(process.platform!=='win32'&&(fs.statSync(path.dirname(file)).mode&0o077)!==0)fail('CHECKPOINT_DIRECTORY_PERMISSIONS');}
function fileCheck(file){const st=fs.lstatSync(file);if(!st.isFile()||fs.realpathSync(file)!==file||(process.platform!=='win32'&&(st.mode&0o077)!==0))fail('CHECKPOINT_STORAGE_PATH');}
function openStore(config,{initialize=false}={}){
 const {file}=config,k=keys(config);validPath(file);
 if(initialize){for(const suffix of ['','-wal','-shm','-journal'])if(fs.existsSync(file+suffix))fail('CHECKPOINT_ALREADY_EXISTS');const fd=fs.openSync(file,'wx',0o600);fs.closeSync(fd);}else fileCheck(file);
 for(const suffix of ['-wal','-shm','-journal'])if(fs.existsSync(file+suffix))fileCheck(file+suffix);
 const db=new DatabaseSync(file);let closed=false;
 try{
 db.exec('PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');
 if(initialize){db.exec('BEGIN IMMEDIATE; CREATE TABLE meta (id INTEGER PRIMARY KEY CHECK(id=1), binding TEXT NOT NULL); CREATE TABLE heads (subject TEXT PRIMARY KEY, count INTEGER NOT NULL CHECK(count BETWEEN 1 AND 2147483647), hash TEXT NOT NULL); CREATE TABLE nonces (nonce TEXT PRIMARY KEY, request_hash TEXT NOT NULL, issued_at INTEGER NOT NULL); CREATE TABLE advances (subject TEXT NOT NULL, count INTEGER NOT NULL, previous_hash TEXT, hash TEXT NOT NULL, request_hash TEXT NOT NULL, response_json TEXT NOT NULL, PRIMARY KEY(subject,count));');db.prepare('INSERT INTO meta VALUES(1,?)').run(k.binding);db.exec('COMMIT;');}
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('SELECT binding FROM meta WHERE id=1').get()?.binding!==k.binding)fail('CHECKPOINT_STORE_BINDING');
 const journal=db.prepare('PRAGMA journal_mode=WAL').get().journal_mode;if(journal!=='wal')fail('CHECKPOINT_JOURNAL');
 const lookup=db.prepare('SELECT count,hash FROM heads WHERE subject=?'),seen=db.prepare('SELECT 1 FROM nonces WHERE nonce=?'),record=db.prepare('INSERT INTO nonces VALUES(?,?,?)'),write=db.prepare('INSERT INTO heads(subject,count,hash) VALUES(?,?,?) ON CONFLICT(subject) DO UPDATE SET count=excluded.count,hash=excluded.hash'),history=db.prepare('INSERT INTO advances VALUES(?,?,?,?,?,?)');
 function execute(envelope,now=Date.now()){
 if(closed)fail('CHECKPOINT_UNAVAILABLE');const p=envelope?.payload,r=p?.request;
 if(!fields(envelope,'payload,signature')||!fields(p,'format,issuedAt,request')||p.format!=='NOACARE_CHECKPOINT_AUTH_REQUEST_V1'||!Number.isSafeInteger(p.issuedAt)||Math.abs(now-p.issuedAt)>30000||!sig.test(envelope.signature??'')||!crypto.verify(null,Buffer.from(JSON.stringify(p)),k.client,Buffer.from(envelope.signature,'base64')))fail('CHECKPOINT_AUTH');
 if(!fields(r,'format,operation,subject,previous,next,deploymentSha256,nonce')||r.format!=='NOACARE_CHECKPOINT_REQUEST_V1'||r.deploymentSha256!==k.deploymentSha256||!hex.test(r.nonce??''))fail('CHECKPOINT_REQUEST');
 // Reuse the exact existing protocol validation, including head shape and count sequencing.
 makeRequest(r);
 db.exec('BEGIN IMMEDIATE');try{
 if(seen.get(r.nonce))fail('CHECKPOINT_REPLAY');record.run(r.nonce,sha(JSON.stringify(r)),p.issuedAt);
 const row=lookup.get(r.subject);let head=row?{count:row.count,hash:row.hash}:null;
 if(head&&(!Number.isSafeInteger(head.count)||head.count<1||!hex.test(head.hash)))fail('CHECKPOINT_HEAD_INVALID');
 let status='OK';if(r.operation==='advance'){
 const matches=head===null?r.previous===null:r.previous!==null&&head.count===r.previous.count&&head.hash===r.previous.hash;
 if(!matches)status='CONFLICT';else{write.run(r.subject,r.next.count,r.next.hash);head={count:r.next.count,hash:r.next.hash};}}
 const payload={format:'NOACARE_CHECKPOINT_RESPONSE_V1',requestSha256:sha(JSON.stringify(r)),issuedAt:now,head,status};
 const response={payload,signature:crypto.sign(null,Buffer.from(JSON.stringify(payload)),k.signer).toString('base64')};
 if(r.operation==='advance'&&status==='OK')history.run(r.subject,r.next.count,r.previous?.hash??null,r.next.hash,payload.requestSha256,JSON.stringify(response));
 db.exec('COMMIT');return response;
 }catch(e){try{db.exec('ROLLBACK')}catch{closed=true;try{db.close()}catch{}}throw e;}
 }
 return Object.freeze({execute,close(){if(!closed){closed=true;db.close();}}});
 }catch(e){db.close();throw e;}
}
function handler(store){return async(req,res)=>{
 const reply=(status,value)=>{if(res.destroyed)return;res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
 if(req.method!=='POST'||req.url!=='/v1/checkpoint'||req.headers['content-type']!=='application/json')return reply(404,{error:'NOT_FOUND'});
 try{let size=0;const parts=[];for await(const chunk of req){size+=chunk.length;if(size>8192){req.destroy();return;}parts.push(chunk);}const body=JSON.parse(Buffer.concat(parts).toString('utf8'));reply(200,store.execute(body));}catch(e){const code=['CHECKPOINT_AUTH','CHECKPOINT_REQUEST','CHECKPOINT_REPLAY'].includes(e.message)?e.message:'CHECKPOINT_UNAVAILABLE';reply(code==='CHECKPOINT_UNAVAILABLE'?503:403,{error:code});}
 };}
function readKey(file,{privateKey=false,max=65536}={}){if(typeof file!=='string'||!path.isAbsolute(file))fail('CHECKPOINT_KEY_PATH');const st=fs.lstatSync(file);if(!st.isFile()||fs.realpathSync(file)!==file||st.size<1||st.size>max||(privateKey&&process.platform!=='win32'&&(st.mode&0o077)!==0))fail('CHECKPOINT_KEY_FILE');return fs.readFileSync(file);}
function configuration(env){return {file:env.NOACARE_CHECKPOINT_DB,servicePrivatePem:readKey(env.NOACARE_CHECKPOINT_SIGNING_KEY,{privateKey:true}),serviceKeyPin:env.NOACARE_CHECKPOINT_SIGNING_KEY_PIN,clientPublicPem:readKey(env.NOACARE_CHECKPOINT_CLIENT_PUBLIC_KEY),clientKeyPin:env.NOACARE_CHECKPOINT_CLIENT_KEY_PIN,deploymentSha256:env.NOACARE_CHECKPOINT_DEPLOYMENT_SHA256};}
function start(env=process.env){if(process.version!=='v24.24.0'||env.NODE_ENV!=='production')fail('CHECKPOINT_RUNTIME');const port=Number(env.NOACARE_CHECKPOINT_PORT);if(!Number.isInteger(port)||port<1024||port>65535)fail('CHECKPOINT_PORT');const tls={key:readKey(env.NOACARE_CHECKPOINT_TLS_KEY,{privateKey:true}),cert:readKey(env.NOACARE_CHECKPOINT_TLS_CERT),minVersion:'TLSv1.2',requestTimeout:10000,headersTimeout:5000,maxHeaderSize:8192};const store=openStore(configuration(env));let server;try{server=https.createServer(tls,handler(store));server.maxConnections=64;server.setTimeout(10000,s=>s.destroy());server.once('error',()=>{store.close();console.error('CHECKPOINT_LISTENER_FAILED');process.exitCode=1});server.listen(port,'0.0.0.0',()=>console.log('CHECKPOINT_HTTPS_LISTENING'));return {server,close(){server.close(()=>store.close());server.closeAllConnections();}};}catch(e){store.close();throw e;}}
if(require.main===module){try{if(process.argv[2]==='initialize'&&process.argv.length===3){if(process.version!=='v24.24.0'||process.env.NODE_ENV!=='production')fail('CHECKPOINT_RUNTIME');const s=openStore(configuration(process.env),{initialize:true});s.close();console.log('CHECKPOINT_STORE_INITIALIZED');}else if(process.argv[2]==='serve'&&process.argv.length===3){const s=start();for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>s.close());}else fail('CHECKPOINT_MODE');}catch{console.error('CHECKPOINT_STARTUP_REFUSED');process.exitCode=1;}}
module.exports={openStore,handler};
