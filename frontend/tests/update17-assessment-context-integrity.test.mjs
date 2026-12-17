import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  candidateReviewContextIssue, interactionReviewContextIssue,
  reviewRegion, reviewIndication
} from '../src/components/assessmentReviewContext.mjs';
import { getDisplayableDoseCandidate } from '../src/components/doseCandidateDisplayGuard.js';

const context = () => ({ region: 'USA', indication: 'NVAF', drug: 'Apixaban' });
const candidate = () => ({
  drug: 'Apixaban', region: 'USA', indication: 'NVAF',
  dose: '5 mg', frequency: 'Twice daily', notAnOrder: true, requiresClinicianApproval: true
});
const review = () => ({
  checkedAnticoagulant: 'Apixaban', regulatoryRegion: 'USA', indication: 'NVAF',
  screeningStatus: 'COMPLETED', screeningCompleted: true, alerts: []
});
const displayable = c => ({
  status: 'DOSE_CANDIDATE_AVAILABLE_REQUIRES_CLINICIAN_APPROVAL',
  ddiScreeningStatus: 'COMPLETED',
  requiresClinicianApproval: true, automatedPrescribing: false, actionable: false,
  flags: [], candidate: c
});

test('Update17: a verified same-context candidate remains a review-only display', () => {
  const data = displayable(candidate());
  assert.equal(getDisplayableDoseCandidate(data)?.dose, '5 mg');
  assert.equal(candidateReviewContextIssue(data.candidate, context()), null);
  assert.equal(data.candidate.notAnOrder, true);
});
test('Update17: selecting a different NOAC makes the saved candidate stale', () => {
  assert.match(candidateReviewContextIssue(candidate(), { ...context(), drug: 'Rivaroxaban' }), /NOAC/);
});
test('Update17: a different prescribing region makes the saved candidate stale', () => {
  for (const region of ['EU', 'India', null, undefined, ['USA'], {toString: ()=>'USA'}])
    assert.match(candidateReviewContextIssue(candidate(), { ...context(), region }), /region/);
});
test('Update17: a different clinical indication makes the saved candidate stale', () => {
  for (const indication of ['DVT', 'PE', 'LVT', 'CAD', undefined, ['NVAF']])
    assert.match(candidateReviewContextIssue(candidate(), { ...context(), indication }), /indication/);
});
test('Update17: candidate identity cannot be supplied as array or coercing object', () => {
  for (const v of [['Apixaban'], {toString: ()=>'Apixaban'}, null, 1]) {
    assert.match(candidateReviewContextIssue({ ...candidate(), drug: v }, context()), /NOAC/);
    assert.match(candidateReviewContextIssue({ ...candidate(), region: v }, context()), /region/);
    assert.match(candidateReviewContextIssue({ ...candidate(), indication: v }, context()), /indication/);
  }
});
test('Update17: malformed candidate container cannot be considered bound', () => {
  for (const v of [null, undefined, ['x'], 'Apixaban', 15])
    assert.match(candidateReviewContextIssue(v, context()), /missing or malformed/);
});
test('Update17: current DDI screening remains matched when source is unchanged', () => {
  assert.equal(interactionReviewContextIssue(review(), context()), null);
});
test('Update17: a DDI screen for another drug is stale regardless of zero alerts', () => {
  assert.match(interactionReviewContextIssue(review(), { ...context(), drug: 'Edoxaban' }), /NOAC/);
});
test('Update17: a DDI screen for another region is stale regardless of zero alerts', () => {
  assert.match(interactionReviewContextIssue(review(), { ...context(), region: 'EU' }), /region/);
});
test('Update17: a DDI screen for another indication is stale regardless of zero alerts', () => {
  assert.match(interactionReviewContextIssue(review(), { ...context(), indication: 'DVT' }), /indication/);
});
test('Update17: a malformed DDI review is never treated as matched', () => {
  for (const v of [null, ['x'], 'completed', { checkedAnticoagulant: ['Apixaban'], regulatoryRegion: 'USA', indication: 'NVAF' }])
    assert.ok(interactionReviewContextIssue(v, context()));
});
test('Update17: valid documented region aliases match their canonical jurisdictions', () => {
  for (const [input, expected] of [['United States','USA'],['EEA','EU'],['India','INDIA'],['in','INDIA']])
    assert.equal(reviewRegion(input),expected);
  for (const malformed of [['India'], {toString: ()=>'India'}, 12, 'Australia']) assert.equal(reviewRegion(malformed),null);
});
test('Update17: DVT/PE collective candidate category remains valid for either active VTE', () => {
  for (const saved of ['DVT_PE','VTE','EXTENDED_VTE']) {
    for (const indication of ['DVT','PE'])
      assert.equal(candidateReviewContextIssue({ ...candidate(), indication: saved }, { ...context(), indication }),null);
  }
  assert.equal(reviewIndication('EXTENDED_VTE'),'VTE');
});
test('Update17: orthopedic label alias has exactly the same indication scope', () => {
  assert.equal(candidateReviewContextIssue({ ...candidate(), indication: 'ORTHOPAEDIC_VTE_PROPHYLAXIS' },
    { ...context(), indication: 'ORTHO_VTEP' }),null);
  assert.match(candidateReviewContextIssue({ ...candidate(), indication: 'ORTHO_VTEP' },
    { ...context(), indication: 'NVAF' }), /indication/);
});
test('Update17: conflicting candidate/context cannot bypass other clinical holds', () => {
  const unsafe = displayable(candidate());
  unsafe.flags.push({ severity: 'BLOCK' });
  assert.equal(getDisplayableDoseCandidate(unsafe),null);
  assert.equal(candidateReviewContextIssue(unsafe.candidate,context()),null);
});
test('Update17: Step 5 renders both stale DDI warning and suppresses unbound dose', () => {
  const ui = readFileSync(new URL('../src/components/AssessmentReviewResult.jsx', import.meta.url), 'utf8');
  assert.match(ui, /const candidate = savedContextIssue \? null : unboundCandidate/);
  assert.match(ui, /interactionReviewContextIssue\(result/);
  assert.match(ui, /role="alert"/);
  assert.match(ui, /savedContextIssue\s*\?/);
});
