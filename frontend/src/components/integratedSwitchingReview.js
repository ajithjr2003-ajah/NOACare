import { reviewSubmittedNoacPlan, supportsWarfarinToNoacPlan, supportsOralToOralPlan, supportsParenteralToNoacPlan, isActiveVtePlan } from './warfarinToNoacPlanReview.js';
import { canonicalSwitchAgent, getAdditionalSwitchCriterion, isIndiaFondaparinuxCriterion, isIndiaAfogatranCriterion, isIndiaOralGuidanceCriterion, isIndiaUfhGuidanceCriterion, isIndiaSupexaCriterion } from './switchingLabelCriteria.js';
import { getDisplayableDoseCandidate } from './doseCandidateDisplayGuard.js';
import { candidateReviewContextIssue, interactionReviewContextIssue } from './assessmentReviewContext.mjs';
const norm = value => typeof value === 'string' ? value.trim().toUpperCase() : '';
const blocking = value => /BLOCK|CONTRAINDICATED|CRITICAL|^HIGH$/.test(norm(value));
const info = value => ['INFO', 'INFORMATIONAL'].includes(norm(value));
const informationalAlert = alert => info(alert?.clinicalSeverity ?? alert?.severity) &&
  (alert?.severity == null || info(alert.severity));
export function gateSwitchingDoseCandidate(doseReview, switchingReview, isSwitching) {
  // Only an explicit 'No' bypasses switching review; missing/malformed state is held.
  if (isSwitching === 'No' || !doseReview?.candidate ||
      (isSwitching === 'Yes' && switchingReview?.status === 'REVIEW_REQUIRED' &&
       switchingReview.severity === 'REVIEW' && switchingReview.actionable === false &&
       switchingReview.automatedPrescribing === false && switchingReview.requiresClinicianApproval === true &&
       switchingReview.assessmentCompleteness === 'COMPLETE_SUBMITTED_PLAN_REVIEW')) {
    return doseReview;
  }
  return {
    ...doseReview,
    candidate: null, dose: null, frequency: null, doseGenerated: false,
    status: [switchingReview?.severity, switchingReview?.status, doseReview.status].some(blocking) ? 'BLOCK_AND_CLINICIAN_REVIEW' : 'MANUAL_REVIEW_REQUIRED',
    reason: 'Complete the integrated transition review before reviewing a target dose candidate.'
  };
}

