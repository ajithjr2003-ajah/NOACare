'use strict';
const t=require('node:test'),a=require('node:assert/strict');
const {runtimeUri,evaluateRuntimeIdentity,inspectStartupAdmission}=require('./startup-admission-preflight.cjs');
const {runtimePermissions,buildPlan}=require('./main-initialization-plan.cjs');
const uri='mongodb+srv://NOACareRuntimeApp:fake%40password@noacare.coan6ou.mongodb.net/NOACare?retryWrites=true&w=majority&authSource=admin';
function response(user='NOACareRuntimeApp',privs=runtimePermissions()){return {ok:1,authInfo:{authenticatedUsers:[{user,db:'admin'}],authenticatedUserPrivileges:privs}}}
t('accept exact runtime URI with encoded password',()=>a.equal(runtimeUri(uri),uri));
t('reject migration identity, alternate cluster, database, insecure and duplicate URI options',()=>{
 for(const bad of [uri.replace('NOACareRuntimeApp','NOACare'),uri.replace('noacare.coan6ou','synthetic.coan6ou'),uri.replace('/NOACare?','/test?'),uri+'&tls=false',uri+'&authSource=admin',uri+'&tlsAllowInvalidCertificates=true',uri.replace('&w=majority',''),uri+'#bad'])a.throws(()=>runtimeUri(bad));
});
t('verify exact scoped effective privileges',()=>a.equal(evaluateRuntimeIdentity(response()).proposalMatches,true));
t('reject migration identity and unknown privileges',()=>{
 a.equal(evaluateRuntimeIdentity(response('NOACare')).verified,false);
 a.equal(evaluateRuntimeIdentity(response('NOACareRuntimeApp',[...runtimePermissions(),{resource:{anyResource:true},actions:['find']}])).proposalMatches,false);
});
t('deny missing permissions and ledger mutation',()=>{
 a.equal(evaluateRuntimeIdentity(response('NOACareRuntimeApp',runtimePermissions().slice(1))).proposalMatches,false);
 const p=runtimePermissions();p.find(x=>x.resource.collection==='assessment_authorization_events').actions.push('update');
 a.equal(evaluateRuntimeIdentity(response('NOACareRuntimeApp',p)).proposalMatches,false);
});
t('wrong target rejected before command',async()=>{let calls=0;await a.rejects(inspectStartupAdmission({databaseName:'wrong',command(){calls++;}}));a.equal(calls,0)});
t('wrong identity never enumerates metadata',async()=>{
 const calls=[];const result=await inspectStartupAdmission({databaseName:'NOACare',async command(q){calls.push(q);return response('NOACare')}});
 a.deepEqual(calls,[{connectionStatus:1,showPrivileges:true}]);a.equal(result.metadata,null);a.equal(result.startupAllowed,false);a.equal(result.writeOperations,0);
});
t('empty database metadata is held; no patient read or write',async()=>{
 const calls=[];const db={databaseName:'NOACare',async command(q){calls.push(Object.keys(q)[0]);if(q.ping)return {ok:1};if(q.hello)return {setName:'fixture',logicalSessionTimeoutMinutes:30};return response()},listCollections(){calls.push('listCollections');return {toArray:async()=>[]}}};
 const r=await inspectStartupAdmission(db);a.equal(r.role.proposalMatches,true);a.equal(r.metadata.actualCollections,0);a.equal(r.metadata.expectedCollections,buildPlan().phases[0].commands.length);a.ok(r.blockers.includes('SCHEMA_METADATA_NOT_VERIFIED'));a.equal(r.startupAllowed,false);a.deepEqual(calls,['connectionStatus','ping','hello','listCollections','connectionStatus']);a.equal(r.patientRecordsRead,0);a.equal(r.writeOperations,0);
});
t('matching schema still cannot authorize startup',async()=>{
 const plan=buildPlan(),ddl=plan.phases[0].commands,idx=plan.phases[1].commands;
 const db={databaseName:'NOACare',async command(q){if(q.ping)return {ok:1};if(q.hello)return {setName:'fixture',logicalSessionTimeoutMinutes:30};return response()},listCollections(){return {toArray:async()=>ddl.map(x=>({name:x.create,type:'collection',options:{validator:x.validator,validationLevel:x.validationLevel,validationAction:x.validationAction}}))}},collection(n){return {listIndexes(){return {toArray:async()=>[{name:'_id_',key:{_id:1}},...(idx.find(x=>x.createIndexes===n)?.indexes??[])]}}}}};
 const r=await inspectStartupAdmission(db);a.equal(r.metadata.proposalMetadataMatches,true);a.equal(r.startupAllowed,false);a.equal(r.deployment,'NOT_AUTHORIZED');a.ok(r.blockers.includes('INDEPENDENT_SCHEMA_AND_MIGRATION_AUTHORIZATION_NOT_VERIFIED'));
});
