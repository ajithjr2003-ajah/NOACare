import { canonicalSwitchAgent, getAdditionalSwitchCriterion, matchSwitchPresentation, isIndiaFondaparinuxCriterion, isIndiaAfogatranCriterion, isIndiaExpertGuidanceCriterion, isIndiaSupexaCriterion, isIndiaSupexaVteCriterion, isIndiaSupexaFondaCriterion } from './switchingLabelCriteria.js';

// Resolve evidence readiness separately from the clinical timeline and INR check.
const norm = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';

export function normalizeSwitchingRegion(value) {
  const v = norm(value);
  if (['us', 'usa', 'united states', 'united states of america'].includes(v)) return 'USA';
  if (['eu', 'eea', 'europe', 'european union'].includes(v)) return 'EU';
  if (['in', 'india'].includes(v)) return 'INDIA';
  return 'UNSPECIFIED';
}

export function normalizeSwitchingDrug(value) {
  const v = norm(value);
  const aliases = {
    apixaban: 'Apixaban', eliquis: 'Apixaban',
    dabigatran: 'Dabigatran', 'dabigatran etexilate': 'Dabigatran', pradaxa: 'Dabigatran',
    rivaroxaban: 'Rivaroxaban', xarelto: 'Rivaroxaban',
    edoxaban: 'Edoxaban', savaysa: 'Edoxaban', lixiana: 'Edoxaban'
  };
  return Object.hasOwn(aliases, v) ? aliases[v] : '';
}

const manual = (reason, source = null) => ({
  status: 'MANUAL_REVIEW_REQUIRED',
  evidenceReady: false,
  actionable: false,
  automaticDose: false,
  automaticStartTime: false,
  automaticStopOrder: false,
  bridgingInstruction: false,
  clinicianReviewRequired: true,
  reason,
  source: source ? {
    region: source.region,
    drug: source.drug,
    authority: source.authority,
    revision: source.revision,
    section: source.section,
    sourceFile: source.sourceFile,
    sha256: source.sha256
  } : null
});

/**
 * Evidence-readiness gate for a directional Warfarin -> NOAC label record.
 * Required flags are explicit confirmations from a clinician/admin workflow;
 * this helper must not infer them from a drug name or region.
 *
 * evidenceMatrix: parsed Phase 10C switching-label-evidence-matrix.json
 * input: { region, currentAnticoagulant, newAnticoagulant, indication,
 *          productIdentityVerified, sourceRevisionVerified,
 *          indicationMappingVerified }
 */
