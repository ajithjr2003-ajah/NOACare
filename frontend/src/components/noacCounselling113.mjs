/**
 * NOACare 1.13 — Drug-Specific NOAC Patient Counselling Reference Module.
 *
 * Strictly separates general education and drug-specific prescribing
 * information across all four NOACs. Never transfers one NOAC's
 * missed-dose or food instructions to another NOAC.
 */

export const NOAC_COUNSELLING_CATALOG = Object.freeze({
  apixaban: Object.freeze({
    drug: 'Apixaban',
    evidenceStatus: 'VERIFIED_INDIAN_PI_REFERENCE',
    source: 'Pfizer India Eliquis LPDELI042025 §4.2, §4.4, §6.4',
    foodRequirement: 'May be taken with or without food.',
    administration: 'Swallow tablet whole with water. May be crushed and suspended in water/D5W or applesauce only if clinician confirms approved administration instruction.',
    missedDose: 'Take the missed dose immediately on the same day and resume twice-daily dosing. Do NOT take two doses at once.',
    storage: 'Store at room temperature away from moisture and out of reach of children.',
    bleedingWarnings: [
      'Unusual or prolonged bleeding (gums, nosebleeds, bruising)',
      'Red or dark brown urine; black, tarry, or bloody stools',
      'Coughing or vomiting blood',
      'Sudden severe headache, confusion, dizziness, or weakness',
    ],
    urgentReviewTriggers: 'Seek urgent medical care for severe/uncontrolled bleeding, major trauma/head injury, or symptoms of stroke/clot.',
    travelContinuity: 'Carry sufficient supply in original blister packaging plus anticoagulation alert card; maintain twice-daily schedule across time zones.',
    disclaimer: 'General educational reference — not a patient-specific prescribing order. Verify with responsible clinician.',
  }),
  rivaroxaban: Object.freeze({
    drug: 'Rivaroxaban',
    evidenceStatus: 'VERIFIED_INDIAN_INSERT_REFERENCE_PE_HOLD_RETAINED',
    source: 'Bayer India Xarelto / Abbott Rivaxa PI v5.0 §4.2, §4.4',
    foodRequirement: '15 mg and 20 mg tablets MUST be taken with food for adequate absorption. 10 mg (and 2.5 mg) may be taken with or without food.',
    administration: 'Take at roughly the same time(s) daily with a meal when prescribed 15 mg or 20 mg strengths.',
    missedDose: 'For 15 mg twice-daily acute VTE (days 1–21): take immediately to achieve 30 mg total daily intake (two 15 mg tablets may be taken together if needed). For once-daily regimens: take immediately the same day; do NOT double the next day dose.',
    storage: 'Keep in original blister pack at controlled room temperature.',
    bleedingWarnings: [
      'Unusual bruising, nosebleeds, or prolonged bleeding from cuts',
      'Pink, red, or cola-colored urine; black/tarry or bloody stools',
      'Coughing blood or vomit resembling coffee grounds',
      'Sudden severe headache, vision change, or weakness',
    ],
    urgentReviewTriggers: 'Seek urgent medical evaluation for active bleeding, head injury, new neurological symptoms, or suspected recurrent DVT/PE.',
    travelContinuity: 'Keep tablets in carry-on luggage with prescription copy; do not stop abruptly without clinician direction.',
    disclaimer: 'General educational reference — India acute PE indication hold remains active. Verify with responsible clinician.',
  }),
  dabigatran: Object.freeze({
    drug: 'Dabigatran',
    evidenceStatus: 'HISTORICAL_INDIAN_PI_REVERIFY_CURRENCY',
    source: 'Boehringer Ingelheim India Pradaxa PI rev 03-Jan-2020 §4.2, §6.4',
    foodRequirement: 'May be taken with or without food, with a full glass of water.',
    administration: 'Swallow capsule WHOLE. NEVER chew, crush, or open capsules (opening significantly increases drug exposure and bleeding risk).',
    missedDose: 'Take a missed capsule only if more than 6 hours remain before the next scheduled dose; if less than 6 hours remain, skip the missed dose. NEVER double the dose.',
    storage: 'Store ONLY in original moisture-protective blister/bottle — do NOT transfer into open weekly pill organizers.',
    bleedingWarnings: [
      'Severe indigestion, abdominal pain, or black/tarry stools (GI bleeding vigilance)',
      'Unusual bruising, bleeding gums, or nosebleeds',
      'Red or dark brown urine',
      'Severe headache, dizziness, or neurological deficit',
    ],
    urgentReviewTriggers: 'Seek urgent evaluation for uncontrolled bleeding, black stools, significant trauma, or acute illness causing dehydration/kidney drop.',
    travelContinuity: 'Keep capsules sealed in original moisture-barrier packaging; confirm renal follow-up plan before prolonged travel.',
    disclaimer: 'General educational reference — verify current Indian product insert and renal status (CrCl >=30 mL/min in India).',
  }),
  edoxaban: Object.freeze({
    drug: 'Edoxaban',
    evidenceStatus: 'EVIDENCE_GAP_CONTROLLED_INDIA_PI_PENDING',
    source: 'Zuventus Supexa OD public reference (controlled manufacturer PI PDF pending)',
    foodRequirement: 'Reference: once-daily administration with or without food (controlled Indian PI confirmation pending).',
    administration: 'Confirm exact administration instructions against current controlled Indian approved product insert before advising patients.',
    missedDose: 'Reference only (controlled Indian PI pending): typically take missed once-daily dose the same day; do NOT take a double dose the next day.',
    storage: 'Keep in original sealed blister pack away from heat and moisture (verify manufacturer pack label).',
    bleedingWarnings: [
      'Unusual bleeding, severe bruising, or prolonged bleeding from minor cuts',
      'Blood in urine or black/bloody stools',
      'Coughing or vomiting blood',
      'Sudden severe headache or neurological changes',
    ],
    urgentReviewTriggers: 'Seek urgent medical evaluation for active bleeding, head trauma, or stroke/VTE symptoms.',
    travelContinuity: 'Maintain adequate sealed supply and carry anticoagulation card; verify dosing instructions with prescribing clinician.',
    disclaimer: 'REFERENCE ONLY — Controlled Indian Edoxaban / Supexa OD PI PDF unavailable. Do not use as standalone prescribing instruction.',
  }),
});

export function getNoacCounselling(drugName) {
  const key = String(drugName ?? '').trim().toLowerCase();
  return NOAC_COUNSELLING_CATALOG[key] || null;
}

export function listAllNoacCounselling() {
  return Object.values(NOAC_COUNSELLING_CATALOG);
}
