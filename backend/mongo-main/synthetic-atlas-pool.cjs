'use strict';
// Separate synthetic Atlas connection adapter. Never accepts the production cluster.
const HOST='noacare-synthetic.lcnkgpe.mongodb.net';
const DB='noacare_synthetic_validation';
function validateUri(uri){
 if(typeof uri!=='string'||/[\r\n\t]/.test(uri))throw Error('SYNTHETIC_ATLAS_URI_REQUIRED');
 let u;try{u=new URL(uri)}catch{throw Error('SYNTHETIC_ATLAS_URI_REQUIRED')}
 if(u.protocol!=='mongodb+srv:'||u.hostname!==HOST||u.port||u.pathname!=='/'+DB||u.username!=='noacare_synthetic_app'||!u.password||u.hash)throw Error('EXACT_SYNTHETIC_TARGET_REQUIRED');
 const expected={retrywrites:'true',w:'majority',authsource:'admin',tls:'true'};const seen=new Set();
 for(const [name,value] of u.searchParams){const k=name.toLowerCase();if(!Object.hasOwn(expected,k)||seen.has(k)||value!==expected[k])throw Error('UNSAFE_SYNTHETIC_URI_OPTION');seen.add(k);}
 if(!Object.keys(expected).every(k=>seen.has(k)))throw Error('REQUIRED_SYNTHETIC_URI_OPTIONS');
 return uri;
}
function createPool({MongoClient,uri}){
 validateUri(uri);if(typeof MongoClient!=='function')throw Error('NATIVE_DRIVER_REQUIRED');
 let client,db,pending,closing;
 async function connect(){
  if(closing)throw Error('POOL_CLOSING');
  if(db)return db;if(pending)return pending;
  const c=new MongoClient(uri,{tls:true,maxPoolSize:10,minPoolSize:0,serverSelectionTimeoutMS:10000,connectTimeoutMS:10000,waitQueueTimeoutMS:10000});
  client=c;
  pending=(async()=>{try{await c.connect();const candidate=c.db(DB);const ping=await candidate.command({ping:1});if(ping.ok!==1)throw Error('PING_FAILED');const h=await candidate.command({hello:1});if(!h.setName||!Number.isFinite(h.logicalSessionTimeoutMinutes))throw Error('TRANSACTION_TOPOLOGY_REQUIRED');db=candidate;return db;}catch(e){try{await c.close()}finally{client=undefined;db=undefined}throw e;}finally{pending=undefined;}})();
  return pending;
 }
 function getDb(){if(!db||closing)throw Error('POOL_NOT_READY');return db;}
 async function health(){return (await getDb().command({ping:1})).ok===1;}
 async function close(){if(closing)return closing;closing=(async()=>{try{await pending;}catch{}try{await client?.close()}finally{client=undefined;db=undefined;}})();try{await closing}finally{closing=undefined;}}
 return {connect,getDb,health,close};
}
module.exports={HOST,DB,validateUri,createPool};
