'use strict';
const TARGET='noacare_mongo_production_rehearsal';
function fictional(r){return r?.country==='India'&&/^[a-z0-9._-]+@example\.invalid$/.test(r.professional_email??'')&&/^synthetic-[a-z0-9._-]+$/.test(r.username??'')&&/^SYNTH-[A-Z0-9-]+$/.test(r.registration_number??'');}
function requireScope(env){
 if(env.NODE_ENV!=='test'||env.NOACARE_MONGO_REHEARSAL!=='true'||env.NOACARE_PRODUCTION_HTTP_REHEARSAL!=='true'||env.NOACARE_DEPLOYMENT_SCOPE!=='india-only'||env.NOACARE_TEST_MODE!=='true'||env.NOACARE_PILOT_MODE!=='false'||env.DATABASE_URL||env.RENDER||env.NOACARE_MONGO_CLOUD_STAGING==='true'||env.FRONTEND_URLS||typeof env.JWT_SECRET!=='string'||Buffer.byteLength(env.JWT_SECRET)<48)throw Error('ISOLATED_HTTP_REHEARSAL_REQUIRED');
 const u=new URL(env.FRONTEND_URL);if(u.origin!==env.FRONTEND_URL||!['http:','https:'].includes(u.protocol)||!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw Error('LOCAL_ORIGIN_REQUIRED');
}
module.exports={TARGET,fictional,requireScope};