export function resolveSwitchingSourceProfile(input = {}, evidenceMatrix = {}) {
  const region = normalizeSwitchingRegion(input.region);
  const currentAgent = canonicalSwitchAgent(input.currentAnticoagulant);
  const current = norm(currentAgent);
  const drug = normalizeSwitchingDrug(input.newAnticoagulant);
  const indication = norm(input.indication);

  if (region === 'UNSPECIFIED') return manual('Region is missing or unsupported.');
  const additional = getAdditionalSwitchCriterion(region, currentAgent, canonicalSwitchAgent(input.newAnticoagulant));
  if (additional) {
    const strengthMg = matchSwitchPresentation(additional, input.productName, input.productPresentation);
    if (isIndiaExpertGuidanceCriterion(additional) && indication !== 'nvaf') return manual('Indian expert transition comparison is limited to adult NVAF; exact source and target product eligibility require independent review.');
    if (isIndiaSupexaFondaCriterion(additional) && !['dvt','pe'].includes(indication)) return manual('Fondaparinux comparisons are scoped to adult DVT or PE only.');
    if (isIndiaSupexaCriterion(additional) && indication !== 'nvaf' && !(isIndiaSupexaVteCriterion(additional) && ['dvt','pe'].includes(indication))) return manual('Supexa OD comparison limited to adult NVAF and selected parenteral DVT/PE pathways; other indications require full plan review.');
    if (isIndiaAfogatranCriterion(additional) && indication !== 'nvaf') {
      return manual('AFOGATRAN comparison is limited to adult NVAF; VTE indication authorization remains unresolved.');
    }
    if (isIndiaFondaparinuxCriterion(additional) && !['dvt','pe'].includes(indication)) {
      return manual('This partial Indian fondaparinux timing comparison is scoped to documented adult DVT or PE only.');
    }
    if (!['nvaf', 'dvt', 'pe', 'vte', 'dvt/pe'].includes(indication) ||
        (additional.id === 'IN_VKA_TO_RIVAXA_VTE_INR' && indication === 'nvaf') || strengthMg === null ||
        input.productIdentityVerified !== true || input.sourceRevisionVerified !== true ||
        input.indicationMappingVerified !== true) {
      return manual(`Verify the exact ${additional.verifySide} ${additional.product.brand} adult presentation, current label and indication.`);
    }
    return {
      status: additional.mode === 'inr' ? 'EVIDENCE_PROFILE_MATCHED_INR_CRITERION_ONLY' : 'EVIDENCE_PROFILE_MATCHED_TIMING_CRITERION_ONLY',
      evidenceReady: true, actionable: false, automaticDose: false, automaticStartTime: false,
      automaticStopOrder: false, bridgingInstruction: false, clinicianReviewRequired: true,
      region, currentAnticoagulant: currentAgent, newAnticoagulant: drug || canonicalSwitchAgent(input.newAnticoagulant),
      indication: input.indication, profileId: additional.id, strengthMg,
      source: { authority: additional.label, section: additional.label, url: additional.url },
      ...(isIndiaExpertGuidanceCriterion(additional) ? { evidenceKind: 'INDIAN_EXPERT_GUIDANCE', notice: 'Indian expert guidance comparison only, not product-label authorization. Verify both actual products, residual exposure, local protocol and target eligibility.' } : { notice: 'Exact product-label comparison only. The prescriber must reconcile the transition plan and target eligibility.' })
    };
  }
  const euUfhLixiana = current === 'ufh' && region === 'EU' && drug === 'Edoxaban';
  const euScheduledLixiana = region === 'EU' && drug === 'Edoxaban' &&
    ['apixaban', 'dabigatran', 'rivaroxaban', 'lmwh'].includes(current);
  const euTiming = euUfhLixiana || euScheduledLixiana;
  if (current !== 'warfarin' && !euTiming) return manual('No executable evidence profile matches this direction.');
  if (!drug) return manual('Target anticoagulant is missing or unsupported.');
  if (!indication) return manual('Clinical indication is required for source-profile matching.');

  const rows = Array.isArray(evidenceMatrix.sources) ? evidenceMatrix.sources : [];
  const row = rows.find((r) => r.region === region && r.drug === drug);
  if (!row) return manual('No matching regional drug source record exists.');

  const euLixiana = region === 'EU' && drug === 'Edoxaban' &&
    row.decision === 'CONFIGURED_EU_LIXIANA_INR_CRITERION';
  const indiaEliquis = region === 'INDIA' && drug === 'Apixaban' &&
    row.decision === 'CONFIGURED_INDIA_ELIQUIS_INR_CRITERION';
  if (!indiaEliquis && !euLixiana && (region !== 'USA' || row.decision !== 'CURRENT_US_ENGINE_RULE')) {
    return manual(`Source disposition is ${row.decision}; this record is not enabled for switching evaluation.`, row);
  }

  if (euLixiana && (
    norm(input.productName) !== 'lixiana' ||
    !/^(30|60)\s*mg\s+film[- ]coated tablets?$/.test(norm(input.productPresentation)) ||
    !['nvaf', 'dvt', 'pe', 'vte', 'dvt/pe'].includes(indication)
  )) return manual('Confirm Lixiana 30 mg or 60 mg film-coated tablets and adult NVAF or VTE indication.', row);

  if (indiaEliquis && (
    !['pfizer india eliquis', 'eliquis'].includes(norm(input.productName)) ||
    !/^(2\.5|5)\s*mg\s+film[- ]coated tablets?$/.test(norm(input.productPresentation)) ||
    !['nvaf', 'dvt', 'pe', 'vte', 'dvt/pe'].includes(indication)
  )) return manual('Confirm Pfizer India Eliquis 2.5 mg or 5 mg film-coated tablets and adult NVAF or VTE indication.', row);

  if (input.productIdentityVerified !== true) {
    return manual('Exact marketed product identity/presentation has not been explicitly verified.', row);
  }
  if (input.sourceRevisionVerified !== true) {
    return manual('Current official source revision has not been explicitly verified.', row);
  }
  if (input.indicationMappingVerified !== true) {
    return manual('Indication mapping has not been explicitly verified for this assessment.', row);
  }

  // This is evidence readiness only, not a clinical decision or transition approval.
  return {
    status: euTiming ? 'EVIDENCE_PROFILE_MATCHED_TIMING_CRITERION_ONLY' : 'EVIDENCE_PROFILE_MATCHED_INR_CRITERION_ONLY',
    evidenceReady: true,
    actionable: false,
    automaticDose: false,
    automaticStartTime: false,
    automaticStopOrder: false,
    bridgingInstruction: false,
    clinicianReviewRequired: true,
    region,
    currentAnticoagulant: euUfhLixiana ? 'UFH' : euScheduledLixiana
      ? currentAgent : 'Warfarin',
    newAnticoagulant: drug,
    indication: input.indication,
    ...(euUfhLixiana ? { intervalMinutes: 240 } : euScheduledLixiana ? {} : { comparison: row.comparison, threshold: row.threshold }),
    ...(euLixiana ? {
      profileId: euUfhLixiana ? 'EU_LIXIANA_UFH_INTERVAL'
        : euScheduledLixiana ? 'EU_LIXIANA_NEXT_DOSE' : 'EU_LIXIANA_VKA_INR',
      strengthMg: Number(norm(input.productPresentation).slice(0, 2))
    } : indiaEliquis ? { profileId: 'INDIA_ELIQUIS_VKA_INR', strengthMg: Number(norm(input.productPresentation).split(/\s*mg/)[0]) } : {}),
    source: {
      authority: row.authority,
      revision: row.revision,
      section: row.section,
      sourceFile: row.sourceFile,
      sha256: row.sha256
    },
    notice: euUfhLixiana ? 'Evidence match for the continuous intravenous UFH cessation interval. Confirm the actual stop and planned transition times.'
      : euScheduledLixiana ? 'Evidence match for the next scheduled dose criterion. Verify the administration record and that the source dose will be omitted.' : 'Evidence-profile match only. The existing evaluator must independently validate INR/date and return clinician review. This does not authorise a transition.'
  };
}

export default resolveSwitchingSourceProfile;
