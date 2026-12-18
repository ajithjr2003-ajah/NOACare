/**
 * NOACare India — Stage 6 Clinical Release Qualification & Independent Review Package Generator
 *
 * Compiles machine-readable and human-readable executable clinical rule specifications,
 * exact citations, representative/complex/contraindication/DDI/switching cases, exact missing
 * evidence requests, reviewer discrepancy form template, and UNFILLED clinical sign-off.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  INDIA_HYBRID_EVIDENCE_RULES,
  AUTHENTICATED_EVIDENCE_INVENTORY,
  MISSING_EVIDENCE_REQUESTS,
  HYBRID_ENGINE_VERSION,
  getExecutableRuleSpecifications,
  generateEvidenceRuleImpactReport,
} from '../src/clinicalRules/indiaHybridEvidenceRegistry.mjs';
import { INDIA_BRAND_REGISTRY } from '../src/clinicalRules/indiaBrandRegistry.mjs';
import { getIndiaSwitchingCoverageMatrix } from '../src/components/indiaHybridSwitching.mjs';
import { getIndiaDdiCatalogSummary } from '../src/components/indiaHybridDdiRegistry.mjs';
import { CLINICAL_REFERENCE_MATRIX, runIndiaHybridComparison } from './india-hybrid-comparator.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');

export function buildClinicalReviewPackage() {
  const executableRuleSpecs = getExecutableRuleSpecifications();
  const nonExecutableRules = INDIA_HYBRID_EVIDENCE_RULES.filter((r) => !r.executable);
  const comparison = runIndiaHybridComparison();
  const switchingMatrix = getIndiaSwitchingCoverageMatrix();

  return {
    packageType: 'INDEPENDENT_CLINICAL_RELEASE_QUALIFICATION_PACKAGE',
    engineVersion: HYBRID_ENGINE_VERSION,
    generatedDate: '2026-12-18',
    developmentFreezeStatus: {
      freezeRecommended: true,
      rationale: 'No additional controlled Indian manufacturer PDFs are publicly obtainable for REQ_IN_EDOXABAN_01, REQ_IN_RIVAROXABAN_PE_02, or REQ_IN_PRADAXA_CURRENCY_03; all actionable Stage 7 rule discrepancies, multidrug DDI rules, renal/hepatic edge checks, Sanoxaban UI removal, and backend security gates are complete. Await incoming manufacturer evidence or independent clinical reviewer feedback before further engine changes.',
    },
    engineeringVsClinicalSeparationNotice:
      'Automated software engineering validation verifies deterministic code execution only. Clinical accuracy and production prescribing activation require independent qualified physician/clinical pharmacist adjudication and signed release authorization.',
    executableRulesCount: executableRuleSpecs.length,
    nonExecutableHeldRulesCount: nonExecutableRules.length,
    executableRuleSpecifications: executableRuleSpecs,
    heldAndConflictingRules: nonExecutableRules.map((r) => ({
      ruleId: r.ruleId,
      activeIngredient: r.activeIngredient,
      applicableProductProfile: r.applicableProductProfile,
      indication: r.indication,
      treatmentPhase: r.treatmentPhase,
      conflictOrGapReason: r.eligibilityConditions,
      citation: `${r.sourceDocument} (${r.sourceRevisionDate})`,
      lifecycleStage: r.ruleLifecycleStage,
    })),
    authenticatedEvidenceInventory: AUTHENTICATED_EVIDENCE_INVENTORY,
    evidenceRuleImpactReport: generateEvidenceRuleImpactReport(),
    missingEvidenceRequests: MISSING_EVIDENCE_REQUESTS,
    indianBrandRegistryCount: INDIA_BRAND_REGISTRY.length,
    ddiCatalogSummary: getIndiaDdiCatalogSummary(),
    switchingMatrixSummary: {
      supportedEntityCount: switchingMatrix.supportedEntityCount,
      totalDirectedNonSelfPairs: switchingMatrix.totalDirectedNonSelfPairs,
      totalEvaluatedNoacPairs: switchingMatrix.totalEvaluatedPairs,
      excludedNonNoacCount: switchingMatrix.excludedNonNoacCount,
      executableIndiaPiCount: switchingMatrix.executableIndiaPiCount,
      partiallySupportedCount: switchingMatrix.partiallySupportedCount,
      referenceOnlyGapCount: switchingMatrix.referenceOnlyGapCount,
    },
    representativeAndComplexTestCases: {
      representativeRoutine: CLINICAL_REFERENCE_MATRIX.filter((c) => ['RM01_NVAF_STD_APIXABAN_RIVAROXABAN', 'RM02_NVAF_APIXABAN_2OF3_REDUCED', 'RM11_ACUTE_DVT_DAY5_AND_PE_HOLD'].includes(c.id)).map((c) => ({ id: c.id, category: c.category, expected: c.expect })),
      complexRenalAndUnit: CLINICAL_REFERENCE_MATRIX.filter((c) => ['RM04_RENAL_BOUNDARY_CRCL_29_9_DABIGATRAN_STOP', 'RM05_RENAL_BOUNDARY_CRCL_49_9_TO_50', 'RM14_UNIT_CONVERSION_LB_UMOL', 'RM15_WEIGHT_ABOVE_60KG_LB_BOUNDARY'].includes(c.id)).map((c) => ({ id: c.id, category: c.category, expected: c.expect })),
      contraindicationsAndStops: CLINICAL_REFERENCE_MATRIX.filter((c) => ['RM03_RENAL_BOUNDARY_CRCL_14_9', 'RM06_AGE_17_PEDIATRIC_HOLD', 'RM07_HEPATIC_CHILDPUGH_C_HOLD', 'RM08_ACTIVE_AND_UNKNOWN_BLEEDING'].includes(c.id)).map((c) => ({ id: c.id, category: c.category, expected: c.expect })),
      ddiAndBrandConflicts: CLINICAL_REFERENCE_MATRIX.filter((c) => ['RM09_DUAL_DDI_KETOCONAZOLE_ASPIRIN', 'RM12_UNSUPPORTED_LVT_SPECIALIST_REVIEW', 'RM13_VERIFIED_GENERIC_VS_UNRECOGNIZED_BRAND'].includes(c.id)).map((c) => ({ id: c.id, category: c.category, expected: c.expect })),
    },
    comparatorVerificationSummary: comparison.metrics,
    reviewerDiscrepancyFormTemplate: {
      instructions: 'Record any clinical disagreement between expected label outcome and engine output before sign-off.',
      entries: [
        {
          caseOrRuleId: null,
          ingredient: null,
          expectedClinicalRegimen: null,
          observedSoftwareOutput: null,
          discrepancySeverity: null,
          resolutionDecision: null,
        },
      ],
    },
    clinicalReviewerApproval: {
      clinicalReleaseAuthorized: false,
      status: 'CLINICAL_RELEASE_REVIEW_PENDING',
      physicianReviewerName: null,
      physicianRegistrationId: null,
      pharmacistReviewerName: null,
      pharmacistRegistrationId: null,
      reviewerSignature: null,
      adjudicationDate: null,
      adjudicationNotes: null,
    },
  };
}

if (process.argv[1] && import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const pkg = buildClinicalReviewPackage();
  const outPath = path.join(FRONTEND_ROOT, 'verification', 'india-hybrid-stage7', 'clinical-release-qualification-package.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ written: true, path: 'verification/india-hybrid-stage7/clinical-release-qualification-package.json', executableRules: pkg.executableRulesCount, missingEvidenceRequests: pkg.missingEvidenceRequests.length, clinicalReleaseAuthorized: pkg.clinicalReviewerApproval.clinicalReleaseAuthorized }, null, 2));
}
