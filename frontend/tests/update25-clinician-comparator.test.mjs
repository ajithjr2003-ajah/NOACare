import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createTemplate, evaluateDataset, validateResult, DRUGS, REGIONS } from '../scripts/clinician-comparator.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const file=resolve(root,'verification/master25-comparator/intake-template.json');
const digest='a'.repeat(64);
const output=()=>({engineStatus:'MANUAL_REVIEW_REQUIRED',doseText:null,frequencyText:null,ddiStatus:'INCOMPLETE',switchStatus:'NOT_RUN',holdCodes:['MISSING_EVIDENCE']});
const example=()=>{const d=createTemplate();const c=d.cases[0];Object.assign(c,{
  sourceRevisionId:'FDA_ELIQUIS_EDITION_FOR_INDEPENDENT_REVIEW',expectedReviewReference:'EXTERNAL_SYNTHETIC_REVIEW_001',
  syntheticInputSha256:digest,observedInputSha256:digest,clinicianExpected:output(),softwareObserved:output()
});return d;};
const verdict=d=>evaluateDataset(d).cases[0].disposition;
test('Update25: template includes exactly 12 distinct pending drug-region placeholders',()=>{
 const t=createTemplate(),r=evaluateDataset(t);
 assert.equal(t.cases.length,12);assert.equal(r.summary.profilesCovered,12);
 assert.deepEqual(new Set(t.cases.map(x=>x.drug)),new Set(DRUGS));
 assert.deepEqual(new Set(t.cases.map(x=>x.region)),new Set(REGIONS));
 assert.ok(r.cases.every(x=>x.disposition==='AWAITING_INDEPENDENT_EXPECTATION'));
});
test('Update25: committed template matches deterministic schema and is never an oracle',()=>{
 assert.equal(readFileSync(file,'utf8'),JSON.stringify(createTemplate(),null,2)+'\n');
 assert.equal(evaluateDataset(createTemplate()).summary.independentlyClinicallyValidated,0);
 assert.equal(evaluateDataset(createTemplate()).summary.clinicalRelease,'NOT_AUTHORIZED');
});
test('Update25: complete exact synthetic match is technical-only, never clinical authorization',()=>{
 const r=evaluateDataset(example());assert.equal(r.summary.technicallyMatching,1);
 assert.equal(r.summary.independentlyClinicallyValidated,0);
 assert.equal(r.cases[0].disposition,'TECHNICAL_MATCH_EXTERNAL_CLINICAL_VALIDATION_PENDING');
 assert.equal(r.cases[0].clinicalRelease,'NOT_AUTHORIZED');
});
test('Update25: a different dose is an explicit discrepancy',()=>{
 const d=example();d.cases[0].softwareObserved.doseText='DIFFERENT SYNTHETIC TEST OUTPUT';
 assert.equal(verdict(d),'CLINICAL_OUTPUT_DISCREPANCY_REQUIRES_REVIEW');
});
test('Update25: a different frequency is an explicit discrepancy',()=>{
 const d=example();d.cases[0].softwareObserved.frequencyText='DIFFERENT';
 assert.equal(verdict(d),'CLINICAL_OUTPUT_DISCREPANCY_REQUIRES_REVIEW');
});
test('Update25: a different DDI status is an explicit discrepancy',()=>{
 const d=example();d.cases[0].softwareObserved.ddiStatus='COMPLETE';
 assert.equal(verdict(d),'CLINICAL_OUTPUT_DISCREPANCY_REQUIRES_REVIEW');
});
test('Update25: a different anticoagulant transition status is an explicit discrepancy',()=>{
 const d=example();d.cases[0].softwareObserved.switchStatus='COMPLETE';
 assert.equal(verdict(d),'CLINICAL_OUTPUT_DISCREPANCY_REQUIRES_REVIEW');
});
test('Update25: an omitted hold code is a discrepancy',()=>{
 const d=example();d.cases[0].softwareObserved.holdCodes=[];
 assert.equal(verdict(d),'CLINICAL_OUTPUT_DISCREPANCY_REQUIRES_REVIEW');
});
test('Update25: hold code ordering does not fabricate a discrepancy',()=>{
 const d=example();d.cases[0].clinicianExpected.holdCodes=['C','A'];d.cases[0].softwareObserved.holdCodes=['A','C'];
 assert.match(verdict(d),/TECHNICAL_MATCH/);
});
test('Update25: changed synthetic case input hash blocks a match',()=>{
 const d=example();d.cases[0].observedInputSha256='b'.repeat(64);
 assert.equal(verdict(d),'INPUT_BINDING_MISMATCH');
});
test('Update25: missing observation is pending rather than concordant',()=>{
 const d=example();d.cases[0].softwareObserved=null;
 assert.equal(verdict(d),'AWAITING_SOFTWARE_OBSERVATION');
});
test('Update25: observation before independent expectation is not a comparator success',()=>{
 const d=example();d.cases[0].clinicianExpected=null;
 assert.equal(verdict(d),'OBSERVED_BEFORE_INDEPENDENT_EXPECTATION_REVIEW_REQUIRED');
});
test('Update25: missing independent reviewer reference holds comparison',()=>{
 const d=example();d.cases[0].expectedReviewReference=null;
 assert.equal(verdict(d),'INCOMPLETE_EXPECTATION_PROVENANCE');
});
test('Update25: missing source edition holds comparison',()=>{
 const d=example();d.cases[0].sourceRevisionId=null;
 assert.equal(verdict(d),'INCOMPLETE_EXPECTATION_PROVENANCE');
});
test('Update25: missing input digest holds comparison',()=>{
 const d=example();d.cases[0].syntheticInputSha256=null;
 assert.equal(verdict(d),'INCOMPLETE_EXPECTATION_PROVENANCE');
});
test('Update25: a malformed digest throws even when outputs would match',()=>{
 const d=example();d.cases[0].observedInputSha256='abc';
 assert.throws(()=>evaluateDataset(d),/Invalid input SHA256/);
});
test('Update25: duplicate synthetic case identifiers cannot inflate the denominator',()=>{
 const d=example();d.cases[1].caseId=d.cases[0].caseId;
 assert.throws(()=>evaluateDataset(d),/duplicate synthetic case ID/);
});
test('Update25: missing or unknown drug-region/indication is rejected',()=>{
 for(const key of ['region','drug','indication']){const d=example();d.cases[0][key]=['AUS','warfarin',''][['region','drug','indication'].indexOf(key)];
  assert.throws(()=>evaluateDataset(d),/Invalid drug, region or indication/);}
});
test('Update25: patient identifiers and unsolicited clinical approval keys are rejected',()=>{
 for(const key of ['patientName','patientId','clinicalApproval','DOB','notes']){
  const d=example();d.cases[0][key]='anything';
  assert.throws(()=>evaluateDataset(d),/Unknown or missing fields/);
 }
});
test('Update25: unexpected result data cannot silently enter the adjudication comparison',()=>{
 const d=example();d.cases[0].softwareObserved.automatedPrescription=true;
 assert.throws(()=>evaluateDataset(d),/Unknown or missing fields/);
});
test('Update25: structured and numeric prescriptions cannot coerce into strings',()=>{
 for(const val of [5,['5mg'],{mg:5}]){
  const d=example();d.cases[0].softwareObserved.doseText=val;
  assert.throws(()=>evaluateDataset(d),/Invalid clinical result field/);
 }
});
test('Update25: repeated hold codes are rejected',()=>{
 const d=example();d.cases[0].softwareObserved.holdCodes=['A','A'];
 assert.throws(()=>evaluateDataset(d),/Invalid or repeated hold codes/);
});
test('Update25: unknown top-level data and empty case sets are rejected',()=>{
 const d=example();d.authorization=true;assert.throws(()=>evaluateDataset(d),/Unknown or missing fields/);
 const e=createTemplate();e.cases=[];assert.throws(()=>evaluateDataset(e),/Invalid synthetic comparator dataset/);
});
test('Update25: empty or malformed case identifiers are rejected',()=>{
 for(const id of ['a','../traversal','patient name',null]){
  const d=example();d.cases[0].caseId=id;
  assert.throws(()=>evaluateDataset(d),/Invalid or duplicate synthetic case ID/);
 }
});
test('Update25: all outcomes explicitly keep database and clinical-release gates closed',()=>{
 const d=example();d.cases[1].clinicianExpected=output();
 const r=evaluateDataset(d);
 assert.equal(r.summary.databaseE2E,'NOT_PERFORMED');
 assert.ok(r.cases.every(c=>c.clinicalRelease==='NOT_AUTHORIZED'));
 assert.ok(r.limitations.some(l=>l.includes('NOT a clinician-certified')));
});

test('Update25: JSON result key order does not fabricate a false mismatch',()=>{
 const d=example();d.cases[0].softwareObserved=Object.fromEntries(Object.entries(d.cases[0].softwareObserved).reverse());
 assert.match(verdict(d),/TECHNICAL_MATCH/);
});
test('Update25: no engine status cannot be scored as a complete comparator',()=>{
 const d=example();d.cases[0].softwareObserved.engineStatus=null;
 assert.throws(()=>evaluateDataset(d),/Missing comparison engine status/);
});
