'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const digest=s=>createHash('sha256').update(s).digest();
function checkCloud(env){
 if(env.NODE_ENV!=='production'||env.RENDER!=='true'||env.NOACARE_MONGO_CLOUD_STAGING!=='true'||env.NOACARE_MONGO_REHEARSAL!=='true'||env.NOACARE_PILOT_MODE!=='true'||env.NOACARE_DEPLOYMENT_SCOPE!=='india-only'||env.NOACARE_TEST_MODE!=='false'||env.DATABASE_URL||env.FRONTEND_URLS||env.NOACARE_MONGO_RXNORM_OPT_IN==='true'||env.NOACARE_MONGO_FEEDBACK_OPT_IN==='true'||typeof env.JWT_SECRET!=='string'||Buffer.byteLength(env.JWT_SECRET)<48||typeof env.NOACARE_PREVIEW_PASSWORD!=='string'||Buffer.byteLength(env.NOACARE_PREVIEW_PASSWORD)<32||env.NOACARE_PREVIEW_PASSWORD===env.JWT_SECRET)throw Error('CLOUD_SYNTHETIC_SCOPE_REQUIRED');
 const u=new URL(env.FRONTEND_URL);if(u.origin!==env.FRONTEND_URL||u.protocol!=='https:'||!/^[-a-z0-9]+\.onrender\.com$/.test(u.hostname)||env.RENDER_EXTERNAL_URL!==u.origin)throw Error('EXACT_RENDER_ORIGIN_REQUIRED');
 const port=Number(env.PORT);if(!/^\d+$/.test(env.PORT)||!Number.isInteger(port)||port<1024||port>65535||[18012,18013,19099].includes(port))throw Error('INVALID_RENDER_PORT');
 return {origin:u.origin,port};
}
function gate({password,expiresAt,now=Date.now}){
 if(!Number.isSafeInteger(expiresAt)||typeof password!=='string'||Buffer.byteLength(password)<32)throw Error('INVALID_PREVIEW_GATE');
 const wanted=digest('preview:'+password);
 return (req,res,next)=>{res.set('Cache-Control','no-store');if(now()>=expiresAt)return res.status(503).json({success:false,code:'STAGING_REVIEW_EXPIRED'});const h=req.headers.authorization;let ok=false;if(typeof h==='string'&&h.length<2048&&/^Basic [A-Za-z0-9+/]+={0,2}$/.test(h)){const b=h.slice(6),decoded=Buffer.from(b,'base64');if(decoded.toString('base64')===b)ok=timingSafeEqual(digest(decoded),wanted);}
 if(!ok){res.set('WWW-Authenticate','Basic realm="NOACare synthetic preview", charset="UTF-8"');return res.status(401).json({success:false,code:'PREVIEW_ACCESS_REQUIRED'});}delete req.headers.authorization;return next();};
}
function routeScope(env,cloud){if(cloud===true){checkCloud(env);return true;}return env.NODE_ENV==='test'&&env.NOACARE_MONGO_REHEARSAL==='true'&&env.NOACARE_DEPLOYMENT_SCOPE==='india-only'&&!env.RENDER&&!env.DATABASE_URL;}
function spaRequest(req){return (req.method==='GET'||req.method==='HEAD')&&!/^\/(api|healthz)(\/|$)/i.test(req.path)&&!req.path.split('/').some(x=>x.startsWith('.')||x.includes('.'))&&typeof req.headers.accept==='string'&&req.headers.accept.includes('text/html');}
module.exports={checkCloud,gate,routeScope,spaRequest};
