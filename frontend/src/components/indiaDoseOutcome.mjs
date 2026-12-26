import { doseFlagCorrectionTarget } from './doseCorrectionNavigation.mjs';
import { indiaAuthorizationHold109 } from './indiaAuthorization109.mjs';
// Presentation only. Never manufactures a dose, modifies a clinical rule or approves a switch.
import { getDisplayableDoseCandidate } from './doseCandidateDisplayGuard.js';
import { candidateReviewContextIssue, interactionReviewContextIssue } from './assessmentReviewContext.mjs';
import { gateSwitchingDoseCandidate } from './integratedSwitchingReview.js';
const norm = value => typeof value === 'string' ? value.trim().toUpperCase() : '';
const info = value => ['INFO', 'INFORMATIONAL'].includes(norm(value));
const blocking = value => /BLOCK|CONTRAINDICAT|CRITICAL|^HIGH$/.test(norm(value));
const profileFor = drug => norm(drug)==='APIXABAN'?'PFIZER_INDIA_PI':norm(drug)==='RIVAROXABAN'?'RIVAXA':null;
const text = value => typeof value === 'string' && value.trim() ? value.trim() : '';
// Distinguish an evidence hold from missing medicine reconciliation. This is
// presentation only: neither the screen status nor any dose gate is relaxed.
export const indiaProductEvidenceOnlyDdiHold = (ddi) =>
  ['INDIA','IN'].includes(norm(ddi?.regulatoryRegion)) &&
  ddi?.screeningStatus === 'INCOMPLETE' && ddi?.screeningCompleted === false &&
  Array.isArray(ddi.coverageIssues) && ddi.coverageIssues.length === 1 &&
  ddi.coverageIssues[0] === 'INDIA_LABEL_CONFIRMATION_REQUIRED' &&
  Array.isArray(ddi.alerts) && ddi.alerts.length === 1 &&
  ddi.alerts[0]?.code === 'INDIA_LABEL_CONFIRMATION_REQUIRED' &&
  norm(ddi.alerts[0]?.severity) === 'REVIEW' &&
  (ddi.alerts[0]?.clinicalSeverity == null || norm(ddi.alerts[0].clinicalSeverity) === 'REVIEW');

export const indiaProductEvidenceHoldMessage =
  'Confirm the current Indian product information and exact applicable product. Medication reconciliation alone cannot resolve this evidence hold.';

