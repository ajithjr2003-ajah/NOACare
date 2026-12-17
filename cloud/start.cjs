'use strict';
// Cloud invitation-only synthetic browser preview. No Atlas or PostgreSQL connections.
// The unchanged rehearsal is a loopback-only component behind a distinct HTTPS gateway.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{createRequire}=require('node:module'),{randomBytes}=require('node:crypto');
const {createGateway}=require('./cloud-gateway.cjs');
const {bootstrapReplica}=require('./startup-bootstrap.cjs');
const req=createRequire(path.resolve(__dirname,'../backend/package.json'));
const {MongoClient}=req('mongodb'),{buildPlan}=req('./mongo-main/main-initialization-plan.cjs'),{TARGET}=req('./mongo-main/rehearsal-scope.cjs');
const {registration:normalize}=req('./mongo-main/production-account-policy.cjs'),{registration,env}=req('./mongo-main/http-fixture.cjs');
const {createProductionHttpRehearsal}=req('./mongo-main/production-http.cjs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const listen=(s,p,h)=>new Promise((resolve,reject)=>{s.once('error',reject);s.listen(p,h,()=>resolve(s));});
let server,backend,mongo,client,dir,closing=false,stage='configuration';
function mark(value){stage=value;console.log('CLOUD STARTUP STAGE:',stage);}
async function cleanup(){if(closing)return;closing=true;for(const s of [server,backend])if(s){s.closeAllConnections();await new Promise(r=>s.close(r));}await client?.close();if(mongo&&mongo.exitCode===null){mongo.kill('SIGTERM');await Promise.race([new Promise(r=>mongo.once('exit',r)),sleep(4000)]);if(mongo.exitCode===null)mongo.kill('SIGKILL');}if(dir)fs.rmSync(dir,{recursive:true,force:true});}
async function main(){
 if(process.env.NOACARE_CLOUD_PREVIEW!=='SYNTHETIC_ONLY'||process.env.DATABASE_URL||process.env.MONGODB_URI||process.env.NOACARE_MONGO_URI)throw Error('CLOUD_PREVIEW_REQUIRES_NO_EXTERNAL_DATABASE');
 const publicOrigin=process.env.RENDER_EXTERNAL_URL||process.env.PREVIEW_PUBLIC_ORIGIN, accessCode=process.env.PREVIEW_ACCESS_CODE,doctorPassword=process.env.PREVIEW_DOCTOR_PASSWORD,adminPassword=process.env.PREVIEW_ADMIN_PASSWORD;
 for(const secret of [accessCode,doctorPassword,adminPassword])assert.match(secret??'',/^[a-zA-Z0-9_]{32,64}$/);assert.equal(new Set([accessCode,doctorPassword,adminPassword]).size,3);
 const url=new URL(publicOrigin);assert.equal(url.origin,publicOrigin);assert.match(url.hostname,/^[-a-z0-9]+\.onrender\.com$/);assert.equal(url.protocol,'https:');
 const port=Number(process.env.PORT||10000);assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535&&port!==37018);
 mark('temporary database startup');
 dir=fs.mkdtempSync(path.join(os.tmpdir(),'nc-cloud-'));const name='nc_'+randomBytes(16).toString('hex');
 mongo=spawn('mongod',['--dbpath',dir,'--bind_ip','127.0.0.1','--port','37018','--replSet',name,'--wiredTigerCacheSizeGB','0.25','--quiet'],{stdio:['ignore','inherit','inherit']});mongo.on('error',e=>{console.error('MongoDB process error:',e.code||e.name);process.exitCode=1;});mongo.on('exit',()=>{if(!closing){console.error('Synthetic database stopped');cleanup().finally(()=>process.exit(1));}});
 mark('replica initialization');await bootstrapReplica(name);
 mark('driver primary connection');client=new MongoClient('mongodb://127.0.0.1:37018/?directConnection=true&replicaSet='+name,{serverSelectionTimeoutMS:15000});await client.connect();const hello=await client.db('admin').command({hello:1});assert.equal(hello.setName,name);assert.equal(hello.isWritablePrimary,true);
 mark('schema initialization');
 assert.equal(TARGET,'noacare_mongo_production_rehearsal');const db=client.db(TARGET);assert.equal((await db.listCollections().toArray()).length,0);const plan=buildPlan();assert.equal(plan.schemaSha256,'2311c36bcd6a2ddac1958f7bc20b55cb7b257e82d67d55bcb425c098bbcd4ec0');const [ddl,idx,seed]=plan.phases;for(const c of [...ddl.commands,...idx.commands])await db.command(c);
 mark('fictional account seed');
 const hashes=await Promise.all([adminPassword,doctorPassword].map(p=>req('bcryptjs').hash(p,12)));const session=client.startSession();try{await session.withTransaction(async()=>{await db.collection(seed.collection).insertMany(seed.documents,{session});for(const [i,suffix] of ['admin','doctor'].entries())await db.collection('healthcare_professionals').insertOne({...normalize(registration(suffix)),id:String(i+1),account_status:'active',password_hash:hashes[i],created_at:new Date(0)},{session});assert.equal((await db.collection(seed.collection).updateOne({_id:'healthcare_professionals',last_id:'0'},{$set:{last_id:'2'}},{session})).matchedCount,1);},{writeConcern:{w:'majority'}});}finally{await session.endSession();}
 // No production flags, external RxNorm transport, clinical signing keys or clinical release enabled.
 mark('loopback application startup');
 const e=env();const app=createProductionHttpRehearsal({db,client,env:e,adminIds:['1'],syntheticLedger:false});backend=await listen(require('node:http').createServer(app),0,'127.0.0.1');
 assert.equal((await fetch('http://127.0.0.1:'+backend.address().port+'/healthz')).status,200);
 mark('HTTPS gateway startup');
 server=createGateway({publicOrigin,upstreamPort:backend.address().port,frontendOrigin:e.FRONTEND_URL,dist:path.resolve(__dirname,'../frontend/dist'),accessCode});await listen(server,port,'0.0.0.0');console.log('INDIA SYNTHETIC PREVIEW READY; NOT FOR PATIENT CARE; NO EXTERNAL DATABASE');
}
process.once('SIGTERM',()=>cleanup().then(()=>process.exit(0),()=>process.exit(1)));process.once('SIGINT',()=>cleanup().then(()=>process.exit(0),()=>process.exit(1)));main().catch(async e=>{console.error('Cloud preview startup failed at:',stage,'type:',e.name,'code:',typeof e.code==='number'||/^[A-Z0-9_]+$/.test(e.code||'')?e.code:'UNCLASSIFIED');await cleanup();process.exitCode=1;});
