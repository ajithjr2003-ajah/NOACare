'use strict';
const fs=require('node:fs'),path=require('node:path');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff'};
function compose({dist,port,api}){
 if(!Number.isInteger(port)||port<1024||port>65535||typeof api!=='function')throw Error('LOCAL_RUNTIME_CONFIGURATION_REQUIRED');
 const root=fs.realpathSync(dist);const files=new Map();
 function add(dir,rel=''){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,ent.name),r=rel+ent.name;if(ent.isSymbolicLink())throw Error('BUILD_SYMLINK_REFUSED');if(ent.isDirectory())add(f,r+'/');else if(ent.isFile()&&TYPES[path.extname(r)])files.set('/'+r,f);}}
 add(root);if(!files.has('/index.html'))throw Error('BUILD_INDEX_REQUIRED');
 return (req,res)=>{res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');const host='127.0.0.1:'+port;if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host){res.writeHead(403);return res.end('Forbidden');}const raw=req.url.split('?')[0];if(raw==='/healthz'||raw==='/api'||raw.startsWith('/api/'))return api(req,res);if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}const f=files.get(raw==='/'?'/index.html':raw);if(!f){res.writeHead(404);return res.end('Not found');}res.setHeader('Content-Type',TYPES[path.extname(f)]);res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'");if(req.method==='HEAD')return res.end();const stream=fs.createReadStream(f);stream.on('error',()=>res.destroy());stream.pipe(res);};
}
module.exports={compose};
