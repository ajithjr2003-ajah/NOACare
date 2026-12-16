/**
 * Conservative medication-reconciliation state helpers for NOACare Step 4.
 *
 * COMPLETE requires at least one recorded medicine and no unresolved entries.
 * EMPTY_CONFIRMED requires an explicit clinician selection and an empty list.
 * An empty list alone never implies that reconciliation was completed.
 */

const text = (value) => typeof value === 'string' ? value.trim() : '';

export function countUnresolvedMedicationEntries(medications = []) {
  if (!Array.isArray(medications)) return 1;

  return medications.filter((medicine) => {
    const isRxNorm = medicine?.source === 'RxNorm' || Boolean(medicine?.rxnormId);

    if (isRxNorm) {
      const resolved =
        medicine?.ingredientResolutionStatus === 'resolved' &&
        Array.isArray(medicine?.ingredients) &&
        medicine.ingredients.length > 0 &&
        medicine.ingredients.every((ingredient) => text(ingredient?.name));
      return !resolved;
    }

    if (typeof medicine === 'string') return !text(medicine);
    return !text(medicine?.genericName || medicine?.name || medicine?.ingredient);
  }).length;
}

export function getEffectiveMedicationReconciliationStatus({
  selectedStatus = 'NOT_PERFORMED',
  medications = []
} = {}) {
  const status = text(selectedStatus || 'NOT_PERFORMED').toUpperCase();
  if (!Array.isArray(medications)) return 'INCOMPLETE';
  const entries = medications;
  const unresolvedCount = countUnresolvedMedicationEntries(entries);

  if (unresolvedCount > 0) return 'INCOMPLETE';

  if (status === 'EMPTY_CONFIRMED') {
    return entries.length === 0 ? 'EMPTY_CONFIRMED' : 'INCOMPLETE';
  }

  if (status === 'COMPLETE') {
    return entries.length > 0 ? 'COMPLETE' : 'INCOMPLETE';
  }

  if (status === 'INCOMPLETE') return 'INCOMPLETE';
  return 'NOT_PERFORMED';
}
