'use strict';
// Offline reconciliation of operator-supplied schema inventory. Never opens a connection.
// A partial initialization must be inspected by the operator; no automatic retry or cleanup.
const {isDeepStrictEqual}=require('node:util');
const {inspectIndex}=require('../mongo-rehearsal/preflight.cjs');
const {buildPlan,verifyPlan}=require('./main-initialization-plan.cjs');
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const same=(a,b)=>isDeepStrictEqual(canonical(a),canonical(b));
function reviewInventory({plan,scope,database,collections,counters}={}){
 verifyPlan(plan);
 if(scope!=='OFFLINE_INITIALIZATION_INVENTORY'||database!==plan.target.database||!Array.isArray(collections)||!Array.isArray(counters))throw Error('OFFLINE_INVENTORY_REQUIRED');
 const expected=plan.phases[0].commands, indexes=plan.phases[1].commands, seeds=plan.phases[2].documents;
 const issues=[],missingCollections=[],missingIndexes=[];
 const seen=new Set();
 for(const c of collections){if(!c||typeof c.name!=='string'||seen.has(c.name)||!expected.some(x=>x.create===c.name)){issues.push('UNKNOWN_OR_DUPLICATE_COLLECTION');continue;}seen.add(c.name);
  const spec=expected.find(x=>x.create===c.name),idx=indexes.find(x=>x.createIndexes===c.name)?.indexes??[];
  if(c.type!=='collection'||!same(c.options?.validator,spec.validator)||(c.options?.validationLevel??'strict')!=='strict'||(c.options?.validationAction??'error')!=='error'||Object.keys(c.options??{}).some(k=>!['validator','validationLevel','validationAction'].includes(k)))issues.push(`${c.name}:OPTIONS_DRIFT`);
  if(c.documentCount!==0 && c.name!=='migration_counters')issues.push(`${c.name}:NOT_EMPTY_OR_UNVERIFIED`);
  if(!Array.isArray(c.indexes)||new Set(c.indexes.map(x=>x?.name)).size!==c.indexes.length){issues.push(`${c.name}:INDEX_INVENTORY_INVALID`);continue;}
  const primary=c.indexes.find(x=>x.name==='_id_');if(!primary||!same(primary.key,{_id:1})||primary.hidden||primary.sparse||primary.collation||Object.hasOwn(primary,'expireAfterSeconds')||primary.partialFilterExpression)issues.push(`${c.name}:ID_INDEX_DRIFT`);
  for(const i of idx){const found=c.indexes.find(x=>x.name===i.name);if(!found)missingIndexes.push(`${c.name}:${i.name}`);else if(!inspectIndex(found,i))issues.push(`${c.name}:${i.name}:INDEX_DRIFT`);}
  if(c.indexes.some(x=>x.name!=='_id_'&&!idx.some(i=>i.name===x.name)))issues.push(`${c.name}:UNEXPECTED_INDEX`);
 }
 for(const c of expected)if(!seen.has(c.create))missingCollections.push(c.create);
 const counterCollection=collections.find(x=>x?.name==='migration_counters');
 if((counterCollection&&counterCollection.documentCount!==counters.length)||(!counterCollection&&counters.length))issues.push('COUNTER_COUNT_MISMATCH');
 const exactSeeds=counters.length===seeds.length&&new Set(counters.map(x=>x?._id)).size===seeds.length&&seeds.every(x=>counters.some(y=>same(x,y)));
 if(counters.length&&!exactSeeds)issues.push('COUNTER_SEED_PARTIAL_OR_NONZERO');
 if(counters.length&&(missingCollections.length||missingIndexes.length))issues.push('COUNTERS_PRESENT_BEFORE_SCHEMA_COMPLETE');
 return {inventoryStatus:issues.length?'DRIFT_OR_UNSAFE':missingCollections.length||missingIndexes.length?'DDL_INCOMPLETE':exactSeeds?'EXACT_EMPTY_INITIALIZATION_SHAPE':'COUNTERS_NOT_SEEDED',missingCollections,missingIndexes,issues,counterSeedStatus:exactSeeds?'EXACT_ZERO_SEEDS':counters.length?'UNSAFE':'ABSENT',automaticResumeAllowed:false,automaticRollbackAllowed:false,applyAllowed:false,writeOperations:0};
}
module.exports={reviewInventory};
