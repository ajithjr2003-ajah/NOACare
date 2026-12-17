import assert from 'node:assert/strict';
import { evaluateDabigatranDoseCandidate } from './dabigatranDoseCandidateEngine.js';

const base = {
  region: 'USA',
  indication: 'NVAF',
  age: 62,
  crcl: 82,
  crclMethod: 'COCKCROFT_GAULT',
  medications: [],
  medicationReconciliationStatus: 'EMPTY_CONFIRMED',
  unresolvedMedicationCount: 0,
  activeBleedingAnswers: [false, false],
  severeHypersensitivity: false,
  mechanicalHeartValve: false,
  triplePositiveAPS: false,
  pregnant: false,
  breastfeeding: false
};

let r = evaluateDabigatranDoseCandidate(base);
assert.equal(r.status, 'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL');
assert.equal(r.candidate.dose, '150 mg');
assert.equal(r.candidate.frequency, 'Twice daily');
assert.equal(r.candidate.sourceSections[0], '2.2');

r = evaluateDabigatranDoseCandidate({ ...base, crcl: 30 });
assert.equal(r.status, 'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL');
assert.equal(r.candidate.dose, '75 mg');

r = evaluateDabigatranDoseCandidate({ ...base, crcl: 15 });
assert.equal(r.candidate?.dose, '75 mg');

r = evaluateDabigatranDoseCandidate({ ...base, crcl: 14.9 });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, indication: 'DVT_PE', crcl: 65, parenteralLeadInDays: 5 });
assert.equal(r.candidate?.dose, '150 mg');
assert.match(r.candidate.instructions.join(' '), /5-day parenteral/);

r = evaluateDabigatranDoseCandidate({ ...base, indication: 'DVT_PE', crcl: 65, parenteralLeadInDays: 4 });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, indication: 'DVT_PE', crcl: 30, parenteralLeadInDays: 5 });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, indication: 'EXTENDED_VTE', crcl: 65, priorVteTreatmentCompleted: true });
assert.equal(r.candidate?.dose, '150 mg');

r = evaluateDabigatranDoseCandidate({ ...base, indication: 'EXTENDED_VTE', crcl: 65, priorVteTreatmentCompleted: false });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, region: 'INDIA' });
assert.equal(r.candidate, null);
assert.equal(r.status, 'MANUAL_REVIEW_REQUIRED');

r = evaluateDabigatranDoseCandidate({ ...base, region: 'EU' });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, indication: 'LVT' });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, activeBleedingAnswers: [false, true] });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, activeBleedingAnswers: [false] });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, medicationReconciliationStatus: 'NOT_PERFORMED' });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, crclMethod: 'MDRD' });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, medications: ['rifampicin'], medicationReconciliationStatus: 'COMPLETE' });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, severeHypersensitivity: true });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, mechanicalHeartValve: true });
assert.equal(r.candidate, null);

r = evaluateDabigatranDoseCandidate({ ...base, triplePositiveAPS: true });
assert.equal(r.candidate, null);

console.log('PASS Phase 9H dabigatran candidate tests: 20 assertions');

const usInstructions = evaluateDabigatranDoseCandidate(base).candidate;
assert.match(usInstructions.instructions.join(' '), /capsule whole/);
assert.match(usInstructions.instructions.join(' '), /Assess renal function before treatment/);
assert.ok(usInstructions.sourceSections.includes('2.4, 2.5'));
