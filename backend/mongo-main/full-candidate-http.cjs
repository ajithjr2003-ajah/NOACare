'use strict';
// Production-shaped HTTP composition, fictional local rehearsal only. No listener, connector or schema apply.
const {assertCandidate}=require('./main-candidate-scope.cjs');
const {buildMainAccountCandidate}=require('./main-account-candidate.cjs');
const {buildMainDraftCandidate}=require('./main-draft-candidate.cjs');
const {buildMainHistoryCandidate}=require('./main-history-candidate.cjs');
const {createFullPatientCandidateRoutes}=require('./full-candidate-patient-routes.cjs');
const cookies=require('../security/sessionCookies'),csrf=require('../security/csrfProtection');
const {isOriginAllowed}=require('../security/corsPolicy'),{logSafeError}=require('../security/safeLogger');
const {id,version}=require('../mongo-rehearsal/repository.cjs');
function createFullCandidate({db,client,adminIds,env=process.env,express,cors,helmet,jwt,passwords,rateLimit,syntheticLedger=false,checkpointStore,rxNormFixtureFetch,legacyFixtureEnabled=false}={}){
 assertCandidate(db,client,env);if(legacyFixtureEnabled||(!syntheticLedger&&checkpointStore))throw Error('CANDIDATE_EXTERNAL_FEATURE_LOCKED');
 if(rxNormFixtureFetch!==undefined&&(env.NOACARE_RXNORM_FIXTURE_TEST!=='true'||typeof rxNormFixtureFetch!=='function'))throw Error('RXNORM_FIXTURE_SCOPE_REQUIRED');
 // Resolve dependencies only after target guard. Tests can inject route harnesses.
 express??=require('express');cors??=require('cors');helmet??=require('helmet');jwt??=require('jsonwebtoken');passwords??=require('bcryptjs');rateLimit??=require('express-rate-limit');
 const repository=buildMainAccountCandidate(db,client,{env,adminIds,passwords,recoverySecret:env.JWT_SECRET});
 const draft=buildMainDraftCandidate(db,client,{env}),history=buildMainHistoryCandidate(db,client,{env});
 const app=express();app.disable('x-powered-by');app.set('trust proxy',false);
 const strict=csrf.createCsrfProtection({env}),sn=cookies.getSessionCookieName(env),cn=cookies.getCsrfCookieName(env),secret=env.JWT_SECRET;
 const fail=(res,status,code)=>res.status(status).json({success:false,code,message:'Request could not be accepted.'});
 function wrap(fn){return async(req,res)=>{try{return await fn(req,res)}catch(e){const c=e?.code??e?.message;const map={INVALID_REGISTRATION:400,FICTIONAL_IDENTITY_REQUIRED:400,INVALID_CREDENTIALS:401,ACCOUNT_DENIED:403,ADMIN_REQUIRED:403,ACCOUNT_NOT_VERIFIABLE:409,ACCOUNT_CONFLICT:409,DUPLICATE_ACCOUNT:409,INVALID_DECISION:400,INVALID_REVIEW_REASON:400,INVALID_ID:400,INVALID_VERSION:400,INVALID_PAGINATION:400,INVALID_RECOVERY_REQUEST:400,INVALID_RECOVERY:400,RECOVERY_DISABLED:503};if(c===11000)return fail(res,409,'DUPLICATE_ACCOUNT');if(Object.hasOwn(map,c))return fail(res,map[c],c);logSafeError('PRODUCTION HTTP REHEARSAL ERROR',e);return fail(res,503,'SERVICE_UNAVAILABLE');}};}
 const limit=(n,key)=>rateLimit({windowMs:900000,limit:n,standardHeaders:true,legacyHeaders:false,...(key?{keyGenerator:key}:{})});
 const read=limit(60),loginLimit=limit(10),registerLimit=limit(5),adminRead=limit(60,r=>`admin:${r.user.id}`),adminWrite=limit(20,r=>`admin:${r.user.id}`);
 const opts={issuer:'NOACare-Main-Backend-Candidate',audience:'NOACare-Main-Candidate-API',algorithms:['HS256']};
 async function authenticate(req,res,next){const token=cookies.getRequestCookie(req,sn);if(!token)return fail(res,401,'AUTH_REQUIRED');let actor;try{const d=jwt.verify(token,secret,opts);if(typeof d.sub!=='string')throw Error('INVALID_ID');actor={id:id(d.sub),tokenVersion:version(d.tokenVersion)};}catch{return fail(res,401,'INVALID_SESSION');}try{const r=await repository.session(actor);req.user={...actor,role:r.user.professional_role,isAdministrator:r.isAdministrator};return next();}catch(e){if(['ACCOUNT_DENIED','INVALID_ID','INVALID_VERSION'].includes(e?.message))return fail(res,401,'INVALID_SESSION');logSafeError('REHEARSAL SESSION ERROR',e);return fail(res,503,'SERVICE_UNAVAILABLE');}}
 const admin=(req,res,next)=>req.user?.isAdministrator===true?next():fail(res,403,'ADMIN_REQUIRED');
 const clear=res=>{res.clearCookie(sn,cookies.getSessionCookieClearOptions(env));res.clearCookie(cn,cookies.getCsrfCookieClearOptions(env));};
 app.use(helmet());app.use('/api',require('../security/apiNoStore'));
 app.use((req,res,next)=>{const host=req.headers.host;try{if(!['localhost','127.0.0.1','[::1]'].includes(new URL('http://'+host).hostname))return fail(res,403,'LOCAL_HOST_REQUIRED');}catch{return fail(res,403,'LOCAL_HOST_REQUIRED');}return next();});
 app.use(cors({origin(o,cb){if(isOriginAllowed(o,env))return cb(null,true);const e=Error('ORIGIN_DENIED');e.status=403;return cb(e);},credentials:true,methods:['GET','POST','PATCH','OPTIONS'],allowedHeaders:['Content-Type','X-CSRF-Token']}));
 app.use(express.json({limit:'1mb'}));
 app.get('/api/auth/pilot-info',read,(req,res)=>res.json({enabled:false,syntheticOnly:true,clinicalRelease:'NOT_AUTHORIZED'}));
 app.get('/api/auth/csrf',read,wrap((req,res)=>{const old=cookies.getRequestCookie(req,cn),t=csrf.safeTokenMatch(old,old)?old:csrf.createCsrfToken();res.cookie(cn,t,cookies.getCsrfCookieOptions(env));return res.json({success:true,authRevision:96,feedbackRevision:97,csrfToken:t});}));
 app.post('/api/auth/register',registerLimit,strict,wrap(async(req,res)=>res.status(201).json({success:true,message:'Registration received; pending professional verification.',user:await repository.register(req.body)})));
 app.post('/api/auth/login',loginLimit,strict,wrap(async(req,res)=>{const {username,password,remember}=req.body??{},r=await repository.login(username,password),current=await repository.session({id:r.user.id,tokenVersion:r.tokenVersion});const token=jwt.sign({tokenVersion:r.tokenVersion},secret,{subject:r.user.id,issuer:opts.issuer,audience:opts.audience,algorithm:'HS256',expiresIn:'8h'}),t=csrf.createCsrfToken();res.cookie(sn,token,cookies.getLoginSessionCookieOptions(remember,current.isAdministrator,env));res.cookie(cn,t,cookies.getCsrfCookieOptions(env));return res.json({success:true,message:'Account signed in.',user:r.user,csrfToken:t});}));
 app.get('/api/auth/session',authenticate,wrap(async(req,res)=>res.json({success:true,user:(await repository.session(req.user)).user})));
 app.post('/api/auth/logout',authenticate,strict,wrap(async(req,res)=>{await repository.logout(req.user);clear(res);return res.json({success:true});}));
 app.get('/api/admin/access',authenticate,(req,res)=>res.json({success:true,isAdministrator:req.user.isAdministrator}));
 app.get('/api/admin/accounts/pending',authenticate,admin,adminRead,wrap(async(req,res)=>{const q=req.query??{};const parse=(v,d)=>v===undefined?d:typeof v==='string'&&/^\d{1,5}$/.test(v)?Number(v):NaN;return res.json({success:true,...await repository.listPending(req.user,{limit:parse(q.limit,50),offset:parse(q.offset,0)})});}));
 app.post('/api/admin/accounts/:accountId/decision',authenticate,admin,strict,adminWrite,wrap(async(req,res)=>res.json({success:true,account:await repository.verifyAccount(req.user,req.params.accountId,req.body),decision:req.body.decision.trim().toLowerCase()})));
 const legacy=require('./integrated-legacy.cjs').buildIntegratedLegacy({db,client,env});
 app.get('/api/patients/:patientId/legacy-history',authenticate,read,wrap(async(req,res)=>{try{return res.json(await legacy.read(req.user,req.params.patientId));}catch(e){const code=e.message;return fail(res,code==='NOT_FOUND'?404:code==='ACCOUNT_DENIED'?401:code==='INVALID_ID'||code==='INVALID_VERSION'?400:503,'LEGACY_HISTORY_UNAVAILABLE');}}));
 const signedApi=syntheticLedger?require('./full-candidate-signed.cjs').buildCandidateSignedApi({db,client,env,syntheticLedger,checkpointStore}):undefined;
 app.use('/api/patients',createFullPatientCandidateRoutes({draft,history,authenticate,env,express,rateLimit,signedApi}));
 const locked=(req,res)=>fail(res,503,'MIGRATION_FEATURE_LOCKED');
 app.post('/api/admin/accounts/:accountId/recovery-code',authenticate,admin,strict,adminWrite,wrap(async(req,res)=>res.json({success:true,...await repository.issueRecovery(req.user,req.params.accountId,req.body)})));
 app.post('/api/auth/reset-password',loginLimit,strict,wrap(async(req,res)=>{await repository.resetPassword(req.body);clear(res);return res.json({success:true,message:'Password updated. Sign in again.'});}));
 {
  app.post('/api/admin/accounts/:accountId/held-recovery-code',authenticate,admin,strict,adminWrite,wrap(async(req,res)=>res.json({success:true,...await repository.issueHeldRecovery(req.user,req.params.accountId,req.body)})));
  app.post('/api/auth/reset-held-password',loginLimit,strict,wrap(async(req,res)=>{await repository.resetHeldPassword(req.body);clear(res);return res.json({success:true,message:'Password reset. Account remains pending professional verification.'});}));
 }
 if(rxNormFixtureFetch!==undefined)app.use('/api/drugs',require('../routes/drugSearchFactory.cjs').createDrugSearchRouter({express,rateLimit,authMiddleware:authenticate,fetchRxNormRequest:require('./guarded-rxnorm-transport.cjs').createTransport(rxNormFixtureFetch)}));
 else for(const p of ['/api/drugs/search','/api/drugs/:rxcui/details','/api/drugs/:rxcui/product-details'])app.get(p,authenticate,locked);
 app.post('/api/pilot/feedback',authenticate,strict,locked);
 app.get('/healthz',(req,res)=>res.json({status:'ok',scope:'isolated-main-backend-candidate',clinicalRelease:'NOT_AUTHORIZED'}));
 app.use((req,res)=>fail(res,404,'NOT_FOUND'));
 app.use((e,req,res,next)=>{if(res.headersSent)return next(e);logSafeError('REHEARSAL HTTP ERROR',e);return fail(res,[400,403,413].includes(e.status)?e.status:500,'REQUEST_FAILED');});
 return app;
}
module.exports={createFullCandidate};