export function indiaDoseOutcome({ region, indication, drug, profile, doseReview, ddi, switching, isSwitching, target, contextIssue, ddiContextIssue, switchContextIssue, replayChecks } = {}) {
  if (!['INDIA','IN'].includes(norm(region))) return null;
  // Saved assessments must reproduce the current engine output, not merely
  // match lightweight context fields. Step 4 uses freshly calculated reviews
  // and deliberately omits replayChecks; Step 5 supplies the full replay.
  if (replayChecks !== undefined) {
    if (replayChecks?.dose !== true) contextIssue ||= 'Repeat the current dose review: the saved result did not pass replay verification.';
    if (replayChecks?.ddi !== true) ddiContextIssue ||= 'Repeat medication reconciliation and DDI screening: the saved result did not pass replay verification.';
    if (replayChecks?.switching !== true) switchContextIssue ||= 'Repeat the switching review: the saved result did not pass replay verification.';
  }
  const issues = [];
  const issueActions = [];
  const add = (v, target='product') => { if (text(v) && !issues.includes(text(v))) { issues.push(text(v)); issueActions.push({message:text(v),target}); } };
  const flags = Array.isArray(doseReview?.flags) ? doseReview.flags : [];
  const alerts = Array.isArray(ddi?.alerts) ? ddi.alerts : [];
  const blocked = [doseReview?.status, switching?.status, switching?.severity].some(blocking) ||
    [...flags,...alerts].some(f=>blocking(f?.severity)||blocking(f?.clinicalSeverity));
  const ddiComplete = ddi?.screeningStatus === 'COMPLETED' && ddi?.screeningCompleted === true && ddi.coverageIncomplete === false && Array.isArray(ddi.coverageIssues) && ddi.coverageIssues.length === 0 && Array.isArray(ddi.alerts) && !ddiContextIssue && !interactionReviewContextIssue(ddi,{region,indication,drug});
  const unresolvedDdi = alerts.some(a=>!info(a?.clinicalSeverity??a?.severity)||(a?.severity!=null&&!info(a.severity)));
  const ddiStatus = !ddiComplete?'INCOMPLETE':unresolvedDdi?'REVIEW_REQUIRED':'SCREENED_NO_UNRESOLVED_ALERTS';
  const evidenceOnly = !ddiContextIssue && !interactionReviewContextIssue(ddi,{region,indication,drug}) &&
    indiaProductEvidenceOnlyDdiHold(ddi);
  if (evidenceOnly) add(indiaProductEvidenceHoldMessage);
  else {
    if (!ddiComplete) add('Complete or repeat medication reconciliation and DDI screening for the selected drug and indication.','medication');
    if (unresolvedDdi) add('Resolve the recorded drug interactions with the prescriber or pharmacist. Do not apply a blanket dose reduction.','medication');
  }
  add(ddiContextIssue,'medication');
  const switchComplete = isSwitching==='Yes' && ddiComplete && !unresolvedDdi && !switchContextIssue && norm(target)===norm(drug) && !!norm(target) &&
    switching?.status==='REVIEW_REQUIRED' && switching?.severity==='REVIEW' && switching?.actionable===false &&
    switching?.automatedPrescribing===false && switching?.requiresClinicianApproval===true && switching?.assessmentCompleteness==='COMPLETE_SUBMITTED_PLAN_REVIEW';
  const switchStatus = isSwitching==='No'?(switchContextIssue?'REVIEW_REQUIRED':'NOT_REQUESTED'):switchComplete?'SUBMITTED_PLAN_REVIEWED':isSwitching==='Yes'?'REVIEW_REQUIRED':'INTENT_REQUIRED';
  if (switchStatus==='INTENT_REQUIRED') add('Confirm whether anticoagulant switching is intended.','switching');
  if (switchStatus==='REVIEW_REQUIRED' && isSwitching==='Yes') {
    add('Complete the source/target product, treatment phase, last-dose history, applicable INR or timing checks, and submitted transition plan.','switching');
    if (Array.isArray(switching?.integrationReasons)) switching.integrationReasons.forEach(reason=>add(reason,'switching'));
  }
  add(switchContextIssue,'switching');
  const expected = profileFor(drug);
  if (!expected || profile!==expected) add('Confirm the applicable current Indian product evidence. Unresolved or unverified product rules cannot generate a patient regimen.');
  if (!['NVAF','DVT','PE'].includes(norm(indication))) add(norm(indication)==='LVT'?'LVT requires specialist-directed management; no automated dose or switch.':'Select an in-scope indication.','indication');
  add(contextIssue);
  for (const f of flags) if (!info(f?.severity)||(f?.clinicalSeverity!=null&&!info(f.clinicalSeverity))) add(text(f?.message)||'Resolve an incomplete clinical safety check.',doseFlagCorrectionTarget(f?.code));
  const c = getDisplayableDoseCandidate(gateSwitchingDoseCandidate(doseReview, switching, isSwitching));
  // Old completed records are retained, but a previously displayed acute-PE
  // candidate cannot establish present eligibility after the evidence hold.
  const authorizationHold=indiaAuthorizationHold109({region,drug,profile,indication,treatmentPhase:c?.treatmentPhase});
  if(authorizationHold)add(authorizationHold.message);
  const candidateIssue = c ? candidateReviewContextIssue(c,{region,indication,drug}) : null;
  add(candidateIssue);
  const candidate = !blocked && !issues.length && c && !candidateIssue ? c : null;
  if (!candidate) add(text(doseReview?.reason)||'Repeat the assessment after the required patient data and safety checks are available.');
  return {status:candidate?'CANDIDATE_FOR_CLINICIAN_REVIEW':blocked?'BLOCKED':'REVIEW_REQUIRED', dose:candidate?.dose??null,frequency:candidate?.frequency??null, candidate, ddiStatus,switchStatus,issues,issueActions,productEvidenceOnly:evidenceOnly,requiresClinicianApproval:true,actionable:false,automatedPrescribing:false};
}
