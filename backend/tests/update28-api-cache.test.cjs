"use strict";
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const middleware=require('../security/apiNoStore');
test('Update28: no-store is set before continuing the request',()=>{
  const headers={};let continued=0;
  middleware({}, {setHeader:(k,v)=>{headers[k]=v;}},()=>{assert.equal(headers['Cache-Control'],'no-store');continued++;});
  assert.equal(continued,1);
});
test('Update28: real loopback HTTP responses retain no-store for success and errors',async()=>{
  const server=http.createServer((req,res)=>middleware(req,res,()=>{res.statusCode=Number(req.url.slice(1));res.end('synthetic');}));
  await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
  try{for(const status of [200,401,403,404,429,500]){const response=await fetch(`http://127.0.0.1:${server.address().port}/${status}`);assert.equal(response.status,status);assert.equal(response.headers.get('cache-control'),'no-store');await response.text();}}
  finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test('Update28: actual server registers API middleware before CORS, parsers and routes',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
  const marker='app.use("/api", require("./security/apiNoStore"));';
  assert.ok(source.includes(marker));
  for(const later of ['app.use(cors(', 'app.use(express.json(', 'app.use("/api/auth"','app.use("/api/patients"'])assert.ok(source.indexOf(later)>source.indexOf(marker));
});
