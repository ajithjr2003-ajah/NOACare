// UI-only mapping of one explicit prescriber choice to the existing engine
// flags. No selection, malformed data or a different assessment fails closed.
export function renalContinuationSelectionFlags(assessmentKey, selection) {
  const current = typeof assessmentKey === 'string' && assessmentKey.length > 0 &&
    selection?.key === assessmentKey;
  return {
    rivaroxabanRenalContinuationConfirmed: current && selection.choice === 'PK_REDUCTION',
    rivaroxabanRenalStandardConfirmed: current && selection.choice === 'STANDARD',
  };
}
