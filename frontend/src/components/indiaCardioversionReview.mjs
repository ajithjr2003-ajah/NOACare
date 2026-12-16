// Conservative proposed local workflow; not a procedure clearance, prescription or India label.
export const INDIA_CARDIOVERSION_GUIDANCE = Object.freeze({
  title: '2024 ESC AF guideline, cardioversion recommendations',
  url: 'https://academic.oup.com/eurheartj/article/45/36/3314/7738779',
  scope: 'International guideline used for conservative documentary safety review; local clinical approval required.'
});
export const INDIA_CARDIOVERSION_FIELDS = Object.freeze([
  ['indiaCardioStableElective', 'Specialist confirms a stable elective procedure (not emergency cardioversion)'],
  ['indiaCardioTherapeuticHistory', 'At least 21 uninterrupted days of therapeutic anticoagulation verified, including adherence and no missed doses'],
  ['indiaCardioToeNegative', 'Pre-procedure TOE (TEE) report reviewed and intracardiac thrombus excluded'],
  ['indiaCardioNoKnownThrombus', 'No known unresolved intracardiac thrombus'],
  ['indiaCardioPost28Days', 'Specialist documented a plan for at least four weeks of uninterrupted post-procedure anticoagulation'],
  ['indiaCardioLongTermReview', 'Long-term stroke-risk based anticoagulation plan reviewed independently of rhythm outcome']
]);
export function indiaCardioversionReview(clinical = {}, drug, medicationHistory = {}) {
  const result = (status, issues, preProcedurePath = null, allowExistingInitiationCandidate = false) => ({status, issues, preProcedurePath, allowExistingInitiationCandidate, procedureAuthorized: false, requiresClinicianApproval: true});
  const requested = clinical?.cardioversionRequested;
  if (requested == null || ['', 'No', 'Unknown'].includes(requested)) return result('NOT_REQUESTED', []);
  if (requested !== 'Yes') return result('HELD', ['Cardioversion request must be recorded as Yes or No.']);
  const issues=[];
  if (clinical.indication !== 'NVAF') issues.push('Cardioversion module is scoped to NVAF only.');
  if (clinical.indiaCardioStableElective !== 'Yes') issues.push('Urgent, unstable or unverified cases require immediate specialist assessment outside this elective workflow.');
  if (clinical.indiaCardioNoKnownThrombus !== 'Yes') issues.push('Known or uncertain intracardiac thrombus status requires specialist review.');
  const history = clinical.indiaCardioTherapeuticHistory === 'Yes';
  if(history && (clinical.missedDoses==='Yes'||clinical.adherenceVerified==='No'||clinical.indiaCardioAdherence==='No'))issues.push('Resolve conflicting adherence and uninterrupted treatment history.');
  if (history && (medicationHistory?.missedDoses==='Yes'||['Partial','Poor','No'].includes(medicationHistory?.adherence))) {
    issues.push('Reconcile missed doses or poor adherence recorded in Medication Details with the uninterrupted history.');
  }
  const toe = clinical.indiaCardioToeNegative === 'Yes';
  if(toe && clinical.cardioversionImagingNegative==='No')issues.push('Reconcile contradictory imaging confirmations.');
  if(history && (clinical.cardioversionHistoryVerified==='No'||clinical.cardioversionAdherenceVerified==='No'))issues.push('Reconcile contradictory therapeutic history or adherence confirmations.');
  if(clinical.indiaCardioPost28Days==='Yes' && clinical.cardioversionPlanVerified==='No')issues.push('Reconcile contradictory post-procedure plan confirmations.');
  const path = toe ? 'TOE_GUIDED' : history ? 'VERIFIED_THERAPEUTIC_HISTORY' : null;
  if (!path) issues.push('Verify uninterrupted therapeutic anticoagulation for at least 21 days or a negative pre-procedure TOE.');
  if (clinical.indiaCardioPost28Days !== 'Yes') issues.push('Document specialist post-procedure anticoagulation plan for at least four weeks.');
  if (clinical.indiaCardioLongTermReview !== 'Yes') issues.push('Document long-term stroke-risk review.');
  if (issues.length) return result('HELD', issues, path);
  // Only the existing verified Indian Eliquis initiation pathway is eligible for its separate label gate.
  // A continuation/history-only pathway never generates an initiation/loading regimen.
  if (typeof drug !== 'string' || drug.trim().toLowerCase() !== 'apixaban') return result('DOCUMENTARY_ONLY', ['Product-specific procedural regimen not enabled; specialist review required.'], path);
  if (!toe || clinical.indiaCardioTherapeuticHistory !== 'No' || clinical.treatmentStatus !== 'Newly diagnosed') return result('DOCUMENTARY_ONLY', ['Existing initiation pathway requires a negative TOE, explicitly excluded prior three-week therapeutic history, and no ongoing/switching treatment.'], path);
  return result('EXISTING_LABEL_REVIEW_ONLY', [], path, true);
}
