/**
 * NOACare 1.13 — Searchable Clinical Evidence Library Index.
 *
 * Projects the single authoritative `INDIA_HYBRID_EVIDENCE_RULES` and
 * `RETAINED_INDIA_EVIDENCE_GAPS` with zero duplicated evidence records.
 */

import { INDIA_HYBRID_EVIDENCE_RULES } from '../clinicalRules/indiaHybridEvidenceRegistry.mjs';
import { RETAINED_INDIA_EVIDENCE_GAPS } from '../utils/offlineEngineVersion.mjs';

export function queryEvidenceLibrary({ drug = '', indication = '', search = '' } = {}) {
  const drugFilter = String(drug ?? '').trim().toLowerCase();
  const indFilter = String(indication ?? '').trim().toUpperCase();
  const q = String(search ?? '').trim().toLowerCase();

  const rules = INDIA_HYBRID_EVIDENCE_RULES.filter((rule) => {
    if (drugFilter && !String(rule.activeIngredient || '').toLowerCase().includes(drugFilter)) return false;
    if (indFilter && String(rule.indication || '').toUpperCase() !== indFilter) return false;
    if (q) {
      const hay = `${rule.ruleId} ${rule.activeIngredient} ${rule.indication} ${rule.sourceDocument || ''} ${rule.jurisdiction || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).map((rule) => ({
    ruleId: rule.ruleId,
    activeIngredient: rule.activeIngredient,
    indication: rule.indication,
    treatmentPhase: rule.treatmentPhase,
    jurisdiction: rule.jurisdiction || 'INDIA',
    sourceDocument: rule.sourceDocument || 'Controlled reference pending',
    sourceRevisionDate: rule.sourceRevisionDate || null,
    evidenceVerificationStatus: rule.evidenceVerificationStatus,
    clinicalReviewStatus: rule.clinicalApprovalStatus || 'CLINICAL_RELEASE_REVIEW_PENDING',
  }));

  const gaps = RETAINED_INDIA_EVIDENCE_GAPS.filter((g) => {
    if (!q && !drugFilter) return true;
    const lower = g.toLowerCase();
    return (!drugFilter || lower.includes(drugFilter)) && (!q || lower.includes(q));
  });

  return {
    totalCatalogRules: INDIA_HYBRID_EVIDENCE_RULES.length,
    matchedCount: rules.length,
    rules,
    evidenceGaps: gaps,
  };
}
