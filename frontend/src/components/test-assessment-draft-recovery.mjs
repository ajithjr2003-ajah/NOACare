import test from 'node:test';
import assert from 'node:assert/strict';
import { recoverAssessmentDraft } from '../utils/assessmentDraftRecovery.js';

const server = {
  patient: { patientId: 'SYNTHETIC-001', age: 49 },
  clinicalInfo: { indication: 'NVAF' },
  laboratoryVitals: { creatinine: 1.5 },
  medicationDetails: { candidateNoac: 'Apixaban' }
};

test('recovers local edits when assessment ID and version match', () => {
  const local = { ...server, patient: { ...server.patient, weight: 70 } };
  const result = recoverAssessmentDraft({
    serverAssessmentData: server,
    savedDraft: { databaseAssessmentId: 42, assessmentVersion: 6, assessmentStep: 4, assessmentData: local },
    assessmentId: 42, serverVersion: 6, serverStep: 3
  });
  assert.equal(result.recoveredLocalDraft, true);
  assert.equal(result.assessmentStep, 4);
  assert.equal(result.assessmentData.patient.weight, 70);
});

test('rejects a local draft from a different assessment', () => {
  const result = recoverAssessmentDraft({
    serverAssessmentData: server,
    savedDraft: { databaseAssessmentId: 41, assessmentVersion: 6, assessmentStep: 4, assessmentData: { patient: { age: 99 } } },
    assessmentId: 42, serverVersion: 6, serverStep: 3
  });
  assert.equal(result.recoveredLocalDraft, false);
  assert.equal(result.assessmentData, server);
  assert.equal(result.assessmentStep, 3);
});

test('rejects stale local edits when the server version advanced', () => {
  const result = recoverAssessmentDraft({
    serverAssessmentData: server,
    savedDraft: { databaseAssessmentId: 42, assessmentVersion: 5, assessmentStep: 4, assessmentData: { patient: { age: 99 } } },
    assessmentId: 42, serverVersion: 6, serverStep: 3
  });
  assert.equal(result.recoveredLocalDraft, false);
  assert.equal(result.assessmentData, server);
  assert.equal(result.assessmentStep, 3);
});

test('uses server step when local step is invalid', () => {
  const result = recoverAssessmentDraft({
    serverAssessmentData: server,
    savedDraft: { databaseAssessmentId: 42, assessmentVersion: 6, assessmentStep: 99, assessmentData: { ...server, patient: { age: 50 } } },
    assessmentId: 42, serverVersion: 6, serverStep: 3
  });
  assert.equal(result.recoveredLocalDraft, true);
  assert.equal(result.assessmentStep, 3);
  assert.equal(result.assessmentData.patient.age, 50);
});

test('uses server data when no usable local draft exists', () => {
  const result = recoverAssessmentDraft({
    serverAssessmentData: server, savedDraft: null,
    assessmentId: 42, serverVersion: 6, serverStep: 2
  });
  assert.equal(result.recoveredLocalDraft, false);
  assert.equal(result.assessmentData, server);
  assert.equal(result.assessmentStep, 2);
});

test('missing identifiers and zero versions cannot recover browser clinical values',()=>{
 for(const [assessmentId,serverVersion] of [[null,2],[0,2],[12,0]]) {
  const result=recoverAssessmentDraft({serverAssessmentData:server,assessmentId,serverVersion,serverStep:1,
   savedDraft:{databaseAssessmentId:assessmentId,assessmentVersion:serverVersion,assessmentStep:5,assessmentData:{patient:{age:99}}}});
  assert.equal(result.recoveredLocalDraft,false);
  assert.equal(result.assessmentData,server);
 }
});
