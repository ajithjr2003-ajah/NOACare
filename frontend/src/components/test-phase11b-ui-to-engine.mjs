import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (relative) => fs.readFileSync(path.resolve(here, relative), 'utf8');
const app = read('../App.jsx');
const medicationDetails = read('./MedicationDetails.jsx');
const review = read('./AssessmentReviewResult.jsx');

const appShapedFixture = () => ({
  drug: 'Apixaban',
  region: 'USA',
  apixabanProfile: 'FDA_US_PI',
  patient: {
    patientId: 'PHASE11B-SYNTHETIC-001',
    age: 49,
    sex: 'male',
    height: 160,
    weight: 70,
    creatinine: 1.5
  },
  clinicalInfo: {
    indication: 'NVAF',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No'
  },
  laboratoryVitals: {
    serumCreatinine: 1.5,
    crcl: 59,
    activeBleeding: 'No',
    liverDisease: 'No',
    cirrhosis: 'No',
    childPughCategory: 'A'
  },
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  additionalSafety: {
    severeHypersensitivity: 'No',
    hepaticCoagulopathy: 'No',
    triplePositiveAPS: 'No',
    breastfeeding: 'No'
  }
});

test('Step 1 patient details are passed into database save and later Step 4 props', () => {
  assert.match(app, /patientData:\s*patient/);
  assert.match(app, /patient=\{assessmentData\.patient\s*\|\|\s*\{\}\}/);
  assert.match(app, /<MedicationDetails[\s\S]*?patient=\{assessmentData\.patient/);
});

test('Step 2 clinical information is saved and passed to Step 4', () => {
  assert.match(app, /clinicalInfo,\s*regulatoryRegion:\s*selectedRegulatoryRegion,\s*expectedVersion:\s*assessmentVersion/);
  assert.match(app, /clinicalInfo=\{assessmentData\.clinicalInfo\s*\|\|\s*\{\}\}/);
});

test('Step 3 laboratory data is saved and passed to Step 4', () => {
  assert.match(app, /laboratoryVitals,\s*regulatoryRegion:\s*selectedRegulatoryRegion,\s*expectedVersion:\s*assessmentVersion/);
  assert.match(app, /laboratoryVitals=\{assessmentData\.laboratoryVitals\s*\|\|\s*\{\}\}/);
});

test('Step 4 uses the four upstream sections and selected region for candidate evaluation', () => {
  assert.match(medicationDetails, /evaluateNoacDoseCandidate\(\{[\s\S]*?drug:\s*anticoagulantForReview,[\s\S]*?patient,[\s\S]*?clinicalInfo,[\s\S]*?laboratoryVitals,[\s\S]*?medications,[\s\S]*?region:\s*regulatoryRegion/);
  assert.match(medicationDetails, /doseCandidateReview:\s*doseCandidateReviewRef\.current/);
  assert.match(medicationDetails, /medicationReconciliationStatus:\s*effectiveMedicationReconciliationStatus/);
});

test('Step 4 payload is saved before Step 5 and Step 5 receives the full assessment', () => {
  assert.match(app, /medicationDetails:\s*medicationDetailsWithRegion,\s*regulatoryRegion:\s*selectedRegulatoryRegion,\s*expectedVersion:\s*assessmentVersion/);
  assert.match(app, /<AssessmentReviewResult\s+(?:onDoseCorrection=\{openDoseCorrection\}\s+)?assessmentData=\{\{\s*\.\.\.assessmentData,\s*regulatoryRegion:\s*selectedRegulatoryRegion\s*\}\}/);
});

test('app-shaped complete synthetic USA apixaban inputs reach the candidate engine with FDA provenance', () => {
  const result = evaluateNoacDoseCandidate(appShapedFixture());
  assert.ok(result.candidate, JSON.stringify(result));
  assert.equal(result.candidate.drug, 'Apixaban');
  assert.equal(result.candidate.indication, 'NVAF');
  assert.equal(result.candidate.region, 'USA');
  assert.equal(result.candidate.sourceProfile, 'FDA_US_PI');
  assert.match(result.candidate.sourceReference, /Reference ID 5822317/);
  assert.equal(result.automatedPrescribing, false);
  assert.equal(result.actionable, false);
  assert.equal(result.candidate.notAnOrder, true);
});

test('missing serumCreatinine blocks apixaban candidate despite CrCl being present', () => {
  const input = appShapedFixture();
  delete input.laboratoryVitals.serumCreatinine;
  const result = evaluateNoacDoseCandidate(input);
  assert.equal(result.candidate, null);
  assert.match(JSON.stringify(result.flags), /serumCreatinineMgDl/);
});

test('unknown active bleeding blocks candidate from the app-shaped inputs', () => {
  const input = appShapedFixture();
  input.clinicalInfo.activeMajorBleeding = 'Unknown';
  input.laboratoryVitals.activeBleeding = 'Unknown';
  const result = evaluateNoacDoseCandidate(input);
  assert.equal(result.candidate, null);
  assert.equal(result.actionable, false);
});

test('unconfirmed empty medication reconciliation blocks candidate', () => {
  const input = appShapedFixture();
  input.medicationReconciliationStatus = 'NOT_PERFORMED';
  const result = evaluateNoacDoseCandidate(input);
  assert.equal(result.candidate, null);
  assert.equal(result.actionable, false);
});

console.log('PASS Phase 11B UI-to-engine integration: 9 tests');
