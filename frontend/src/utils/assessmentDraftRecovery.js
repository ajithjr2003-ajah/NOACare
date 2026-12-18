/**
 * Recover a browser draft only when it belongs to the same database assessment
 * and was created against the exact current server version.
 */
export function recoverAssessmentDraft({
  serverAssessmentData, savedDraft, assessmentId, serverVersion, serverStep
}) {
  const matchesAssessment = Number.isSafeInteger(Number(assessmentId)) && Number(assessmentId) > 0 &&
    String(savedDraft?.databaseAssessmentId ?? '') === String(assessmentId ?? '');
  const draftVersion = Number(savedDraft?.assessmentVersion);
  const currentVersion = Number(serverVersion);
  const sameVersion = Number.isSafeInteger(draftVersion) && draftVersion > 0 &&
    Number.isSafeInteger(currentVersion) && draftVersion === currentVersion;
  const localData = savedDraft?.assessmentData;
  const hasLocalData = localData !== null &&
    typeof localData === 'object' && !Array.isArray(localData);
  const recoveredLocalDraft = Boolean(matchesAssessment && sameVersion && hasLocalData);
  const candidateStep = Number(savedDraft?.assessmentStep);
  const validCandidateStep = Number.isInteger(candidateStep) &&
    candidateStep >= 1 && candidateStep <= 5;

  return {
    assessmentData: recoveredLocalDraft ? localData : serverAssessmentData,
    assessmentStep: recoveredLocalDraft && validCandidateStep ? candidateStep : serverStep,
    recoveredLocalDraft
  };
}
