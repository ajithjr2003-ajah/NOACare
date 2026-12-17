'use strict';
// Offline compilation only. No driver, credentials, connector, database commands or live apply.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const proposal=require('./proposed-production-schema.cjs');
const {TARGET,HOST,USER}=require('./target.cjs');
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const schemaSha256=sha(proposal);
const names=Object.keys(proposal.definitions);
const mutable=['healthcare_professionals','patients','assessments'];
const appendOnly=['assessment_amendments','account_verification_audit','noacare_workspace_audit','assessment_authorization_events','correction_authorization_events'];
// Proposal only: strict least privilege for planned repository operations, not an approved runtime role.
// No access to legacy users; migration version is read only; counters are preseeded by schema operator.
function runtimePermissions(){
 const entries=Object.fromEntries(names.map(n=>[n,['listIndexes']]));
 for(const n of mutable)entries[n].push('find','insert','update');
 for(const n of appendOnly)entries[n].push('find','insert');
 entries.migration_counters.push('find','update');entries.schema_migrations.push('find');
 return [{resource:{db:TARGET,collection:''},actions:['listCollections']},...names.map(n=>({resource:{db:TARGET,collection:n},actions:entries[n].sort()}))];
}
function roleProposal(){const grouped=new Map();for(const p of runtimePermissions())for(const a of p.actions){const action=a.replace(/([a-z])([A-Z])/g,'$1_$2').toUpperCase();if(!grouped.has(action))grouped.set(action,[]);grouped.get(action).push({db:p.resource.db,collection:p.resource.collection});}return {roleName:'NOACareRuntime',inheritedRoles:[],actions:[...grouped].map(([action,resources])=>({action,resources}))};}
// Effective privilege comparison: unknown privileges fail closed; report only counts and allowlisted identifiers.
function evaluateRuntimeRole(response){
 const expected=runtimePermissions(),required=new Set(expected.flatMap(p=>p.actions.map(a=>`${p.resource.collection}:${a}`)));
 const a=response?.authInfo,users=a?.authenticatedUsers,privs=a?.authenticatedUserPrivileges;
 const unavailable={verified:false,proposalMatches:false,missingCount:required.size,unexpectedCount:null,runtimeAuthorized:false};
 if(response?.ok!==1||!Array.isArray(users)||users.length!==1||users[0]?.user!==USER||users[0]?.db!=='admin'||!Array.isArray(privs)||!privs.length)return unavailable;
 const actual=new Set();let extra=0;
 for(const p of privs){const r=p?.resource;if(!r||!Array.isArray(p.actions)||!p.actions.length||p.actions.some(x=>typeof x!=='string'||!x))return unavailable;
  if(Object.keys(r).sort().join(',')!=='collection,db'||r.db!==TARGET||typeof r.collection!=='string'||!(r.collection===''||names.includes(r.collection))){extra+=p.actions.length;continue;}
  for(const action of p.actions)actual.add(`${r.collection}:${action}`);
 }
 const missing=[...required].filter(x=>!actual.has(x)),unexpected=[...actual].filter(x=>!required.has(x));
 return {verified:true,proposalMatches:missing.length===0&&unexpected.length===0&&extra===0,missingCount:missing.length,unexpectedCount:unexpected.length+extra,runtimeAuthorized:false};
}
function buildPlan(){
 const ddl=names.map(n=>({create:n,validator:structuredClone(proposal.definitions[n].validator),validationLevel:'strict',validationAction:'error'}));
 const indexes=names.filter(n=>proposal.definitions[n].indexes.length).map(n=>({createIndexes:n,indexes:structuredClone(proposal.definitions[n].indexes)}));
 const counters=proposal.definitions.migration_counters.validator.$jsonSchema.properties._id.enum.map(_id=>({_id,last_id:'0'}));
 if(counters.length!==5||new Set(counters.map(x=>x._id)).size!==5)throw Error('COUNTER_CONTRACT_INVALID');
 const body={format:'NOACARE_EMPTY_DATABASE_INITIALIZATION_PLAN_V1',target:{host:HOST,database:TARGET},schemaVersion:proposal.version,schemaSha256,scope:'OFFLINE_REVIEW_ONLY',databaseApply:'LOCKED',clinicalRelease:'NOT_AUTHORIZED',deployment:'NOT_AUTHORIZED',phases:[{name:'createCollections',commands:ddl},{name:'createIndexes',commands:indexes},{name:'seedCounters',documents:counters,collection:'migration_counters',requiresFreshEmptyVerifiedDatabase:true}],roleProposal:roleProposal(),requirements:['Verified schema adoption and separate authorized migration operator','Verify exact target and fresh empty database immediately before any DDL','Quiesce all application writers; prohibit legacy account import by this plan','DDL is not assumed atomic; on partial execution stop, inventory and review; never auto-drop or overwrite','Seed exactly once in a transaction with majority write concern after metadata verification','Prove backup and restore; confirm externally maintained clinical ledger checkpoints','Replace broad runtime grants, verify effective privileges, then prove real database transactions and browser acceptance']};
 return {...body,planSha256:sha(body)};
}
function verifyPlan(candidate){if(!isDeepStrictEqual(candidate,buildPlan()))throw Error('PLAN_DRIFT_OR_TAMPERING');return true;}
// Offline preflight assessment of a saved report; no claim about current remote state or authority.
function assessSavedReport(report){
 const blockers=[];if(report?.application!=='NOACare'||report.database!==TARGET||report.host!==HOST||report.proposedSchemaSha256!==schemaSha256)throw Error('REPORT_TARGET_OR_SCHEMA_MISMATCH');
 if(report.connectivity!=='PASSED'||report.replicaSet!==true)blockers.push('CONNECTIVITY_NOT_VERIFIED');
 if(report.expectedCollections!==names.length||report.actualCollections!==0||!Array.isArray(report.missingCollections)||report.missingCollections.length!==names.length||new Set(report.missingCollections).size!==names.length||names.some(n=>!report.missingCollections.includes(n))||report.unexpectedCollectionCount!==0||!Array.isArray(report.metadataDrift)||report.metadataDrift.length)blockers.push('NOT_VERIFIED_EMPTY');
 if(report.writeOperations!==0||report.patientRecordsRead!==0)blockers.push('NOT_METADATA_ONLY');
 if(report.privileges?.verified!==true||report.privileges?.authenticatedExpectedUser!==true||report.privileges?.ledgerMutationGranted!==false||report.privileges?.runtimeRoleReady!==true)blockers.push('RUNTIME_PRIVILEGES_NOT_READY');
 // Saved report cannot authorize an actual apply even if every engineering prerequisite appears satisfied.
 blockers.push('SCHEMA_ADOPTION_NOT_VERIFIED','LIVE_TRANSACTION_ACCEPTANCE_NOT_EXECUTED','CLINICAL_RELEASE_NOT_AUTHORIZED');
 return {target:TARGET,reportAssessment:'OFFLINE_ONLY',emptyReported:!blockers.includes('NOT_VERIFIED_EMPTY'),blockers,writeOperations:0,applyAllowed:false};
}
module.exports={buildPlan,verifyPlan,assessSavedReport,evaluateRuntimeRole,runtimePermissions,roleProposal};
if(require.main===module)console.log(JSON.stringify(buildPlan(),null,2));