export function integrateSwitchingReview({ switching, dose, ddi, target, assessedDrug, region, sourceProfile, currentAnticoagulant, indication, submittedPlan, pendingMedicationIssue } = {}) {
  if (!switching) return null;
  const reasons = [];
  const blocked = [switching.status, switching.severity, dose?.status].some(blocking) ||
    (Array.isArray(dose?.flags) && dose.flags.some(f => blocking(f?.severity) || blocking(f?.clinicalSeverity))) ||
    (Array.isArray(ddi?.alerts) && ddi.alerts.some(a => blocking(a?.clinicalSeverity) || blocking(a?.severity)));
  const candidate = getDisplayableDoseCandidate(dose);
  if (!norm(target) || norm(target) !== norm(assessedDrug) || (candidate && norm(candidate.drug) !== norm(target))) reasons.push('Target anticoagulant does not match the assessed drug.');
  if (!candidate) reasons.push('Target dose and frequency are not established for clinician review.');
  if (!norm(region) || (candidate && norm(candidate.region) !== norm(region))) reasons.push('Target regional profile is missing or mismatched.');
  if (ddi?.screeningStatus !== 'COMPLETED' || ddi?.screeningCompleted !== true || !Array.isArray(ddi?.alerts) || ddi.alerts.some(a => !informationalAlert(a))) reasons.push('DDI screening is incomplete or has unresolved alerts.');
  // India assessments must use the DDI result for this exact drug and clinical
  // indication. Even if the previous screen was completed, an unfinished
  // medication entry must not produce a completed transition review.
  if (['INDIA','IN'].includes(norm(region))) {
    if (pendingMedicationIssue) reasons.push('Reconcile the unfinished medicine before completing the transition assessment.');
    const ddiIssue = interactionReviewContextIssue(ddi,{region,indication,drug:target});
    if (ddiIssue) reasons.push(ddiIssue);
    if (ddi?.coverageIncomplete !== false || !Array.isArray(ddi?.coverageIssues) || ddi.coverageIssues.length > 0)
      reasons.push('Current medication interaction coverage has not been established.');
    if (candidate) {
      const candidateIssue = candidateReviewContextIssue(candidate,{region,indication,drug:target});
      if (candidateIssue) reasons.push(candidateIssue);
    }
  }
  const current = canonicalSwitchAgent(currentAnticoagulant);
  const additional = getAdditionalSwitchCriterion(norm(region), current, target);
  if (isIndiaUfhGuidanceCriterion(additional)) reasons.push('Indian expert-guidance IV UFH transition is a partial comparison only; no target regimen authorization.');
  if (isIndiaOralGuidanceCriterion(additional)) reasons.push('Indian expert-guidance oral transition is a partial comparison only; no target regimen authorization.');
  if (isIndiaFondaparinuxCriterion(additional)) reasons.push('Fondaparinux transition is a partial NOAC-label timing comparison only; verify the actual product and full clinical plan before any target regimen is displayed.');
  if (isIndiaSupexaCriterion(additional)) reasons.push('Supexa OD transition is a partial indication-scoped label comparison only; full regimen remains unverified.');
  if (isIndiaAfogatranCriterion(additional)) reasons.push('AFOGATRAN transition is a partial adult NVAF label comparison; the complete target regimen and clinical eligibility remain unverified.');
  const matchedAdditional = additional && sourceProfile?.profileId === additional.id &&
    [`${additional.id}_MET`, `${additional.id}_NOT_MET`].includes(switching.ruleCode);
  const additionalTiming = matchedAdditional && additional.mode !== 'inr';
  const lixianaTiming = norm(region) === 'EU' && (
    (current === 'UFH' && sourceProfile?.profileId === 'EU_LIXIANA_UFH_INTERVAL' &&
      ['EU_LIXIANA_UFH_INTERVAL_MET', 'EU_LIXIANA_UFH_INTERVAL_NOT_MET'].includes(switching.ruleCode)) ||
    (['Apixaban', 'Dabigatran', 'Rivaroxaban', 'LMWH'].includes(current) &&
      sourceProfile?.profileId === 'EU_LIXIANA_NEXT_DOSE' &&
      ['EU_LIXIANA_NEXT_DOSE_MET', 'EU_LIXIANA_NEXT_DOSE_NOT_MET'].includes(switching.ruleCode))
  );
  if (candidate && (lixianaTiming || matchedAdditional)) {
    const candidateIndication = norm(candidate.indication);
    const requested = norm(indication);
    const vte = ['DVT', 'PE', 'VTE', 'DVT_PE', 'DVT/PE'];
    const matches = candidateIndication === requested ||
      (vte.includes(candidateIndication) && vte.includes(requested));
    if (!matches) reasons.push('Target dose indication or phase does not match the submitted timing pathway.');
  }
  const expectedEvidenceStatus = lixianaTiming || additionalTiming
    ? 'EVIDENCE_PROFILE_MATCHED_TIMING_CRITERION_ONLY' : 'EVIDENCE_PROFILE_MATCHED_INR_CRITERION_ONLY';
  const indiaEliquisInr = norm(region) === 'INDIA' && current === 'Warfarin' && norm(target) === 'APIXABAN' &&
    sourceProfile?.profileId === 'INDIA_ELIQUIS_VKA_INR';
  if (indiaEliquisInr && ![2.5, 5].includes(sourceProfile.strengthMg)) {
    reasons.push('Verify the exact Pfizer India Eliquis tablet strength before assessing the submitted plan.');
  }
  const eligibleProfile = matchedAdditional || lixianaTiming || norm(region) === 'USA' || (
    norm(region) === 'EU' && sourceProfile?.profileId === 'EU_LIXIANA_VKA_INR' &&
    ['EU_LIXIANA_VKA_INR_MET', 'EU_LIXIANA_VKA_INR_NOT_MET'].includes(switching.ruleCode)
  ) || (
    norm(region) === 'INDIA' && sourceProfile?.profileId === 'INDIA_ELIQUIS_VKA_INR' &&
    ['INDIA_ELIQUIS_VKA_INR_MET', 'INDIA_ELIQUIS_VKA_INR_NOT_MET'].includes(switching.ruleCode) &&
    candidate?.sourceProfile === 'PFIZER_INDIA_PI'
  );
  if (candidate && norm(region) === 'EU' && (lixianaTiming || sourceProfile?.profileId === 'EU_LIXIANA_VKA_INR') &&
      norm(candidate.dose) !== norm(`${sourceProfile.strengthMg} mg`)) {
    reasons.push('Verified Lixiana tablet strength does not match the target dose candidate.');
  }
  if (candidate && matchedAdditional && additional.verifySide === 'target' && !isActiveVtePlan(indication)) {
    const doseMg = /^([0-9]+(?:\.[0-9]+)?) mg$/i.exec(candidate.dose || '');
    if (!doseMg || !additional.product.strengths.includes(sourceProfile.strengthMg) ||
        Number(doseMg[1]) !== sourceProfile.strengthMg) {
      reasons.push('Verified target presentation does not support the dose candidate.');
    }
  }
  if (sourceProfile?.status !== expectedEvidenceStatus ||
      sourceProfile.evidenceReady !== true || !eligibleProfile ||
      norm(sourceProfile.region) !== norm(region) || norm(sourceProfile.newAnticoagulant) !== norm(target) ||
      (!lixianaTiming && !additionalTiming && current !== 'Warfarin') || canonicalSwitchAgent(sourceProfile.currentAnticoagulant) !== current ||
      !norm(indication) || norm(sourceProfile.indication) !== norm(indication) ||
      sourceProfile.actionable !== false || sourceProfile.clinicianReviewRequired !== true) reasons.push('Switching evidence profile requires verification.');
  const reviewSubmittedPlan = current === 'Warfarin'
    ? supportsWarfarinToNoacPlan(norm(region), canonicalSwitchAgent(target), indication)
    : supportsOralToOralPlan(norm(region), current, canonicalSwitchAgent(target), indication) ||
      supportsParenteralToNoacPlan(norm(region), current, canonicalSwitchAgent(target), indication);
  if (reviewSubmittedPlan) {
    if (typeof switching.ruleCode !== 'string' || !switching.ruleCode.endsWith('_MET')) reasons.push('An applicable, verified switching criterion must be met.');
    reasons.push(...reviewSubmittedNoacPlan({ plan: submittedPlan, candidate, region: norm(region), current, target: canonicalSwitchAgent(target), indication, switching,
      verifiedTargetStrength: indiaEliquisInr || (matchedAdditional && additional.verifySide === 'target') ? sourceProfile.strengthMg : null }));
    const candidateIndication = norm(candidate?.indication);
    const requested = norm(indication);
    if (isActiveVtePlan(indication) ? ![requested, 'DVT_PE'].includes(candidateIndication) : candidateIndication !== 'NVAF') {
      reasons.push('The target candidate must match the submitted indication.');
    }
  }
  if (blocked) reasons.push('Target clinical safety or interaction findings require urgent prescriber review.');
  const hold = blocked || reasons.length > 0 || switching.status !== 'REVIEW_REQUIRED';
  return { ...switching,
    status: blocked ? 'BLOCK_AND_CLINICIAN_REVIEW' : hold ? 'MANUAL_REVIEW_REQUIRED' : switching.status,
    severity: blocked ? 'BLOCK' : hold ? 'REVIEW' : switching.severity,
    assessmentCompleteness: reviewSubmittedPlan && !hold ? 'COMPLETE_SUBMITTED_PLAN_REVIEW' : 'PARTIAL_OR_HELD',
    title: reviewSubmittedPlan && !hold ? 'Submitted transition plan assessed' : hold ? 'Integrated transition assessment held for review' : switching.title,
    message: hold ? `${reasons.join(' ')} Underlying switching check (not clearance): ${switching.message || ''}`
      : reviewSubmittedPlan ? `${switching.message} The submitted target regimen matches the eligible dose and frequency; follow-up timing and clinician confirmations are recorded.`
        : switching.message,
    action: `${blocked ? 'Transition assessment blocked; resolve the conflicting clinical findings with the prescriber. ' : ''}${reviewSubmittedPlan && !hold ? 'The responsible prescriber must sign off the submitted plan and reconfirm applicable results and safety at initiation.' : switching.action || ''} No automatic transition or prescription is authorised.`,
    integrationReasons: reasons, actionable: false, automatedPrescribing: false, requiresClinicianApproval: true
  };
}
