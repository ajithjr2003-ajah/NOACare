// A medicine typed into the entry form has NOT been reconciled until added
// to the medication list. A completed screen must never omit that draft.
// Workflow integrity only — not a drug-interaction or prescribing rule.
const DEFAULT_TEXT = Object.freeze({
  name: '', dose: '', route: '', frequency: 'Once daily',
  duration: '', indication: '', category: 'Other', rxnormId: '',
  ingredientResolutionStatus: '', source: 'Manual'
});
const ARRAY_FIELDS = new Set(['ingredients', 'dosageForms']);
function pendingMedicationEntryIssue(entry, selectedRxNormId = '', selectedDrugDetails = null) {
  if (selectedRxNormId != null && selectedRxNormId !== '')
    return 'An RxNorm medication has been selected but not added to the reconciled list.';
  if (selectedDrugDetails != null)
    return 'Selected RxNorm medication details have not been added to the reconciled list.';
  if (entry == null) return null; // legacy completed assessments may omit this UI-only field
  if (typeof entry !== 'object' || Array.isArray(entry) || Object.getPrototypeOf(entry) !== Object.prototype && Object.getPrototypeOf(entry) !== null)
    return 'The pending medication entry is malformed and requires review.';
  for (const [key, value] of Object.entries(entry)) {
    if (Object.hasOwn(DEFAULT_TEXT, key)) {
      if (typeof value !== 'string' || value !== DEFAULT_TEXT[key])
        return 'A medication entry has not yet been added to the reconciled list.';
    } else if (ARRAY_FIELDS.has(key)) {
      if (!Array.isArray(value) || value.length !== 0)
        return 'Medication ingredient or formulation details remain uncommitted.';
    } else if (value != null && value !== '' && value !== false) {
      return 'The medication entry contains uncommitted or unrecognized details.';
    }
  }
  return null;
}

module.exports = { pendingMedicationEntryIssue };
