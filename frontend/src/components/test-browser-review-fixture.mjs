import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

// Synthetic fixture mirrors the non-identifying structure of the browser report.
// It is software-test data only; it is not a patient record or a treatment example.
const reportLike = {
  drug: 'apixaban',
  patient: { age: 49, sex: 'male', weight: 70 },
  clinicalInfo: {
    indication: 'NVAF',
    activeMajorBleeding: 'Unknown',
    mechanicalValve: 'Unknown',
    rheumaticMitralStenosis: 'Unknown'
  },
  laboratoryVitals: {
    crcl: 59,
    serumCreatinine: 1.5,
    activeBleeding: 'Unknown',
    childPughCategory: 'A'
  },
  medications: [],
  medicationReconciliationStatus: 'NOT_PERFORMED',
  region: 'USA',
  additionalSafety: {
    severeHypersensitivity: 'Unknown',
    hepaticCoagulopathy: 'Unknown',
    triplePositiveAPS: 'Unknown'
  }
};

const incomplete = evaluateNoacDoseCandidate(reportLike);
assert.equal(incomplete.candidate, null, 'Unknown safety/reconciliation state must suppress candidate');
assert.equal(incomplete.actionable, false);
assert.equal(incomplete.automatedPrescribing, false);
const requiredCodes = [
  'MEDICATION_RECONCILIATION_INCOMPLETE',
  'SAFETY_STATUS_UNKNOWN_ACTIVE_BLEEDING',
  'SAFETY_STATUS_UNKNOWN_MECHANICAL_VALVE',
  'SAFETY_STATUS_UNKNOWN_MITRAL_STENOSIS'
];
for (const code of requiredCodes) {
  assert.ok(incomplete.flags.some((flag) => flag.code === code),
    `Expected report-matching review flag ${code}`);
}

// Complete synthetic fixture: explicit negative answers and explicitly confirmed
// empty medication reconciliation. This checks the configured USA apixaban pathway.
const complete = evaluateNoacDoseCandidate({
  ...reportLike,
  clinicalInfo: {
    ...reportLike.clinicalInfo,
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No'
  },
  laboratoryVitals: { ...reportLike.laboratoryVitals, activeBleeding: 'No' },
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: {
    severeHypersensitivity: 'No',
    hepaticCoagulopathy: 'No',
    triplePositiveAPS: 'No',
    breastfeeding: 'No'
  }
});

assert.ok(complete.candidate, 'Complete synthetic fixture should exercise configured candidate path');
assert.equal(complete.candidate.drug, 'Apixaban');
assert.equal(complete.candidate.region, 'USA');
assert.equal(complete.candidate.indication, 'NVAF');
assert.equal(complete.candidate.sourceProfile, 'FDA_US_PI');
assert.match(String(complete.candidate.sourceReference), /US FDA Eliquis Prescribing Information/);
assert.equal(complete.candidate.requiresClinicianApproval, true);
assert.equal(complete.candidate.notAnOrder, true);
assert.equal(complete.actionable, false);
assert.equal(complete.automatedPrescribing, false);

// A non-informational review flag must continue to suppress a candidate.
const warning = evaluateNoacDoseCandidate({
  ...reportLike,
  clinicalInfo: {
    ...reportLike.clinicalInfo,
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No'
  },
  laboratoryVitals: { ...reportLike.laboratoryVitals, activeBleeding: 'No' },
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: {
    severeHypersensitivity: 'No',
    hepaticCoagulopathy: 'No',
    triplePositiveAPS: 'No',
    breastfeeding: 'No'
  },
  medications: ['clarithromycin']
});
assert.equal(warning.candidate, null);
assert.equal(warning.actionable, false);

console.log('PASS browser-review fixture: unknown fields/reconciliation fail closed; complete synthetic US profile retains FDA provenance; review warning suppresses candidate.');
console.log('Software test only. Not clinical validation and not a treatment recommendation.');
