/**
 * NOACare India — Stage 5 Independent Clinical Review Package Generator
 *
 * Compiles every executable Indian dosing rule, exact citation, adjustment criteria,
 * contraindication, DDI restriction, switching matrix, expected test cases,
 * limitations, and remaining evidence conflicts alongside explicit BLANK clinical
 * reviewer approval fields (never fabricated).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { INDIA_HYBRID_EVIDENCE_RULES, AUTHENTICATED_EVIDENCE_INVENTORY, HYBRID_ENGINE_VERSION } from '../src/clinicalRules/indiaHybridEvidenceRegistry.mjs';
import { INDIA_BRAND_REGISTRY } from '../src/clinicalRules/indiaBrandRegistry.mjs';
import { getIndiaSwitchingCoverageMatrix } from '../src/components/indiaHybridSwitching.mjs';
import { CLINICAL_REFERENCE_MATRIX, runIndiaHybridComparison } from './india-hybrid-comparator.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');

export function buildClinicalReviewPackage() {
  const executableRules = INDIA_HYBRID_EVIDENCE_RULES.filter((r) => r.executable);
  const nonExecutableRules = INDIA_HYBRID_EVIDENCE_RULES.filter((r) => !r.executable);
  const comparison = runIndiaHybridComparison();
  const switchingMatrix = getIndiaSwitchingCoverageMatrix();

  return {
    packageType: 'INDEPENDENT_CLINICAL_REVIEW_PACKAGE',
    engineVersion: HYBRID_ENGINE_VERSION,
    generatedTimestamp: '2026-12-18',
    engineeringVsClinicalSeparationNotice:
      'Automated test suites verify deterministic software behavior only. Autonomous clinical prescribing release requires independent qualified clinician/pharmacist adjudication and signed institutional authorization.',
    executableRulesCount: executableRules.length,
    nonExecutableHeldRulesCount: nonExecutableRules.length,
    executableRules: executableRules.map((r) => ({
      ruleId: r.ruleId,
      activeIngredient: r.activeIngredient,
      applicableProductProfile: r.applicableProductProfile,
      indication: r.indication,
      treatmentPhase: r.treatmentPhase,
      requiredParameters: r.requiredInputs,
      dose: r.dose,
      frequency: r.frequency,
      adjustmentCriteria: r.eligibilityConditions,
      contraindications: r.contraindications,
      ddiRestrictions: r.interactionRestrictions,
      citation: `${r.sourceDocument} (${r.sourceRevisionDate}, ${r.sourcePage}, ${r.exactSourceSection})`,
      lifecycleStage: r.ruleLifecycleStage,
    })),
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
    indianBrandRegistryCount: INDIA_BRAND_REGISTRY.length,
    switchingMatrixSummary: {
      totalDirectedPairs: switchingMatrix.totalEvaluatedPairs,
      executableIndiaPiCount: switchingMatrix.executableIndiaPiCount,
      partiallySupportedCount: switchingMatrix.partiallySupportedCount,
      referenceOnlyGapCount: switchingMatrix.referenceOnlyGapCount,
    },
    expectedClinicalReferenceCases: CLINICAL_REFERENCE_MATRIX.map((c) => ({
      id: c.id,
      category: c.category,
      expected: c.expect,
    })),
    comparatorVerificationSummary: comparison.metrics,
    knownLimitations: [
      'Edoxaban (Supexa OD) lacks locally verified controlled manufacturer PI PDF (EDOXABAN-IN-GAP); zero autonomous or conditional numerical doses are emitted.',
      'Rivaroxaban acute PE remains held (BAYER 15/20 mg local §4.1 text omission + Rivaxa INDIA109 hold) despite CDSCO 02-Sep-2014 public notice.',
      'India Pradaxa PI on file is dated 03-Jan-2020; confirm current marketed capsule pack insert before production authorization.',
      'LVT and other off-label indications remain strictly REFERENCE_ONLY under specialist hematology/cardiology review.',
    ],
    clinicalReviewerApproval: {
      clinicalReleaseAuthorized: false,
      status: 'CLINICAL_RELEASE_REVIEW_PENDING',
      reviewerName: null,
      reviewerCredentials: null,
      reviewerSignature: null,
      adjudicationDate: null,
      adjudicationNotes: null,
    },
  };
}

if (process.argv[1] && import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const pkg = buildClinicalReviewPackage();
  const outPath = path.join(FRONTEND_ROOT, 'verification', 'india-hybrid-stage5', 'independent-clinical-review-package.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ written: true, path: 'verification/india-hybrid-stage5/independent-clinical-review-package.json', executableRules: pkg.executableRulesCount, heldRules: pkg.nonExecutableHeldRulesCount, clinicalReleaseAuthorized: pkg.clinicalReviewerApproval.clinicalReleaseAuthorized }, null, 2));
}
