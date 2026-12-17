'use strict';
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const execute=promisify(execFile);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function shell(js){await execute('mongosh',['--norc','--quiet','--host','127.0.0.1','--port','37018','--eval',js],{timeout:10000,maxBuffer:65536});}
async function waitFor(fn,label,{attempts=60,delay=1000,pause=sleep}={}){for(let i=0;i<attempts;i++){try{if(await fn())return;}catch{}if(i+1<attempts)await pause(delay);}throw Error(label);}
async function bootstrapReplica(name,{run=shell,wait=waitFor}={}){
 if(!/^nc_[a-f0-9]{32}$/.test(name))throw Error('INVALID_REPLICA_NAME');
 await wait(async()=>{await run('if(db.adminCommand({ping:1}).ok!==1)quit(1)');return true;},'MONGOSH_PING_TIMEOUT');
 const config=JSON.stringify({_id:name,members:[{_id:0,host:'127.0.0.1:37018'}]});
 await run(`if(rs.initiate(${config}).ok!==1)quit(1)`);
 await wait(async()=>{await run(`const h=db.adminCommand({hello:1});if(h.setName!==${JSON.stringify(name)}||h.isWritablePrimary!==true)quit(1)`);return true;},'REPLICA_PRIMARY_TIMEOUT');
}
module.exports={bootstrapReplica,waitFor};
