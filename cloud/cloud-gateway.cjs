'use strict';
// Internet-accessible invitation-only synthetic browser preview. Not a production clinical server.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{timingSafeEqual}=require('node:crypto');
const privateIp=ip=>typeof ip==='string'&&/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)&&ip.split('.').every(x=>String(Number(x))===x&&Number(x)<=255)&&((ip.startsWith('10.')||ip.startsWith('192.168.'))||(ip.startsWith('172.')&&Number(ip.split('.')[1])>=16&&Number(ip.split('.')[1])<=31));
const MIME={'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf'};
function createGateway({publicOrigin,upstreamPort,frontendOrigin,dist,accessCode}){
 const publicUrl=new URL(publicOrigin);
 if(publicUrl.protocol!=='https:'||publicUrl.origin!==publicOrigin||!/^[-a-z0-9]+\.onrender\.com$/.test(publicUrl.hostname)||!Number.isInteger(upstreamPort)||upstreamPort<1024||upstreamPort>65535||!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(frontendOrigin)||!/^\w{32,80}$/.test(accessCode))throw Error('CLOUD_SYNTHETIC_CONFIGURATION_REQUIRED');
 const root=fs.realpathSync(dist),host=publicUrl.host,origin=publicUrl.origin;
 const expected=Buffer.from('Basic '+Buffer.from('preview:'+accessCode).toString('base64'));
 const banner='<div role="alert" style="padding:12px;background:#8a2400;color:white;text-align:center;font:bold 15px system-ui">NOACare India online synthetic preview — NOT FOR PATIENT CARE. Do not enter real patient or professional data. Records are temporary.</div>';
 const index=fs.readFileSync(path.join(root,'index.html'),'utf8');if(!/<body(?:\s[^>]*)?>/i.test(index))throw Error('INVALID_FRONTEND_BUILD');
 return http.createServer((req,res)=>{
  const send=(code,msg)=>{res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8'});res.end(msg);};
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  // Health is intentionally non-sensitive and public for the hosting provider.
  if(req.url==='/healthz'&&req.method==='GET'){res.setHeader('Content-Type','application/json');res.statusCode=200;return res.end(JSON.stringify({status:'ok',scope:'INDIA_SYNTHETIC_PREVIEW',clinicalRelease:'NOT_AUTHORIZED'}));}
  if(req.headers.host!==host||req.headers['x-forwarded-proto']!=='https')return send(403,'HTTPS preview host required.');
  res.setHeader('Strict-Transport-Security','max-age=31536000');
  const supplied=Buffer.from(req.headers.authorization||'');if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){res.setHeader('WWW-Authenticate','Basic realm="NOACare India synthetic preview"');return send(401,'Preview access required.');}
  const method=req.method;if(!['GET','HEAD','POST','PATCH'].includes(method))return send(405,'Method refused.');
  let ref;try{if(req.headers.referer)ref=new URL(req.headers.referer).origin;}catch{return send(403,'Origin refused.');}
  // Allow only read-only top-level homepage navigation from external links.
  const homepageNavigation=method==='GET'&&(req.url==='/'||req.url==='/index.html')&&req.headers['sec-fetch-mode']==='navigate'&&req.headers['sec-fetch-dest']==='document'&&req.headers.origin===undefined;
  if((req.headers.origin!==undefined&&req.headers.origin!==origin)||(!homepageNavigation&&((ref&&ref!==origin)||req.headers['sec-fetch-site']==='cross-site')))return send(403,'Origin refused.');
  if(!['GET','HEAD'].includes(method)&&req.headers.origin!==origin&&ref!==origin)return send(403,'Origin required.');
  if(!req.url.startsWith('/')||req.url.startsWith('//')||/[\\\r\n]/.test(req.url))return send(400,'Invalid path.');
  let u;try{u=new URL(req.url,origin);}catch{return send(400,'Invalid path.');}if(u.origin!==origin)return send(400,'Invalid path.');
  if(u.pathname==='/api'||u.pathname.startsWith('/api/')){
   // Do not make signed clinical decisions or exports reachable in this public preview.
   if(/(?:^|\/)(authorization|export|feedback)(?:\/|$)/i.test(u.pathname))return send(403,'Clinical signing and export are disabled in this preview.');
   const headers={host:'127.0.0.1:'+upstreamPort};for(const h of ['cookie','x-csrf-token','content-type','content-length','accept'])if(req.headers[h]!==undefined)headers[h]=req.headers[h];
   if(req.headers.origin)headers.origin=frontendOrigin;if(ref)headers.referer=frontendOrigin+'/';
   const up=http.request({hostname:'127.0.0.1',port:upstreamPort,path:u.pathname+u.search,method,headers,timeout:20000},r=>{
    res.statusCode=r.statusCode;for(const h of ['content-type','set-cookie','content-disposition','retry-after'])if(r.headers[h]!==undefined)res.setHeader(h,h==='set-cookie'?r.headers[h].map(c=>/;\s*Secure(?:;|$)/i.test(c)?c:c+'; Secure'):r.headers[h]);r.pipe(res);
   });up.on('timeout',()=>up.destroy());up.on('error',()=>{if(!res.headersSent)send(502,'Synthetic preview API unavailable.');else res.destroy();});req.on('aborted',()=>up.destroy());req.pipe(up);return;
  }
  if(!['GET','HEAD'].includes(method))return send(405,'Method refused.');
  if(u.pathname==='/'||u.pathname==='/index.html'){res.setHeader('Content-Type',MIME['.html']);return res.end(method==='HEAD'?undefined:index.replace(/<body(?:\s[^>]*)?>/i,m=>m+banner));}
  let file;try{const decoded=decodeURIComponent(u.pathname);if(decoded.includes('\\')||decoded.includes('\0'))throw Error();file=fs.realpathSync(path.resolve(root,'.'+decoded));if(!file.startsWith(root+path.sep)||!fs.statSync(file).isFile()||!MIME[path.extname(file)])throw Error();}catch{return send(404,'Not found.');}
  res.setHeader('Content-Type',MIME[path.extname(file)]);if(method==='HEAD')return res.end();fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 });
}
module.exports={createGateway};
