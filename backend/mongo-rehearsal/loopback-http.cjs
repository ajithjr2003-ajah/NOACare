'use strict';
// Integration-test transport only. Native HTTP preserves the explicit Host header.
const http = require('node:http');
function loopbackRequest(base, path, {method='GET', headers={}, body}={}) {
  const url = new URL(base);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password || url.pathname !== '/' || url.search || url.hash || typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || /[\r\n]/.test(path)) throw Error('LOOPBACK_TEST_TARGET_REQUIRED');
  return new Promise((resolve,reject)=>{
    const payload=body===undefined?undefined:JSON.stringify(body);
    const req=http.request({hostname:'127.0.0.1',port:Number(url.port),path,method,headers:{...headers,...(payload!==undefined?{'Content-Length':Buffer.byteLength(payload)}:{})}},res=>{
      const chunks=[];
      res.on('data',chunk=>chunks.push(chunk));res.on('error',reject);
      res.on('end',()=>{const text=Buffer.concat(chunks).toString('utf8');resolve({status:res.statusCode,headers:{get:name=>res.headers[name.toLowerCase()]??null,getSetCookie:()=>res.headers['set-cookie']??[]},json:async()=>JSON.parse(text),text:async()=>text});});
    });
    req.setTimeout(5000,()=>req.destroy(Error('LOOPBACK_TEST_TIMEOUT')));req.on('error',reject);req.end(payload);
  });
}
module.exports={loopbackRequest};
