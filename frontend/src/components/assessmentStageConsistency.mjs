/** Cross-step workflow consistency, not a clinical dosing decision. */
export function initialSwitchSelection(initialData, clinicalInfo) {
  const saved = initialData?.isSwitching;
  if (saved === 'Yes' || saved === 'No') return saved;
  return clinicalInfo?.treatmentStatus === 'Switching anticoagulant' ? 'Yes' : 'No';
}

export function switchingIntentAgrees(clinicalInfo, isSwitching) {
  const status = clinicalInfo?.treatmentStatus;
  if (typeof status !== 'string' || ![
    'Newly diagnosed', 'Already on NOAC', 'Switching anticoagulant'
  ].includes(status)) return false;
  if (isSwitching !== 'Yes' && isSwitching !== 'No') return false;
  return (status === 'Switching anticoagulant') === (isSwitching === 'Yes');
}
