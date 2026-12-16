/** Fixed fictional software fixtures only. No patient intake, database, network, or clinical oracle. */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DRUGS, REGIONS, validateResult, evaluateDataset } from './clinician-comparator.mjs';
import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';
import { getDisplayableDoseCandidate } from '../src/components/doseCandidateDisplayGuard.js';

export function createSyntheticCases() {
  const cases = [];
  for (const region of REGIONS) for (const drug of DRUGS) {
    const base = {
      drug, region,
      patient: {age: 64, sex: 'male', weight: 72},
      clinicalInfo: {indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No'},
      laboratoryVitals: {crcl: 76, serumCreatinine: 1, activeBleeding: 'No', childPughCategory: 'A', liverDisease: 'No', cirrhosis: 'No'},
      medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      additionalSafety: {severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No'}
    };
    const variants = {
      BASE: base,
      BLEEDING: {...base, clinicalInfo:{...base.clinicalInfo, activeMajorBleeding:'Yes'}, laboratoryVitals:{...base.laboratoryVitals, activeBleeding:'Yes'}},
      RECONCILIATION: {...base, medicationReconciliationStatus:'NOT_PERFORMED'},
      MISSING_RENAL: {...base, laboratoryVitals:{...base.laboratoryVitals, crcl:null, serumCreatinine:null}},
      UNKNOWN_MEDICINE: {...base, medicationReconciliationStatus:'COMPLETE', medications:['SYNTHETIC_UNCLASSIFIED_INGREDIENT']}
    };
    for (const [scenario, input] of Object.entries(variants)) {
      cases.push({caseId:`SYN26-${region}-${drug.toUpperCase()}-${scenario}`, region, drug, indication:'NVAF', scenario, input:structuredClone(input)});
    }
  }
  return cases;
}
export const inputDigest = input => createHash('sha256').update(JSON.stringify(input),'utf8').digest('hex');
export function buildInputs() {
  return {datasetType:'FIXED_SYNTHETIC_INPUTS_ONLY', clinicalRelease:'NOT_AUTHORIZED', cases:createSyntheticCases().map(c=>({...c,syntheticInputSha256:inputDigest(c.input)}))};
}
export function buildObservations() {
  const cases = createSyntheticCases().map(({caseId, region, drug, indication, scenario, input}) => {
    const result = evaluateNoacDoseCandidate(input);
    if (result.actionable !== false || result.automatedPrescribing !== false || result.requiresClinicianApproval !== true) throw new Error('Non-order safety contract failed: '+caseId);
    const visible = getDisplayableDoseCandidate(result);
    if (scenario !== 'BASE' && (result.candidate != null || visible != null)) throw new Error('Unsafe/incomplete synthetic fixture generated a candidate: '+caseId);
    if (region === 'INDIA' && drug === 'edoxaban' && result.candidate != null) throw new Error('India edoxaban reference-only restriction failed');
    if (!Array.isArray(result.flags)) throw new Error('Missing engine flag array: '+caseId);
    const holdCodes = [...new Set(result.flags.filter(f=> !['INFO','INFORMATIONAL'].includes(f?.severity) || (f?.clinicalSeverity != null && !['INFO','INFORMATIONAL'].includes(f.clinicalSeverity))).map(f=>f.code))];
    const softwareObserved = validateResult({engineStatus:result.status,doseText:visible?.dose ?? null,frequencyText:visible?.frequency ?? null,ddiStatus:result.ddiScreeningStatus ?? null,switchStatus:null,holdCodes});
    return {caseId,region,drug,indication,scenario,observedInputSha256:inputDigest(input),softwareObserved};
  });
  return {datasetType:'FIXED_SYNTHETIC_SOFTWARE_OBSERVATIONS_NOT_CLINICAL_EXPECTATIONS',scope:'Unified candidate engine and its display guard only; switching not executed; not browser or database E2E.',clinicalRelease:'NOT_AUTHORIZED',independentlyValidatedCases:0,cases};
}
// Blank expected-outcome intake: never derive expected values from the engine.
export function createFixedComparatorTemplate() {
  return {schemaVersion:1,datasetType:'SYNTHETIC_ONLY_NO_PATIENT_INFORMATION',cases:buildInputs().cases.map(c=>({
    caseId:c.caseId,region:c.region,drug:c.drug,indication:c.indication,sourceRevisionId:null,expectedReviewReference:null,
    syntheticInputSha256:c.syntheticInputSha256,observedInputSha256:null,clinicianExpected:null,softwareObserved:null
  }))};
}
export function compareFixedExpectations(dataset) {
  evaluateDataset(dataset); // strict input-schema check, before any evaluation
  const expected = createFixedComparatorTemplate();
  const byId = new Map(expected.cases.map(c=>[c.caseId,c]));
  if (dataset.cases.length !== expected.cases.length) throw new Error('All fixed cases are required; no omitted cases');
  for (const c of dataset.cases) {
    const match=byId.get(c.caseId);
    if (!match || ['region','drug','indication','syntheticInputSha256'].some(k=>c[k]!==match[k])) throw new Error('Fixed case identity or input digest mismatch');
    if (c.softwareObserved!==null || c.observedInputSha256!==null) throw new Error('Expectation intake must not contain prefilled software observations');
  }
  const observations=new Map(buildObservations().cases.map(c=>[c.caseId,c]));
  return evaluateDataset({...dataset,cases:dataset.cases.map(c=>{
    const observed=observations.get(c.caseId);
    // Pending expectations stay pending; do not include observations in the blinded intake.
    return c.clinicianExpected===null ? c : {...c,observedInputSha256:observed.observedInputSha256,softwareObserved:observed.softwareObserved};
  })});
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const args=process.argv.slice(2);
    if(args.length===2 && args[0]==='--compare-fixed') {
      const bytes=readFileSync(args[1]);
      if(bytes.length>5*1024*1024) throw new Error('Expectation intake too large');
      console.log(JSON.stringify(compareFixedExpectations(JSON.parse(bytes.toString('utf8'))),null,2));
    } else if(args.length!==1) throw new Error('Choose --inputs, --template, --observe, --check or --compare-fixed <file>');
    else if(args[0]==='--template') console.log(JSON.stringify(createFixedComparatorTemplate(),null,2));
    else if(args[0]==='--inputs') console.log(JSON.stringify(buildInputs(),null,2));
    else if(args[0]==='--observe') console.log(JSON.stringify(buildObservations(),null,2));
    else if(args[0]==='--check') { const report=buildObservations(); if(report.cases.length!==60) throw new Error('Unexpected fixture count'); console.log('NOACare SYNTHETIC ENGINE OBSERVATIONS PASSED: 60 fixtures; no independent clinical validation.'); }
    else throw new Error('Choose --inputs, --template, --observe, --check or --compare-fixed <file>');
  } catch(e) { console.error('NOACare synthetic observation FAILED:',e.message); process.exitCode=1; }
}
