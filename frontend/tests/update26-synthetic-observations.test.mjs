import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSyntheticCases, buildInputs, buildObservations, createFixedComparatorTemplate, compareFixedExpectations, inputDigest } from '../scripts/synthetic-engine-observations.mjs';
import { DRUGS, REGIONS } from '../scripts/clinician-comparator.mjs';
import { getIndiaProductEvidence } from '../src/components/indiaProductEvidence.js';
import { gateRegionalCandidate } from '../src/clinicalRules/clinicalEvidenceRegistry.js';
const cases=buildInputs(), observations=buildObservations();
for(const region of REGIONS) for(const drug of DRUGS) test(`Update26: ${region}/${drug} fixed engine observations preserve input identity and non-order holds`,()=>{
  const scoped=cases.cases.filter(c=>c.region===region && c.drug===drug);
  assert.equal(scoped.length,5);
  for(const c of scoped){
    const o=observations.cases.find(x=>x.caseId===c.caseId);
    assert.equal(o.observedInputSha256,c.syntheticInputSha256);
    assert.equal(o.softwareObserved.switchStatus,null);
    if(c.scenario!=='BASE' || (region==='INDIA' && drug==='edoxaban')) {
      assert.equal(o.softwareObserved.doseText,null);
      assert.equal(o.softwareObserved.frequencyText,null);
    }
  }
});
test('Update26: 60 unique cases, independently cloned and deterministic',()=>{
  assert.equal(new Set(cases.cases.map(c=>c.caseId)).size,60);
  assert.deepEqual(buildInputs(),cases);
  const copy=createSyntheticCases();copy[0].input.patient.age=1;assert.notEqual(copy[1].input.patient.age,1);
});
test('Update26: digest changes after editing the fixture',()=>{const c=cases.cases[0];assert.notEqual(inputDigest({...c.input,patient:{...c.input.patient,age:80}}),c.syntheticInputSha256);});
test('Update26: template has no expected or observed clinical outputs',()=>{const t=createFixedComparatorTemplate();assert.equal(t.cases.length,60);assert.ok(t.cases.every(c=>c.clinicianExpected===null && c.softwareObserved===null));});
test('Update26: blank template remains entirely awaiting independent review',()=>{const r=compareFixedExpectations(createFixedComparatorTemplate());assert.equal(r.dispositions.AWAITING_INDEPENDENT_EXPECTATION,60);assert.equal(r.summary.technicallyMatching,0);assert.equal(r.summary.clinicalRelease,'NOT_AUTHORIZED');});
test('Update26: omitted cases cannot silently reduce coverage',()=>{const t=createFixedComparatorTemplate();t.cases.pop();assert.throws(()=>compareFixedExpectations(t),/All fixed cases/);});
test('Update26: a different fixture hash cannot be compared',()=>{const t=createFixedComparatorTemplate();t.cases[0].syntheticInputSha256='a'.repeat(64);assert.throws(()=>compareFixedExpectations(t),/digest mismatch/);});
test('Update26: prefilled observations are rejected',()=>{const t=createFixedComparatorTemplate();t.cases[0].softwareObserved=observations.cases[0].softwareObserved;assert.throws(()=>compareFixedExpectations(t),/prefilled/);});
test('Update26: a deliberately mismatching mock expectation is detected, without clinical approval',()=>{const t=createFixedComparatorTemplate();Object.assign(t.cases[0],{sourceRevisionId:'MOCK-TEST-ONLY',expectedReviewReference:'MOCK-TEST-ONLY',clinicianExpected:{...observations.cases[0].softwareObserved,engineStatus:'MOCK_MISMATCH'}});const r=compareFixedExpectations(t);assert.equal(r.summary.discrepancies,1);assert.equal(r.summary.independentlyClinicallyValidated,0);});
test('Update26: report discloses scope and does not claim clinical validation',()=>{assert.match(observations.scope,/switching not executed/);assert.equal(observations.independentlyValidatedCases,0);assert.equal(observations.clinicalRelease,'NOT_AUTHORIZED');});
const base={region:'INDIA',drug:'edoxaban',product:'SUPEXA_OD_INDIA_PI',indication:'NVAF'};
test('Update26: actual CDSCO approval-list date, reference and limitation are documentary only',()=>{const r=getIndiaProductEvidence(base);assert.equal(r.regulatoryReference.approvalDate,'2025-02-20');assert.match(r.regulatoryReference.url,/^https:\/\/cdsco\.gov\.in\//);assert.match(r.regulatoryReference.limitation,/not the current approved Supexa/);assert.equal(r.actionable,false);assert.equal(r.referenceOnly,true);assert.equal(r.candidate,undefined);});
test('Update26: CDSCO context can be seen before product selection without implying a verified PI',()=>{const r=getIndiaProductEvidence({...base,product:''});assert.ok(r.regulatoryReference);assert.equal(r.source,null);assert.equal(r.actionable,false);});
test('Update26: regulator reference never releases India edoxaban candidate',()=>{assert.equal(gateRegionalCandidate({candidate:{region:'INDIA',drug:'edoxaban',sourceProfile:base.product},flags:[]},'INDIA','edoxaban',{profile:base.product,currentLabelAndAuthorizationConfirmed:true}).candidate,null);});
for(const [key,value] of [['region',['INDIA']],['drug',['edoxaban']],['indication',['NVAF']],['product',['SUPEXA_OD_INDIA_PI']]]) test(`Update26: documentary selection refuses malformed ${key}`,()=>assert.equal(getIndiaProductEvidence({...base,[key]:value}),null));
test('Update26: evidence panel renders official approval link and its limitation',()=>{const jsx=readFileSync(new URL('../src/components/IndiaProductEvidencePanel.jsx',import.meta.url),'utf8');assert.match(jsx,/evidence\.regulatoryReference\.url/);assert.match(jsx,/evidence\.regulatoryReference\.limitation/);assert.match(jsx,/rel="noopener noreferrer"/);});
test('Update26: committed fixed inputs and blank intake match generated content',()=>{
  assert.deepEqual(JSON.parse(readFileSync(new URL('../verification/master26/fixed-inputs.json',import.meta.url),'utf8')),buildInputs());
  assert.deepEqual(JSON.parse(readFileSync(new URL('../verification/master26/clinician-intake.json',import.meta.url),'utf8')),createFixedComparatorTemplate());
});
