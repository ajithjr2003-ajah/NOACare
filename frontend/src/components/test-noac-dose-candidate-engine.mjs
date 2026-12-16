import assert from 'node:assert/strict';
import {
  createDoseCandidateFromRuleResult,
  evaluateNoacDoseCandidate,
  evaluateNoacDoseCandidates
} from './noacDoseCandidateEngine.js';

let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks += 1; };

const cleanRule = {
  drug: 'Apixaban', status: 'DOSE_SUGGESTION_AVAILABLE', clinicalStatus: 'INFO',
  dose: '5 mg', frequency: 'Twice daily', doseGenerated: true, ddiScreeningStatus: 'COMPLETED', flags: [],
  ruleVersion: 'test-1', raw: {
    drug: 'Apixaban', indication: 'NVAF', route: 'Oral',
    instructions: ['Test-only instruction'], sourceProfile: 'TEST_PROFILE',
    source: 'Test source'
  }
};
const generated = createDoseCandidateFromRuleResult(cleanRule, { region: 'USA' });
check(Boolean(generated.candidate), 'explicit clean generated dose becomes candidate');
check(generated.candidate.dose === '5 mg', 'candidate dose preserved');
check(generated.candidate.frequency === 'Twice daily', 'candidate frequency preserved');
check(generated.candidate.sourceProfile === 'TEST_PROFILE', 'source profile preserved');
check(generated.candidate.region === 'USA', 'region preserved');
check(generated.requiresClinicianApproval === true, 'clinician approval always required');
check(generated.automatedPrescribing === false, 'automated prescribing always disabled');

const noDose = createDoseCandidateFromRuleResult({ ...cleanRule, doseGenerated: false });
check(noDose.candidate === null, 'doseGenerated false suppresses candidate');
const missingFrequency = createDoseCandidateFromRuleResult({ ...cleanRule, frequency: null });
check(missingFrequency.candidate === null, 'missing frequency suppresses candidate');
const reviewFlag = createDoseCandidateFromRuleResult({ ...cleanRule, flags: [{ severity: 'REVIEW' }] });
check(reviewFlag.candidate === null, 'review flag suppresses candidate');
const blockFlag = createDoseCandidateFromRuleResult({ ...cleanRule, flags: [{ severity: 'BLOCK' }] });
check(blockFlag.candidate === null, 'block flag suppresses candidate');
const reviewStatus = createDoseCandidateFromRuleResult({ ...cleanRule, clinicalStatus: 'REVIEW' });
check(reviewStatus.candidate === null, 'review clinical status suppresses candidate');
const missingResult = createDoseCandidateFromRuleResult(null);
check(missingResult.candidate === null, 'missing engine result returns no candidate');

const missingInputs = evaluateNoacDoseCandidate({ drug: 'apixaban' });
check(missingInputs.candidate === null, 'real adapter missing data does not generate candidate');
check(missingInputs.requiresClinicianApproval === true, 'real adapter result requires clinician approval');

const empty = evaluateNoacDoseCandidates({ drugs: [] });
check(empty.results.length === 0, 'empty drug selection returns empty results');
const allFour = evaluateNoacDoseCandidates({
  drugs: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
  patient: {}, clinicalInfo: {}, laboratoryVitals: {}, medications: [], region: 'India'
});
check(allFour.results.length === 4, 'all four drug pathways are independently evaluated');
check(allFour.results.every((item) => item.candidate === null), 'incomplete inputs never produce a candidate for any drug');
check(allFour.automatedPrescribing === false, 'multi-drug evaluation never enables prescribing');

console.log(`PASS NOAC dose-candidate engine contract: ${checks} assertions`);
