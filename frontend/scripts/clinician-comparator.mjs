/**
 * NOACare Update 25 — offline, synthetic-only comparator intake.
 * Compares externally supplied clinician EXPECTED outcomes against saved
 * software OBSERVED outcomes. No engine invocation, prescribing, DB access,
 * networking, autonomous verification of medical evidence, or sign-off.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';

export const DRUGS = Object.freeze(['apixaban','rivaroxaban','dabigatran','edoxaban']);
export const REGIONS = Object.freeze(['USA','EU','INDIA']);
const FIELDS = Object.freeze(['engineStatus','doseText','frequencyText','ddiStatus','switchStatus','holdCodes']);
const CASE_FIELDS = Object.freeze(['caseId','drug','region','indication','sourceRevisionId','expectedReviewReference',
  'syntheticInputSha256','observedInputSha256','clinicianExpected','softwareObserved']);
const SHA = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{2,99}$/;
const text = (x, max=300) => typeof x==='string' && x.trim().length>0 && x.length<=max && !/[\r\n\u0000-\u001f]/.test(x);
const exactKeys = (object, keys, requiredKeys=keys) => {
  if(!object || typeof object!=='object' || Array.isArray(object)) throw new Error('Expected JSON object');
  if(Object.keys(object).some(k=>!keys.includes(k)) || requiredKeys.some(k=>!Object.hasOwn(object,k))) {
    throw new Error('Unknown or missing fields (potential sensitive data or unsupported schema)');
  }
};
export function validateResult(result) {
  if(result===null) return null;
  exactKeys(result,FIELDS);
  for(const key of FIELDS.filter(x=>x!=='holdCodes')) {
    if(result[key]!==null && !text(result[key],500)) throw new Error(`Invalid clinical result field: ${key}`);
  }
  if(!text(result.engineStatus,500)) throw new Error('Missing comparison engine status');
  if(!Array.isArray(result.holdCodes) || result.holdCodes.length>100 ||
    result.holdCodes.some(x=>!text(x,120)) || new Set(result.holdCodes).size!==result.holdCodes.length) {
    throw new Error('Invalid or repeated hold codes');
  }
  return Object.fromEntries(FIELDS.map(key=>[key,key==='holdCodes' ? [...result.holdCodes].sort() : result[key]]));
}
export function createTemplate() {
  const cases=[];
  for(const region of REGIONS) for(const drug of DRUGS) cases.push({
    caseId:`SYN-${region}-${drug.toUpperCase()}-001`,region,drug,indication:'NVAF',
    sourceRevisionId:null,expectedReviewReference:null,
    syntheticInputSha256:null,observedInputSha256:null,
    clinicianExpected:null,softwareObserved:null
  });
  return {schemaVersion:1,datasetType:'SYNTHETIC_ONLY_NO_PATIENT_INFORMATION',cases};
}
export function evaluateDataset(dataset) {
  exactKeys(dataset,['schemaVersion','datasetType','cases']);
  if(dataset.schemaVersion!==1 || dataset.datasetType!=='SYNTHETIC_ONLY_NO_PATIENT_INFORMATION' ||
     !Array.isArray(dataset.cases) || !dataset.cases.length || dataset.cases.length>10000) {
    throw new Error('Invalid synthetic comparator dataset');
  }
  const ids=new Set(), profiles=new Set(), details=[];
  for(const input of dataset.cases) {
    exactKeys(input,CASE_FIELDS);
    const {caseId,region,drug,indication,sourceRevisionId,expectedReviewReference,
      syntheticInputSha256,observedInputSha256,clinicianExpected,softwareObserved}=input;
    if(!text(caseId,100) || !ID.test(caseId) || ids.has(caseId)) throw new Error('Invalid or duplicate synthetic case ID');
    ids.add(caseId);
    if(!REGIONS.includes(region) || !DRUGS.includes(drug) || !text(indication,120)) throw new Error('Invalid drug, region or indication');
    profiles.add(`${region}/${drug}`);
    if(sourceRevisionId!==null && !text(sourceRevisionId,150)) throw new Error('Invalid source revision reference');
    if(expectedReviewReference!==null && !text(expectedReviewReference,150)) throw new Error('Invalid independent review reference');
    for(const h of [syntheticInputSha256,observedInputSha256]) if(h!==null && (typeof h!=='string' || !SHA.test(h))) throw new Error('Invalid input SHA256');
    const expected=validateResult(clinicianExpected), actual=validateResult(softwareObserved);
    let disposition='AWAITING_INDEPENDENT_EXPECTATION';
    if(expected!==null) {
      if(!sourceRevisionId || !expectedReviewReference || !syntheticInputSha256) disposition='INCOMPLETE_EXPECTATION_PROVENANCE';
      else if(actual===null) disposition='AWAITING_SOFTWARE_OBSERVATION';
      else if(!observedInputSha256 || syntheticInputSha256!==observedInputSha256) disposition='INPUT_BINDING_MISMATCH';
      else disposition=JSON.stringify(expected)===JSON.stringify(actual)
        ? 'TECHNICAL_MATCH_EXTERNAL_CLINICAL_VALIDATION_PENDING'
        : 'CLINICAL_OUTPUT_DISCREPANCY_REQUIRES_REVIEW';
    } else if(actual!==null) disposition='OBSERVED_BEFORE_INDEPENDENT_EXPECTATION_REVIEW_REQUIRED';
    details.push({caseId,region,drug,indication,disposition,
      independentClinicalValidation:'NOT_ESTABLISHED',clinicalRelease:'NOT_AUTHORIZED'});
  }
  const counts=Object.fromEntries([...new Set(details.map(d=>d.disposition))].sort().map(d=>[d,details.filter(x=>x.disposition===d).length]));
  return {reportType:'TECHNICAL_CLINICIAN_COMPARATOR_NOT_INDEPENDENT_VALIDATION',
    summary:{cases:details.length,profilesCovered:profiles.size,profilesInProject:12,
      technicallyMatching:counts.TECHNICAL_MATCH_EXTERNAL_CLINICAL_VALIDATION_PENDING||0,
      discrepancies:counts.CLINICAL_OUTPUT_DISCREPANCY_REQUIRES_REVIEW||0,
      independentlyClinicallyValidated:0,clinicalRelease:'NOT_AUTHORIZED',databaseE2E:'NOT_PERFORMED'},
    dispositions:counts,cases:details,
    limitations:[
      'Only synthetic case identifiers and permitted outcome fields are accepted; no live patient data may be supplied.',
      'A matching expected and observed output is a technical comparison, NOT a clinician-certified correct dose.',
      'This tool cannot authenticate reviewer independence, source currency, signatures or clinical authority.',
      'All 12 drug-region profiles and every intended indication/phase require separately approved clinical case coverage.',
      'The comparison does not execute the application, reach PostgreSQL, or grant hospital deployment approval.'
    ]};
}
const templatePath=join(resolve(dirname(fileURLToPath(import.meta.url)),'..'),'verification','master25-comparator','intake-template.json');
function main(args) {
  if(args.length===1 && args[0]==='--check-template') {
    const file=readFileSync(templatePath,'utf8');
    if(file!==JSON.stringify(createTemplate(),null,2)+'\n') throw new Error('Template content differs from the audited source');
    const report=evaluateDataset(JSON.parse(file));
    if(report.summary.cases!==12 || report.summary.profilesCovered!==12 || report.summary.technicallyMatching!==0) throw new Error('Unexpected template report');
    console.log(`NOACare SYNTHETIC COMPARATOR TEMPLATE PASSED: ${report.summary.cases} pending profiles; clinicalRelease NOT_AUTHORIZED`);
    return;
  }
  if(args.length===2 && args[0]==='--compare') {
    const file=readFileSync(args[1],'utf8');
    if(Buffer.byteLength(file)>5*1024*1024) throw new Error('Comparator input too large');
    console.log(JSON.stringify(evaluateDataset(JSON.parse(file)),null,2));
    return;
  }
  throw new Error('Usage: node scripts/clinician-comparator.mjs --check-template OR --compare <synthetic-input.json>');
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {main(process.argv.slice(2));} catch(e) {console.error('NOACare comparator FAILED:',e.message);process.exitCode=1;}
}
