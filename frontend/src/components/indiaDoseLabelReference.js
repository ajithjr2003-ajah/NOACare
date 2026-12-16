// Documentary reference only. Never used to generate a patient regimen.
export function getIndiaDoseLabelReference({ region, drug, profile, indication } = {}) {
  if (!['INDIA', 'IN'].includes(String(region || '').trim().toUpperCase()) ||
      String(drug || '').trim().toLowerCase() !== 'apixaban' ||
      profile !== 'PFIZER_INDIA_PI') return null;
  const key = String(indication || '').trim().toUpperCase();
  const rows = key === 'NVAF' ? [
    'Standard label regimen: 5 mg orally twice daily.',
    'Label reduction: 2.5 mg orally twice daily when at least two criteria apply: age 80 years or older, weight 60 kg or less, serum creatinine 1.5 mg/dL or higher.'
  ] : ['DVT', 'PE'].includes(key) ? [
    'Acute treatment label: 10 mg orally twice daily for the first 7 days, followed by 5 mg twice daily.',
    'Recurrence prevention label: 2.5 mg orally twice daily after completion of 6 months of anticoagulant treatment, when indicated.'
  ] : null;
  if (!rows) return null;
  return { rows, source: 'Pfizer India Eliquis PI, LPDELI042025, section 4.2, pages 2–4', referenceOnly: true, actionable: false, requiresClinicianApproval: true };
}
