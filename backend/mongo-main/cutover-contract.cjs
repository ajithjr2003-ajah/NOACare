'use strict';
// Offline route inventory. Route presence is not behavioral parity or permission to cut over.
const fs=require('node:fs'),path=require('node:path');
const {createProductionHttpRehearsal}=require('./production-http.cjs');
const {env,fixture,password}=require('./http-fixture.cjs');
const {deps}=require('./http-test-harness.cjs');
const {buildPlan}=require('./main-initialization-plan.cjs');
function originalRoutes(root=path.resolve(__dirname,'..')){
 const routes=new Set();for(const [file,prefix] of [['auth.js','/api/auth'],['patients.js','/api/patients'],['adminAccounts.js','/api/admin'],['drugSearchFactory.cjs','/api/drugs']]){
 const text=fs.readFileSync(path.join(root,'routes',file),'utf8');const add=(m,p)=>routes.add(m.toUpperCase()+' '+prefix+(p==='/'?'':p));
 for(const m of text.matchAll(/\brouter\.(get|post|patch|put|delete)\(\s*['"]([^'"]+)['"]/g))add(m[1],m[2]);
 for(const m of text.matchAll(/\brouter\.route\(\s*['"]([^'"]+)['"]\)([^;]+);/g))for(const method of m[2].matchAll(/\.(get|post|patch|put|delete)\(/g))add(method[1],m[1]);
 }return [...routes].sort();
}
function audit(){const e={...env(),NOACARE_SYNTHETIC_SIGNED_API:'true'},f=fixture('FIXTURE:'+password),app=createProductionHttpRehearsal({...f,env:e,adminIds:['1'],syntheticLedger:true,rxNormFixtureFetch:async()=>{throw Error('OFFLINE_ONLY')},...deps()});const original=originalRoutes(),actual=[...new Set(app.routes.map(r=>r.method+' '+r.path))].sort();const missing=original.filter(r=>!actual.includes(r));const plan=buildPlan();return {scope:'OFFLINE_ROUTE_INVENTORY_ONLY',originalRouteCount:original.length,matchedRouteCount:original.length-missing.length,missingRoutes:missing,extraRehearsalRoutes:actual.filter(r=>!original.includes(r)),schemaSha256:plan.schemaSha256,collections:plan.phases[0].commands.length,secondaryIndexes:plan.phases[1].commands.reduce((n,x)=>n+x.indexes.length,0),counterSeeds:plan.phases[2].documents.length,blockers:['SYNTHETIC_ONLY_REPOSITORIES','INDEPENDENT_PRODUCTION_KEY_CUSTODY_AND_CHECKPOINTS_NOT_CONFIGURED','RELEASE_SPECIFIC_SCHEMA_ADOPTION_NOT_VERIFIED','PRODUCTION_MIGRATION_AND_RESTORE_NOT_EXECUTED','CURRENT_FRONTEND_HISTORICAL_SOURCE_MISMATCH','PRODUCTION_BROWSER_ACCEPTANCE_NOT_EXECUTED'],databaseApply:'LOCKED',clinicalRelease:'NOT_AUTHORIZED',deployment:'NOT_AUTHORIZED',productionCutoverAllowed:false};}
module.exports={audit,originalRoutes};if(require.main===module)console.log(JSON.stringify(audit(),null,2));
