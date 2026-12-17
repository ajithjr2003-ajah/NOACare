'use strict';
// Read-only privilege inspection of existing main database identity. No role assignment.
const {mainUri,TARGET,assertTarget}=require('./target.cjs');
const {evaluateRuntimeRole}=require('./main-initialization-plan.cjs');
async function inspectRuntimeRole(db){assertTarget(db);const result=await db.command({connectionStatus:1,showPrivileges:true});return {...evaluateRuntimeRole(result),database:TARGET,writeOperations:0,databaseApply:'LOCKED',deployment:'NOT_AUTHORIZED'};}
async function main(){if(!/^v24\./.test(process.version))throw Error('NODE24_REQUIRED');const uri=mainUri(process.env.NOACARE_MAIN_CHECK_URI);if(require('mongodb/package.json').version!=='7.10.0')throw Error('VALIDATED_DRIVER_REQUIRED');const {MongoClient}=require('mongodb'),c=new MongoClient(uri,{tls:true,serverSelectionTimeoutMS:15000,connectTimeoutMS:10000,appName:'NOACare-runtime-role-check'});try{await c.connect();const r=await inspectRuntimeRole(c.db(TARGET));console.log(JSON.stringify(r,null,2));if(!r.proposalMatches)process.exitCode=2;}finally{await c.close();}}
if(require.main===module)main().catch(()=>{console.error('ROLE_INSPECTION_FAILED; details withheld');process.exitCode=1});
module.exports={inspectRuntimeRole};
