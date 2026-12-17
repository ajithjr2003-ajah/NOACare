/** Fixed synthetic-only, offline reviewer intake. No patient data or authorization. */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildInputs, buildObservations, createFixedComparatorTemplate } from './synthetic-engine-observations.mjs';
import { expandedInputs, expandedObservations, expandedTemplate } from './expanded-synthetic-validation.mjs';
import { evaluateDataset, validateResult } from './clinician-comparator.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dataDir=join(root,'verification','master30');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=x=>JSON.stringify(x,null,2)+'\n';
const SHA=/^[a-f0-9]{64}$/;
export function verifySourceLock(lockBytes=readFileSync(join(dataDir,'engine-source-lock.json')), read=path=>readFileSync(join(root,path))) {
  const lock=JSON.parse(lockBytes.toString('utf8'));
  if(lock.schemaVersion!==1 || !Array.isArray(lock.files)||lock.files.length<10) throw Error('Invalid source lock');
  const seen=new Set();
  for(const {path,sha256} of lock.files){
    if(typeof path!=='string'||! /^(?:src\/[A-Za-z0-9_./-]+\.(?:js|jsx|mjs|json)|scripts\/[A-Za-z0-9_-]+\.mjs|package(?:-lock)?\.json)$/.test(path)||path.split('/').some(p=>p==='..'||p==='.')||seen.has(path)||!SHA.test(sha256)) throw Error('Invalid source lock entry');
    seen.add(path); if(sha(read(path))!==sha256)throw Error('Frozen review source differs: '+path);
  }
  return {sourceLockSha256:sha(lockBytes),files:seen.size};
}
export function unifiedInputs(){return {datasetType:'FIXED_SYNTHETIC_INPUTS_ONLY',clinicalRelease:'NOT_AUTHORIZED',cases:[...buildInputs().cases,...expandedInputs().cases]};}
export function unifiedTemplate(sourceLockSha256){
  if(typeof sourceLockSha256!=='string'||!SHA.test(sourceLockSha256))throw Error('Invalid source lock digest');
  return {schemaVersion:1,datasetType:'SYNTHETIC_ONLY_NO_PATIENT_INFORMATION',sourceLockSha256,cases:[...createFixedComparatorTemplate().cases,...expandedTemplate().cases]};
}
export function validateIntake(dataset,sourceLockSha256){
  if(!dataset||typeof dataset!=='object'||Array.isArray(dataset)||Object.keys(dataset).sort().join(',')!=='cases,datasetType,schemaVersion,sourceLockSha256'||dataset.sourceLockSha256!==sourceLockSha256)throw Error('Invalid or different frozen source context');
  const {schemaVersion,datasetType,cases}=dataset;
  evaluateDataset({schemaVersion,datasetType,cases});
  const fixed=new Map(unifiedTemplate(sourceLockSha256).cases.map(c=>[c.caseId,c]));
  if(cases.length!==144||fixed.size!==144)throw Error('All 144 fixed cases are required');
  for(const c of cases){const f=fixed.get(c.caseId);if(!f||['region','drug','indication','syntheticInputSha256'].some(k=>c[k]!==f[k]))throw Error('Fixed case identity or input digest mismatch');if(c.softwareObserved!==null||c.observedInputSha256!==null)throw Error('Prefilled observation refused');if(c.clinicianExpected===null||!c.sourceRevisionId||!c.expectedReviewReference)throw Error('Complete source-cited independent expectations required for all cases');}
  return cases;
}
export function compareIntake(bytes,expectedDigest,sourceLockSha256,observe=()=>[...buildObservations().cases,...expandedObservations().cases]){
  if(!Buffer.isBuffer(bytes)||bytes.length>5*1024*1024||typeof expectedDigest!=='string'||!SHA.test(expectedDigest)||sha(bytes)!==expectedDigest)throw Error('Intake bytes do not match independently retained SHA256');
  const cases=validateIntake(JSON.parse(bytes.toString('utf8')),sourceLockSha256);
  const observed=observe();const actual=new Map(observed.map(c=>[c.caseId,c]));
  if(actual.size!==144||observed.length!==144)throw Error('Unexpected observation case count');
  const details=cases.map(c=>{
    const a=actual.get(c.caseId);
    if(!a||['region','drug','indication'].some(k=>c[k]!==a[k])||c.syntheticInputSha256!==a.observedInputSha256)throw Error('Runtime observation identity or digest mismatch');
    const expected=validateResult(c.clinicianExpected), result=validateResult(a.softwareObserved);
    if(!result)throw Error('Missing runtime observation');
    const differentFields=Object.keys(expected).filter(k=>JSON.stringify(expected[k])!==JSON.stringify(result[k]));
    return {caseId:c.caseId,region:c.region,drug:c.drug,indication:c.indication,differentFields,disposition:differentFields.length?'DISCREPANCY_REQUIRES_INDEPENDENT_ADJUDICATION':'TECHNICAL_MATCH_ONLY'};
  });
  const profiles={};for(const d of details){const k=d.region+'/'+d.drug;const p=profiles[k]??={cases:0,matches:0,discrepancies:0};p.cases++;if(d.differentFields.length)p.discrepancies++;else p.matches++;}
  return {reportType:'SYNTHETIC_COMPARISON_NOT_CLINICAL_VALIDATION',sourceLockSha256,intakeSha256:expectedDigest,cases:details.length,technicalMatches:details.filter(d=>!d.differentFields.length).length,discrepancies:details.filter(d=>d.differentFields.length).length,profiles,details,independentClinicalValidation:'NOT_ESTABLISHED',clinicalRelease:'NOT_AUTHORIZED',databaseE2E:'NOT_EXECUTED',limitations:'SHA256 binds bytes, not reviewer identity, independence, medical correctness or signature; external custody and independent adjudication required. This finite case set is not comprehensive.'};
}
function main(args){
  const {sourceLockSha256,files}=verifySourceLock();
  if(args.length===1&&args[0]==='--check'){
    if(readFileSync(join(dataDir,'fixed-inputs.json'),'utf8')!==json(unifiedInputs())||readFileSync(join(dataDir,'clinician-intake.json'),'utf8')!==json(unifiedTemplate(sourceLockSha256)))throw Error('Blinded review bundle differs from frozen source');
    console.log(`NOACare UNIFIED REVIEW HANDOFF PASSED: 144 blank cases, ${files} source files; clinicalRelease NOT_AUTHORIZED`);
  } else if(args.length===3&&args[0]==='--compare'){
    console.log(json(compareIntake(readFileSync(args[1]),args[2],sourceLockSha256)).trimEnd());
  } else throw Error('Use --check or --compare <completed-intake.json> <independently-retained-sha256>');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{main(process.argv.slice(2));}catch(e){console.error('UNIFIED REVIEW FAILED:',e.message);process.exitCode=1;}}
