const DIALYSIS_MODALITIES = new Set(['INTERMITTENT_HEMODIALYSIS', 'PERITONEAL_DIALYSIS', 'CONTINUOUS_RENAL_REPLACEMENT', 'HD', 'PD', 'DIALYSIS', 'YES']);
const APIXABAN_RENAL_EVIDENCE = {
  usa: {
    document: 'FDA Eliquis prescribing information',
    section: '8.6; 12.3',
    url: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf#page=23',
    note: 'The FDA label describes pharmacokinetic extrapolation in ESRD. Comparable clinical benefit and bleeding outcomes have not been established.'
  },
  eu: {
    document: 'EMA Eliquis product information',
    section: '4.2; 4.4',
    url: 'https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf#page=69',
    note: 'The EMA label does not recommend use below CrCl 15 mL/min or on dialysis.'
  },
  india: {
    document: 'Pfizer India Eliquis prescribing information',
    section: '4.2; 5.2',
    url: 'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=4',
    note: 'The Pfizer India insert describes limited clinical data and pharmacokinetic extrapolation; verify exact product and indication.'
  }
};

function key(value) {
  return String(value ?? '').trim().toLowerCase();
}

// Explicit renal status normalization shared by the candidate, hybrid and
// documentary paths. Known positive dialysis evidence is never overridden by
// a negative answer elsewhere. Legacy absent fields remain distinguishable
// from explicitly unknown or contradictory data.
export function classifyRenalContext(labs = {}) {
  const modality = key(labs.renalReplacementStatus).toUpperCase();
  const stability = key(labs.renalFunctionStability).toUpperCase();
  const legacy = key(labs.onDialysis);
  const modalityPositive = DIALYSIS_MODALITIES.has(modality);
  const modalityNegative = ['NONE','NO'].includes(modality);
  const legacyPositive = labs.onDialysis === true || ['yes','true','1'].includes(legacy);
  const legacyNegative = labs.onDialysis === false || ['no','false','0'].includes(legacy);
  const dialysis = modalityPositive || legacyPositive;
  const unstable = ['UNSTABLE','AKI','ACUTE_KIDNEY_INJURY'].includes(stability);
  const conflict = (modalityPositive && legacyNegative) || (modalityNegative && legacyPositive);
  const unknownModality = labs.renalReplacementStatus != null && !modalityPositive && !modalityNegative;
  const unknownLegacy = labs.onDialysis != null && !legacyPositive && !legacyNegative;
  const unknownStability = labs.renalFunctionStability != null && stability !== 'STABLE' && !unstable;
  const unverified = unknownModality || unknownLegacy || unknownStability;
  return { dialysis, unstable, conflict, unverified,
    verifiedNonDialysis: !dialysis && !unverified && (modalityNegative || legacyNegative),
    stable: stability === 'STABLE' };
}

export function buildAdvancedRenalFlag({ drug, region, profile, labs = {} }) {
  const context = classifyRenalContext(labs);
  const crcl = labs.crcl == null || labs.crcl === '' ? NaN : Number(labs.crcl);
  const onDialysis = context.dialysis;
  const advanced = Number.isFinite(crcl) && crcl > 0 && crcl < 15;
  const unstable = context.unstable;
  const missing = context.unverified || context.conflict;

  if (!onDialysis && !advanced && !unstable && !missing) return null;
  const regionKey = key(region);
  const normalizedRegion = ['us', 'united states'].includes(regionKey) ? 'usa'
    : ['eea', 'europe', 'european union'].includes(regionKey) ? 'eu'
      : regionKey === 'in' ? 'india' : regionKey;
  const evidence = key(drug) === 'apixaban' && (normalizedRegion !== 'india' || profile === 'PFIZER_INDIA_PI')
    ? APIXABAN_RENAL_EVIDENCE[normalizedRegion] : undefined;
  const reason = context.conflict ? 'Recorded renal replacement answers disagree; a positive dialysis record is not cleared by another negative answer. Reconcile the actual modality.'
    : onDialysis ? 'Renal replacement therapy is recorded.'
    : advanced ? 'Unrounded Cockcroft–Gault CrCl is below 15 mL/min.'
      : unstable ? 'Renal function is recorded as unstable.'
        : 'Verify renal replacement status and stability before patient-specific dosing.';
  const plan = labs.renalSpecialistReviewStatus === 'REVIEW_DOCUMENTED'
    ? 'A specialist review is recorded. The non-routine plan still requires independent review and authorization.'
    : 'Document the specialist plan, applicable product/indication, renal trend, and monitoring before committing a therapy decision.';
  return {
    severity: 'REVIEW',
    code: onDialysis || advanced || unstable ? 'ADVANCED_RENAL_SPECIALIST_REVIEW' : 'RENAL_CONTEXT_UNVERIFIED',
    message: [reason, onDialysis || advanced || unstable ? evidence?.note : null, plan].filter(Boolean).join(' '),
    evidence: onDialysis || advanced || unstable ? evidence || null : null
  };
}
