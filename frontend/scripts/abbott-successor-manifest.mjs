// Current documentary-integration source verification; historical locks remain byte-exact.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const predecessorDigest = '4e51b96e81870b32af4e48924552bc90bc463e00996aa1662b87124b5413e528';
export const changedPaths = Object.freeze([
  'frontend/src/components/IndiaHybridCardsPanel.jsx',
  'frontend/src/components/indiaHybridAdaptiveEngine.mjs',
  'frontend/tests/release-successor-manifest.test.mjs',
  'frontend/tests/update30-unified-review.test.mjs',
]);
export const addedPaths = Object.freeze([
  'frontend/scripts/abbott-successor-manifest.mjs',
  'frontend/src/clinicalRules/indiaAbbottDabigatranEvidenceReview.mjs',
  'frontend/src/components/indiaAbbottDabigatranAuditedComparison.mjs',
  'frontend/src/components/indiaAbbottDabigatranResearchEngine.mjs',
  'frontend/tests/india-abbott-dabigatran-evidence-review.test.mjs',
  'frontend/tests/india-abbott-dabigatran-research-integration.test.mjs',
  'frontend/verification/abbott-dablexa-review/README.md',
  'frontend/verification/abbott-dablexa-review/stage4-7-regression.txt',
  'frontend/verification/abbott-dablexa-review/test-results.txt',
]);
export const guidelinesChangedPaths = Object.freeze([
  'frontend/scripts/abbott-successor-manifest.mjs',
  'frontend/src/components/workspaceReference.mjs',
  'frontend/src/components/workspaceReference.test.mjs',
]);
export const abbottManifestDigest='37ea67b1b836bfe189d982f2dfa53b4df44f90b93632e6d87e5fd2f2eac7e41d';
const abbottManifestPath='NOACare-1.06-Abbott-Source-Manifest.json';
export const doseHoldPresentationChangedPaths = Object.freeze([
  'frontend/scripts/abbott-successor-manifest.mjs',
  'frontend/src/components/MedicationDetails.jsx',
  'frontend/src/components/indiaDoseOutcome.mjs',
  'frontend/src/components/indiaDoseOutcome.test.mjs',
]);
const guidelinesManifestPath='NOACare-1.06-Abbott-Guidelines-Source-Manifest.json';
const guidelinesManifestDigest='546ae308c1f5abac02d6e4eae5767a67e9d6b7233a678c952fc60fb8721e8c42';
export const abbottPrimaryReferenceChangedPaths = Object.freeze([
  'frontend/scripts/abbott-successor-manifest.mjs',
  'frontend/src/components/IndiaIngredientReferencePanel.jsx',
  'frontend/src/components/indiaIngredientReference.mjs',
  'frontend/src/components/indiaIngredientReference.test.mjs',
]);
const dosePresentationManifestPath='NOACare-1.06-Dose-Hold-Presentation-Source-Manifest.json';
const dosePresentationManifestDigest='b9c9741bb089e2f307c250ab5a3bf284a2444a529b4d37bdda780149f0228022';
export const supexaReferenceChangedPaths = Object.freeze([
  'frontend/scripts/abbott-successor-manifest.mjs',
  'frontend/src/components/IndiaIngredientReferencePanel.jsx',
  'frontend/src/components/indiaIngredientReference.mjs',
  'frontend/src/components/indiaIngredientReference.test.mjs',
]);
const primaryManifestPath='NOACare-1.06-Abbott-Primary-Reference-Source-Manifest.json';
const primaryManifestDigest='557ae10800b5a2d9838099959c523c701402ed186a2ae22472fba5df00c2fb88';
export const fourDrugAuditChangedPaths=Object.freeze(['frontend/scripts/abbott-successor-manifest.mjs']);
export const fourDrugAuditAddedPaths=Object.freeze([
  'frontend/tests/india-four-drug-coverage-audit.test.mjs',
  'frontend/verification/india-four-drug-coverage-audit/results.json',
]);
const supexaManifestPath='NOACare-1.06-Supexa-Reference-Source-Manifest.json';
const supexaManifestDigest='66a14af6e3a292e8e9cc6b12fd46d9c59e8869224eb72c0b35d424d95ab6828e';
const auditManifestPath='NOACare-1.06-Four-Drug-Audit-Source-Manifest.json';
const auditManifestDigest='e1e2a1933b910591477c1267c5954df57567dd6a4c3bab9239fb5775d64f8ff2';
const renalManifestPath='NOACare-1.06-Renal-Continuation-UI-Source-Manifest.json';
export const renalUiChangedPaths=Object.freeze([
  'frontend/scripts/abbott-successor-manifest.mjs',
  'frontend/src/components/MedicationDetails.jsx',
  'frontend/tests/india-four-drug-coverage-audit.test.mjs',
]);
export const renalUiAddedPaths=Object.freeze([
  'frontend/src/components/renalContinuationSelection.mjs',
  'frontend/verification/india-renal-continuation-ui/results.json',
]);
const renalManifestDigest='80af625873d8f0d47032f1a36b261eb2f26244b2b81769197ac86318bc029b0c';
const apixabanReferenceManifestPath='NOACare-1.06-Apixaban-Renal-Reference-Source-Manifest.json';
export const apixabanReferenceChangedPaths=Object.freeze([
  'frontend/scripts/abbott-successor-manifest.mjs',
  'frontend/src/components/IndiaIngredientReferencePanel.jsx',
  'frontend/src/components/indiaIngredientReference.mjs',
  'frontend/src/components/indiaIngredientReference.test.mjs',
]);
export const apixabanReferenceAddedPaths=Object.freeze([
  'frontend/verification/india-apixaban-renal-reference/results.json',
]);
const apixabanReferenceManifestDigest='946a8de4e9875e787566a9650b97f8e28070a4872eee92ed77e67d919ed3e3ad';
const rivaroxabanReferenceManifestPath='NOACare-1.06-Rivaroxaban-Reviewed-Reference-Source-Manifest.json';
export const rivaroxabanReferenceChangedPaths=Object.freeze([
  'frontend/scripts/abbott-successor-manifest.mjs',
  'frontend/src/components/IndiaIngredientReferencePanel.jsx',
  'frontend/src/components/indiaIngredientReference.mjs',
  'frontend/src/components/indiaIngredientReference.test.mjs',
]);
export const rivaroxabanReferenceAddedPaths=Object.freeze([
  'frontend/verification/india-rivaroxaban-reviewed-reference/results.json',
]);
const rivaroxabanReferenceManifestDigest='21f6563436c229fde8f5cc381a9fe0d62e2412994890151fa8b3357b2d1f870c';
const ingredientFirstManifestPath='NOACare-1.06-Ingredient-First-Reference-Source-Manifest.json';
const ingredientFirstChangedPaths=[
 'frontend/scripts/abbott-successor-manifest.mjs',
 'frontend/src/components/MedicationDetails.jsx',
 'frontend/src/components/IndiaIngredientReferencePanel.jsx',
 'frontend/src/components/indiaIngredientReference.mjs',
 'frontend/src/components/indiaIngredientReference.test.mjs',
];
const ingredientFirstAddedPaths=[
 'frontend/src/components/indiaIngredientEvidenceConsensus.mjs',
 'frontend/verification/india-ingredient-first-reference/results.json',
];
const ingredientFirstManifestDigest='abd5afa408286fd8d48e9bb9df983f03d346a9c4dc0f43b29e7f8414c7b61a52';
const ingredientPairsManifestPath='NOACare-1.06-Ingredient-Oral-Pairs-Source-Manifest.json';
const ingredientPairsChangedPaths=[
 'frontend/scripts/abbott-successor-manifest.mjs',
 'frontend/src/components/indiaIngredientEvidenceConsensus.mjs',
 'frontend/src/components/indiaIngredientReference.test.mjs',
];
const ingredientPairsAddedPaths=['frontend/verification/india-ingredient-oral-pairs/results.json'];
const ingredientPairsManifestDigest='fb9d82193a903344eea2f9d8e5f30b9b395f0ce52efb664200f056f84a7f2639';
const ingredientDabVteManifestPath='NOACare-1.06-Ingredient-Dabigatran-VTE-Source-Manifest.json';
const ingredientDabVteChangedPaths=[
 'frontend/scripts/abbott-successor-manifest.mjs',
 'frontend/src/components/indiaIngredientEvidenceConsensus.mjs',
 'frontend/src/components/indiaIngredientReference.mjs',
 'frontend/src/components/IndiaIngredientReferencePanel.jsx',
 'frontend/src/components/indiaIngredientReference.test.mjs',
];
const ingredientDabVteAddedPaths=['frontend/verification/india-ingredient-dabigatran-vte/results.json'];
const ingredientDabVteManifestDigest='2791ab25f8ace6cab160fd1bbc29b8dcb40f89c309de4d589fe2fc77a935481c';
const ingredientRivaExtManifestPath='NOACare-1.06-Ingredient-Rivaroxaban-Extended-Source-Manifest.json';
const ingredientRivaExtChangedPaths=[
 'frontend/scripts/abbott-successor-manifest.mjs',
 'frontend/src/components/indiaIngredientEvidenceConsensus.mjs',
 'frontend/src/components/indiaIngredientReference.mjs',
 'frontend/src/components/IndiaIngredientReferencePanel.jsx',
 'frontend/src/components/indiaIngredientReference.test.mjs',
];
const ingredientRivaExtAddedPaths=['frontend/verification/india-ingredient-rivaroxaban-extended/results.json'];
const ingredientRivaExtManifestDigest='b81885cd4647818211e1bfd31bf7960345d21885786b52d1a90c116ee241b88a';
const ingredientEdoxRenalManifestPath='NOACare-1.06-Ingredient-Edoxaban-Preserved-Renal-Source-Manifest.json';
const ingredientEdoxRenalChangedPaths=[
 'frontend/scripts/abbott-successor-manifest.mjs',
 'frontend/src/components/indiaIngredientEvidenceConsensus.mjs',
 'frontend/src/components/indiaIngredientReference.mjs',
 'frontend/src/components/IndiaIngredientReferencePanel.jsx',
 'frontend/src/components/indiaIngredientReference.test.mjs',
];
const ingredientEdoxRenalAddedPaths=['frontend/verification/india-ingredient-edoxaban-preserved-renal/results.json'];
const ingredientEdoxRenalManifestDigest='3038199490deeb47a7917105e8496b812ae87f75b2f0887c19bbfca086f51fb6';
const ingredientDdiSwitchManifestPath='NOACare-1.06-Ingredient-DDI-Switching-Source-Manifest.json';
const ingredientDdiSwitchChangedPaths=[
 'frontend/scripts/abbott-successor-manifest.mjs',
 'frontend/src/components/indiaIngredientEvidenceConsensus.mjs',
 'frontend/src/components/indiaIngredientReference.test.mjs',
 'frontend/src/components/switchingReference.mjs',
 'frontend/src/components/SwitchingReference.jsx',
 'frontend/src/components/switchingReference.test.mjs',
 'frontend/src/components/indiaHybridSwitching.mjs',
 'frontend/tests/india-hybrid-stage7.test.mjs',
];
const ingredientDdiSwitchAddedPaths=['frontend/verification/india-ingredient-ddi-switching/results.json'];
const ingredientDdiSwitchManifestDigest='f0363fec7c16e9c4acbe54aa7583c6473b8175b9fcf60983198d413dbb9f2b97';
const ingredientDualOralManifestPath='NOACare-1.06-Ingredient-Dual-Oral-Review-Source-Manifest.json';
const ingredientDualOralChangedPaths=[
 'frontend/scripts/abbott-successor-manifest.mjs',
 'frontend/src/components/indiaIngredientEvidenceConsensus.mjs',
 'frontend/src/components/indiaIngredientReference.mjs',
 'frontend/src/components/IndiaIngredientReferencePanel.jsx',
 'frontend/src/components/indiaIngredientReference.test.mjs',
];
const ingredientDualOralAddedPaths=['frontend/verification/india-ingredient-dual-oral-review/results.json'];
const ingredientDualOralManifestDigest='866b66402071e11975fb9f1e7d392f19e0a79cacd00d9e3f3ce7c68fc6783cad';
const ingredientDabEdoxDdiManifestPath='NOACare-1.06-Ingredient-Dabigatran-Edoxaban-DDI-Review-Source-Manifest.json';
const ingredientDabEdoxDdiChangedPaths=[
 'frontend/scripts/abbott-successor-manifest.mjs',
 'frontend/src/components/indiaIngredientEvidenceConsensus.mjs',
 'frontend/src/components/IndiaIngredientReferencePanel.jsx',
 'frontend/src/components/indiaIngredientReference.test.mjs',
];
const ingredientDabEdoxDdiAddedPaths=['frontend/verification/india-ingredient-dabigatran-edoxaban-ddi-review/results.json'];
const ingredientDabEdoxDdiManifestDigest='49d8d0f9c108abbbbd0dc96855e14595e826f4ac88fbedada325fc1eee74aaff';
const ingredientApixRenalManifestPath='NOACare-1.06-Ingredient-Apixaban-Severe-Renal-Overlap-Source-Manifest.json';
const ingredientApixRenalChangedPaths=[
 'frontend/scripts/abbott-successor-manifest.mjs',
 'frontend/src/components/indiaIngredientEvidenceConsensus.mjs',
 'frontend/src/components/indiaIngredientReference.mjs',
 'frontend/src/components/IndiaIngredientReferencePanel.jsx',
 'frontend/src/components/indiaIngredientReference.test.mjs',
];
const ingredientApixRenalAddedPaths=['frontend/verification/india-ingredient-apixaban-severe-renal-overlap/results.json'];
const ingredientApixRenalManifestDigest='d13713b145964a24b89b9713ff8bc9f7ac4cdc331ba1aa2844f1b97e17df4c8a';
const ingredientMasterManifestPath='NOACare-1.06-Ingredient-India-Master-Readiness-Source-Manifest.json';
const ingredientMasterChangedPaths=[
 'frontend/scripts/abbott-successor-manifest.mjs',
];
const ingredientMasterAddedPaths=[
 'frontend/tests/india-ingredient-coverage-master.test.mjs',
 'frontend/verification/india-ingredient-master-readiness/results.json',
 'frontend/verification/india-ingredient-master-readiness/README.md',
];
const ingredientMasterManifestDigest='ae1b42dbcf4d3dfca226dfb6596d83916dce76e3fc27edb0ef25d1dc59a2005f';
const dabNvafManifestPath='NOACare-1.06-Ingredient-Dabigatran-NVAF-Overlap-Source-Manifest.json';
const dabNvafChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/indiaNamedDose105.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const dabNvafAddedPaths=["frontend/verification/india-ingredient-dabigatran-nvaf-overlap/results.json", "frontend/verification/india-ingredient-dabigatran-nvaf-overlap/README.md"];
const dabNvafManifestDigest='4f87a4ba0619ee66fc272a3c08cfaa1b95666c60946e50ef5d7e6942063b9498';
const vteRenalManifestPath='NOACare-1.06-Ingredient-VTE-Renal-Overlap-Source-Manifest.json';
const vteRenalChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/indiaNamedDose105.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const vteRenalAddedPaths=["frontend/verification/india-ingredient-vte-renal-overlap/results.json", "frontend/verification/india-ingredient-vte-renal-overlap/README.md"];
const vteRenalManifestDigest='1066be532a36a0bfc1acd0b91973065e477b64c914329dc842bd71af13c1b439';
const resolutionGuideManifestPath='NOACare-1.06-India-Dose-Resolution-Guide-Source-Manifest.json';
const resolutionGuideChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/AssessmentReviewResult.jsx", "frontend/src/components/IndiaDoseOutcomePanel.jsx", "frontend/src/components/MedicationDetails.jsx"];
const resolutionGuideAddedPaths=["frontend/src/components/indiaDoseResolutionGuide.mjs", "frontend/src/components/IndiaDoseResolutionGuide.jsx", "frontend/tests/india-dose-resolution-guide.test.mjs", "frontend/verification/india-dose-resolution-guide/README.md"];
const resolutionGuideManifestDigest='8411525556d4fc1df48cbb260fd04804a9aaf20a509bb8c45d4c631a96571bc2';
const edoxMaintenanceManifestPath='NOACare-1.06-Ingredient-Edoxaban-Maintenance-Clearance-Source-Manifest.json';
const edoxMaintenanceChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaMaintenanceReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs"];
const edoxMaintenanceAddedPaths=["frontend/verification/india-ingredient-edoxaban-maintenance-clearance/README.md"];
const edoxMaintenanceManifestDigest='158182f132f5ad89941871992333be0fc77e7772aaaa4deb3ad48048e66f4563';
const dabPairManifestPath='NOACare-1.06-Dabigatran-Studied-Pair-DDI-Source-Manifest.json';
const dabPairChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/indiaDdiEvidence92.mjs", "frontend/src/components/medicationInteractionChecker.js"];
const dabPairAddedPaths=["frontend/tests/india-dabigatran-studied-pairs.test.mjs", "frontend/verification/india-dabigatran-studied-pairs/README.md"];
const dabPairManifestDigest='17a3de975efd7991931c8b19052c375367a8b777df98557ec842cbf65cd33788';
const dabMaintenanceManifestPath='NOACare-1.06-Ingredient-Dabigatran-Maintenance-Source-Manifest.json';
const dabMaintenanceChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaMaintenanceReference.mjs", "frontend/src/components/indiaMaintenanceReference.test.mjs"];
const dabMaintenanceAddedPaths=["frontend/verification/india-ingredient-dabigatran-maintenance/README.md"];
const dabMaintenanceManifestDigest='965029d2de71113a154079d6c10304d102328c2734c47a7f2038fcd145025486';
const rivaHighManifestPath='NOACare-1.06-Ingredient-Rivaroxaban-High-Recurrence-Source-Manifest.json';
const rivaHighChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const rivaHighAddedPaths=["frontend/verification/india-ingredient-rivaroxaban-high-recurrence/README.md"];
const rivaHighManifestDigest='0a98d123541007b7c9ede4f2920b863616a863d4b0352b41609ff638bc7596cb';
const rivaModerateManifestPath='NOACare-1.06-Ingredient-Rivaroxaban-Moderate-Renal-Source-Manifest.json';
const rivaModerateChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const rivaModerateAddedPaths=["frontend/verification/india-ingredient-rivaroxaban-moderate-renal/README.md"];
const rivaModerateManifestDigest='edb4d17ae66a3ae1398d89fa138f037725d0f18aef02194c9de5ec810b19852e';
const workspaceRecoveryManifestPath='NOACare-1.06-Workspace-Load-Recovery-Source-Manifest.json';
const workspaceRecoveryChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/App.jsx"];
const workspaceRecoveryAddedPaths=["frontend/src/ui/WorkspaceLoadBoundary.jsx", "frontend/src/ui/workspaceRecovery.mjs", "frontend/tests/workspace-load-recovery.test.mjs", "frontend/verification/workspace-load-recovery/README.md"];
const workspaceRecoveryManifestDigest='82cb811896d3e5b9ba84142fbb43cc4e861381303e26f90ae17d584183ba5631';
const edoxNvafManifestPath='NOACare-1.06-Ingredient-Edoxaban-NVAF-Preserved-Clearance-Source-Manifest.json';
const edoxNvafChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaMaintenanceReference.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const edoxNvafAddedPaths=["frontend/verification/ingredient-edoxaban-nvaf-preserved-clearance/README.md"];
const edoxNvafManifestDigest='c4ee7890df89ce8def13d06483134d328897ce7d7706988c7267c5cca88c5f6c';
const doseCorrectionManifestPath='NOACare-1.06-Dose-Correction-Navigation-Source-Manifest.json';
const doseCorrectionChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/App.jsx", "frontend/src/components/AssessmentFrame.css", "frontend/src/components/AssessmentFrame.jsx", "frontend/src/components/AssessmentReviewResult.jsx", "frontend/src/components/ClinicalInfo.jsx", "frontend/src/components/IndiaDoseOutcomePanel.jsx", "frontend/src/components/IndiaDoseResolutionGuide.jsx", "frontend/src/components/LaboratoryVitals.jsx", "frontend/src/components/MedicationDetails.jsx", "frontend/src/components/PatientDetails.jsx", "frontend/src/components/indiaDoseOutcome.mjs", "frontend/src/components/indiaDoseResolutionGuide.mjs"];
const doseCorrectionAddedPaths=["frontend/src/components/DoseCorrectionLink.jsx", "frontend/src/components/doseCorrectionNavigation.mjs", "frontend/tests/dose-correction-navigation.test.mjs", "frontend/verification/dose-correction-navigation/README.md"];
const doseCorrectionManifestDigest='2c22ffd3a8b6392fbdf5510e5d92977c50f9ead4a9c8464ecf5f6ef0f4d576ec';
const highModerateManifestPath='NOACare-1.06-Ingredient-Rivaroxaban-High-Recurrence-Moderate-Renal-Source-Manifest.json';
const highModerateChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const highModerateAddedPaths=["frontend/verification/ingredient-rivaroxaban-high-recurrence-moderate-renal/README.md"];
const highModerateManifestDigest='6bfecbb04c93d59dcb4014ea75f22ecf09fa9f8652edc757d06be61b73ab478d';
const apixRivaDdiManifestPath='NOACare-1.06-Ingredient-Apixaban-Rivaroxaban-DDI-Source-Manifest.json';
const apixRivaDdiChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.test.mjs"];
const apixRivaDdiAddedPaths=["frontend/verification/ingredient-apixaban-rivaroxaban-ddi/README.md"];
const apixRivaDdiManifestDigest='eb0d06a7497382349810ba17ca1a1d611ba39ab3918764be75277e44628ccebe';
const newCaseManifestPath='NOACare-1.06-India-New-Case-Coverage-Source-Manifest.json';
const newCaseChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/MedicationDetails.jsx", "frontend/src/components/indiaDoseOutcome.mjs", "frontend/src/components/indiaDoseOutcome.test.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaSwitchPresentation.test.mjs", "frontend/src/components/integratedSwitchingReview.js", "frontend/src/components/integratedSwitchingReview.test.mjs", "frontend/tests/release-successor-manifest.test.mjs", "frontend/src/components/warfarinToNoacPlanReview.test.mjs", "frontend/src/components/test-phase11b-ui-to-engine.mjs", "frontend/scripts/clinical-evidence-audit.mjs", "frontend/tests/update24-evidence-inventory.test.mjs"];
const newCaseAddedPaths=["frontend/verification/india-new-case-coverage/README.md", "frontend/verification/india-new-case-coverage/checkout-baseline.json"];
const checkoutBaselinePath="frontend/verification/india-new-case-coverage/checkout-baseline.json";
const checkoutBaselineDigest="a9df5f31384cc567305fc10e3632da5af67147adf22c5f13ae096e9f199794cf";
const checkoutBaselineCommit="b73b952793372cb1c7e953cbd8703cf5d63471fe";
const resolutionNextManifestPath="NOACare-1.06-India-Assessment-Resolution-Source-Manifest.json";
const newCaseManifestDigest="2ac9b50a2ca577de501522911903d3cdf89e8970f36c1f257b95aa9dd44a63a3";
const resolutionNextChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/AssessmentReviewResult.jsx", "frontend/src/components/IndiaDoseResolutionGuide.jsx", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/MedicationDetails.jsx", "frontend/src/components/doseCorrectionNavigation.mjs", "frontend/src/components/indiaDoseOutcome.mjs", "frontend/src/components/indiaDoseOutcome.test.mjs", "frontend/src/components/indiaDoseResolutionGuide.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/tests/dose-correction-navigation.test.mjs", "frontend/tests/india-dose-resolution-guide.test.mjs"];
const resolutionNextAddedPaths=["frontend/verification/india-assessment-resolution/README.md"];
const overlapReplayManifestPath="NOACare-1.06-India-NVAF-Overlap-Replay-Source-Manifest.json";
const resolutionNextManifestDigest="40d1906a4520d599e72b5414680a4017d2c8de8951c531cfa2dcd6eddeb8ce47";
const overlapReplayChangedPaths=["backend/tests/indiaCandidateRecompute.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/indiaDoseResolutionGuide.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaSwitchRecompute117.mjs", "frontend/tests/india-dose-resolution-guide.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const overlapReplayAddedPaths=["frontend/verification/india-nvaf-overlap-replay/README.md"];
const studiedPairSwitchManifestPath="NOACare-1.06-India-Studied-Pair-Switch-Safety-Source-Manifest.json";
const overlapReplayManifestDigest="496db4391488aa1425f2d0fe2ae08167e3aae63f78d3f832c14622b6948fa300";
const studiedPairSwitchChangedPaths=["backend/tests/indiaSwitchManagement107.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaNamedDose105.mjs", "frontend/src/components/indiaSwitchManagement107.mjs", "frontend/src/components/indiaSwitchManagement107.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const studiedPairSwitchAddedPaths=["frontend/verification/india-studied-pair-switch-safety/README.md"];
const vteStudiedPairManifestPath="NOACare-1.06-India-VTE-Studied-Pair-Transition-Source-Manifest.json";
const studiedPairSwitchManifestDigest="934045eae423314b7802aa39b007d83d70c87b20abc7da4050795bb6cb702be3";
const vteStudiedPairChangedPaths=["backend/tests/indiaSwitchManagement107.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/MedicationDetails.jsx", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaNamedDose105.mjs", "frontend/src/components/indiaSwitchManagement107.mjs", "frontend/src/components/indiaSwitchManagement107.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const vteStudiedPairAddedPaths=["frontend/verification/india-vte-studied-pair-transition/README.md"];
const nvafMaintenanceTransitionManifestPath="NOACare-1.06-India-NVAF-Maintenance-Correction-Transition-Source-Manifest.json";
const vteStudiedPairManifestDigest="2ad5fe25155217a4bdbc0da02288645120d6bb800f45746ee6fd3bf04b2a0a55";
const nvafMaintenanceTransitionChangedPaths=["backend/tests/indiaSwitchManagement107.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/MedicationDetails.jsx", "frontend/src/components/doseCorrectionNavigation.mjs", "frontend/src/components/indiaDoseResolutionGuide.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaMaintenanceReference.mjs", "frontend/src/components/indiaNamedDose105.mjs", "frontend/src/components/indiaSwitchManagement107.mjs", "frontend/src/components/indiaSwitchManagement107.test.mjs", "frontend/tests/dose-correction-navigation.test.mjs", "frontend/tests/india-dose-resolution-guide.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const nvafMaintenanceTransitionAddedPaths=["frontend/verification/india-nvaf-maintenance-correction-transition/README.md"];
const backendByteRestoreManifestPath="NOACare-1.06-India-Backend-Release-Byte-Restoration-Source-Manifest.json";
const nvafMaintenanceTransitionManifestDigest="5eff4ccfaeaa6a8dccf7768b4bb08cf849a0d10f2c3ddb214159ff88696b6f14";
const backendByteRestoreChangedPaths=["backend/migrations/001_schema_migrations.sql", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/tests/release-successor-manifest.test.mjs"];
const backendByteRestoreAddedPaths=[".gitattributes", "frontend/verification/india-backend-release-byte-restoration/README.md"];
const reducedEdoxManifestPath="NOACare-1.06-India-Reduced-Edoxaban-Co-Medicine-Transition-Source-Manifest.json";
const backendByteRestoreManifestDigest="607b5bf02465044cd54fdcf4b7c0b75bda71a9dfdb69c91d0ac6880e50579143";
const reducedEdoxChangedPaths=["backend/tests/indiaSwitchManagement107.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/MedicationDetails.jsx", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaMaintenanceReference.mjs", "frontend/src/components/indiaSwitchManagement107.mjs", "frontend/src/components/indiaSwitchManagement107.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const reducedEdoxAddedPaths=["frontend/verification/india-reduced-edoxaban-co-medicine-transition/README.md"];
const extendedVteDigoxinManifestPath="NOACare-1.06-India-Extended-VTE-Digoxin-VKA-Source-Manifest.json";
const reducedEdoxManifestDigest="a1fbe42038c580899576d8722172cb2f8c17aac994fe3b2a5822e325943d6a87";
const extendedVteDigoxinChangedPaths=["backend/tests/indiaSwitchManagement107.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/MedicationDetails.jsx", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaSwitchManagement107.mjs", "frontend/src/components/indiaSwitchManagement107.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const extendedVteDigoxinAddedPaths=["frontend/verification/india-extended-vte-digoxin-vka/README.md"];
const dabExtendedConductionManifestPath="NOACare-1.06-India-Dabigatran-Extended-Digoxin-Conduction-Heparin-Source-Manifest.json";
const extendedVteDigoxinManifestDigest="2e6b8adf0e955326d0dd484447469e3530436a24676463eaec4e703170c0ac89";
const dabExtendedConductionChangedPaths=["backend/tests/indiaSwitchManagement107.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/MedicationDetails.jsx", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaNamedDose105.mjs", "frontend/src/components/indiaSwitchManagement107.mjs", "frontend/src/components/indiaSwitchManagement107.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const dabExtendedConductionAddedPaths=["frontend/verification/india-dabigatran-extended-digoxin-conduction-heparin/README.md"];
const renalCoMedManifestPath="NOACare-1.06-India-Renal-CoMedication-Recurrence-Heparin-Source-Manifest.json";
const dabExtendedConductionManifestDigest="3be0ae70c2d7d2cd3daeeb1aac2d65af24e2846cac91047c4ea6e7b195a8fc37";
const renalCoMedChangedPaths=["backend/tests/indiaSwitchManagement107.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/MedicationDetails.jsx", "frontend/src/components/doseCorrectionNavigation.mjs", "frontend/src/components/indiaDoseResolutionGuide.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaSwitchManagement107.mjs", "frontend/src/components/indiaSwitchManagement107.test.mjs", "frontend/tests/india-dose-resolution-guide.test.mjs"];
const renalCoMedAddedPaths=["frontend/verification/india-renal-comedication-recurrence-heparin/README.md"];
const rivaExtendedPairManifestPath="NOACare-1.06-India-Rivaroxaban-Extended-Pair-Trimethoprim-Switch-Source-Manifest.json";
const renalCoMedManifestDigest="10b518f2ae8d4248fda48885af8b17b2cb50f5703f9dd61199a3c458521145e2";
const rivaExtendedPairChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/MedicationDetails.jsx", "frontend/src/components/doseCorrectionNavigation.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/src/components/indiaSwitchManagement107.mjs", "frontend/src/components/indiaSwitchManagement107.test.mjs", "frontend/tests/dose-correction-navigation.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const rivaExtendedPairAddedPaths=["frontend/verification/india-rivaroxaban-extended-pair-trimethoprim-switch/README.md"];
const acOverlapManifestPath="NOACare-1.06-India-Anticoagulant-Overlap-Correction-Source-Manifest.json";
const rivaExtendedPairManifestDigest="b691eecd4976b53286838c6e2aba59f2c19b507499e6d5bd7ec0b394a6f35126";
const acOverlapChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const acOverlapAddedPaths=["frontend/verification/india-anticoagulant-overlap-correction/README.md"];
const hepaticSnapshotManifestPath="NOACare-1.06-India-Hepatic-Snapshot-Integrity-Source-Manifest.json";
const acOverlapManifestDigest="5aff3664da3bc20446d017607c25fd53f7804ccd5c2bbc7a013c4adb184705f5";
const hepaticSnapshotChangedPaths=["backend/tests/indiaCurrentReview104.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/LaboratoryVitals.jsx", "frontend/src/components/childPughCalculator.mjs", "frontend/src/components/doseCorrectionNavigation.mjs", "frontend/src/components/indiaDoseResolutionGuide.mjs", "frontend/src/components/indiaHybridAdaptiveEngine.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/noacClinicalRuleAdapter.js", "frontend/src/components/test-childPughCalculator.mjs", "frontend/tests/dose-correction-navigation.test.mjs", "frontend/tests/india-dose-resolution-guide.test.mjs", "frontend/tests/india-hybrid-stage7.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const hepaticSnapshotAddedPaths=["frontend/verification/india-hepatic-snapshot-integrity/README.md"];
const renalContextManifestPath="NOACare-1.06-India-Renal-Context-Integrity-Source-Manifest.json";
const hepaticSnapshotManifestDigest="4f58bf145058262d293fc4f38d106fbaffe6c9161d0babbfc8c23171f3754f79";
const renalContextChangedPaths=["backend/tests/indiaCurrentReview104.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/clinicalRules/advancedRenalReview.js", "frontend/src/components/doseCorrectionNavigation.mjs", "frontend/src/components/indiaAbbottDabigatranAuditedComparison.mjs", "frontend/src/components/indiaDoseResolutionGuide.mjs", "frontend/src/components/indiaHybridAdaptiveEngine.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaSwitchManagement107.mjs", "frontend/src/components/indiaSwitchManagement107.test.mjs", "frontend/tests/advanced-renal-review.test.mjs", "frontend/tests/dose-correction-navigation.test.mjs", "frontend/tests/india-dose-resolution-guide.test.mjs", "frontend/tests/india-hybrid-stage7.test.mjs", "frontend/tests/india-ingredient-coverage-master.test.mjs"];
const renalContextAddedPaths=["frontend/verification/india-renal-context-integrity/README.md"];
const medSwitchManifestPath="NOACare-1.06-India-Medication-Switch-Integrity-Source-Manifest.json";
const renalContextManifestDigest="3e8f146ed0d38065e3a3f30eee5f8dfe93189e34953e1ec563e71fadbe721cdf";
const medSwitchChangedPaths=["backend/tests/indiaHybridServerVerification.test.cjs", "backend/validation/indiaHybridServerVerifier.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/scripts/india-hybrid-3000-matrix.mjs", "frontend/src/components/indiaHybridAdaptiveEngine.mjs", "frontend/src/components/indiaHybridDdiRegistry.mjs", "frontend/src/components/indiaHybridSwitching.mjs", "frontend/tests/india-hybrid-stage7.test.mjs"];
const medSwitchAddedPaths=["frontend/verification/india-medication-switch-integrity/README.md"];
const moderatePairManifestPath="NOACare-1.06-India-Moderate-Renal-Co-Medication-Source-Manifest.json";
const medSwitchManifestDigest="c762cce104b2891dce597eb3f15c070bad466a950d11f6ac85c957701a23eb97";
const moderatePairChangedPaths=["backend/tests/indiaHybridServerVerification.test.cjs", "frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaIngredientReferencePanel.jsx", "frontend/src/components/indiaHybridAdaptiveEngine.mjs", "frontend/src/components/indiaHybridSwitching.mjs", "frontend/src/components/indiaIngredientEvidenceConsensus.mjs", "frontend/src/components/indiaIngredientReference.mjs", "frontend/src/components/indiaIngredientReference.test.mjs", "frontend/tests/india-hybrid-stage7.test.mjs"];
const moderatePairAddedPaths=["frontend/verification/india-moderate-renal-co-medication/README.md"];
const ddiSwitchCompletionManifestPath="NOACare-1.06-India-DDI-Switching-Completion-Source-Manifest.json";
const moderatePairManifestDigest="ec090ab9dde925fc547d18186101a085a48d07ddbf5c070d980c351895cee9b1";
const ddiSwitchCompletionChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs","frontend/src/components/indiaHybridAdaptiveEngine.mjs","frontend/src/components/indiaHybridDdiRegistry.mjs","frontend/src/components/indiaHybridSwitching.mjs"];
const ddiSwitchCompletionAddedPaths=["frontend/scripts/india-master-12600-validation.mjs","frontend/src/components/indiaClinicalEngineCompletion.test.mjs","frontend/verification/india-ddi-switching-completion/README.md","frontend/verification/india-ddi-switching-completion/results.json"];
const workflowManifestPath="NOACare-1.07-Workflow-Overview-Source-Manifest.json";
const workflowBaselineDigest="8c41525d86c9bc310f3fffac54cee5559d00a1d1f1e8a606f72620c75c9e9972";
const workflowChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/components/IndiaHybridCardsPanel.css", "frontend/src/components/IndiaHybridCardsPanel.jsx", "frontend/src/components/MedicationDetails.jsx"];
const workflowAddedPaths=["frontend/src/components/clinicalWorkflowOverview.mjs", "frontend/src/components/clinicalWorkflowOverview.test.mjs", "frontend/verification/workflow-overview-107/README.md"];
const clinicalWorkspaceManifestPath="NOACare-1.07-Clinical-Workspace-Source-Manifest.json";
const clinicalWorkspaceBaselineDigest="d64469538568f2b6c30223540f42c44a55fd4022016c2e4dff00a6af4f33d7c3";
const clinicalWorkspaceChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/Dashboard.jsx", "frontend/src/components/AssessmentReviewResult.jsx"];
const clinicalWorkspaceAddedPaths=["frontend/src/components/ClinicalWorkspaceOverview.css", "frontend/src/components/ClinicalWorkspaceOverview.jsx", "frontend/src/components/clinicalWorkspaceOverview.mjs", "frontend/src/components/clinicalWorkspaceOverview.test.mjs", "frontend/verification/clinical-workspace-overview-107/README.md"];
const validation108ManifestPath="NOACare-1.08-Clinical-Validation-Source-Manifest.json";
const validation108BaselineDigest="29b17bcf167bc78ed334eb1e0e26f326e0184915ba8953e7f4496f39c15c7e94";
const validation108ChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs"];
const validation108AddedPaths=["backend/tests/clinicalInputValidation108.test.cjs","backend/validation/clinicalInputValidation108.cjs","frontend/src/components/clinicalInputValidation108.mjs","frontend/src/components/clinicalInputValidation108.test.mjs","frontend/verification/clinical-input-validation-108/README.md"];
const brandNav109ManifestPath="NOACare-1.09-Brand-Navigation-Source-Manifest.json";
const brandNav109BaselineDigest="bb30e1e7136a71f59f9185cb24ea5e847e676b8a40139dccd33efed780f187c8";
const brandNav109ChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs","frontend/src/App.jsx","frontend/src/Dashboard.css","frontend/src/components/AssessmentFrame.css"];
const brandNav109AddedPaths=["frontend/src/utils/saveBeforeDashboard.mjs","frontend/src/utils/saveBeforeDashboard.test.mjs"];
const brandExit110ManifestPath="NOACare-1.10-Clickable-Brand-Exit-Source-Manifest.json";
const brandExit110BaselineDigest="53d1da9a0e7875193af40744abe57c2657f8d499aec5e3cee2d012fe269fc364";
const brandExit110ChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs","frontend/src/App.jsx","frontend/src/components/AssessmentFrame.css","frontend/src/components/AssessmentFrame.jsx","frontend/src/utils/saveBeforeDashboard.test.mjs"];
const brandExit110AddedPaths=[];
const offlinePwa111ManifestPath="NOACare-1.11-Offline-PWA-Source-Manifest.json";
const offlinePwa111BaselineDigest="2d3b78a68456932557b702cfa19b03605904f0c4d06d3f916efba11d88d20da6";
const offlinePwa111ChangedPaths=["frontend/index.html","frontend/scripts/abbott-successor-manifest.mjs","frontend/src/components/AssessmentFrame.css","frontend/src/components/AssessmentFrame.jsx","frontend/src/utils/saveBeforeDashboard.test.mjs"];
const offlinePwa111AddedPaths=["frontend/public/manifest.webmanifest","frontend/public/sw.js","frontend/src/components/ConnectionStatusBadge.css","frontend/src/components/ConnectionStatusBadge.jsx","frontend/src/utils/offlineEncryptedVault.mjs","frontend/src/utils/offlineEngineVersion.mjs","frontend/src/utils/offlinePwa111.test.mjs","frontend/src/utils/offlineSyncQueue.mjs","frontend/src/utils/pwaRegistration.mjs"];
const offlineWs112ManifestPath="NOACare-1.12-Offline-Workspace-Source-Manifest.json";
const offlineWs112BaselineDigest="de07618883519f207ddfc009f60d2a5fb4ab95dbc71c032ad0f601ac79e9670d";
const offlineWs112ChangedPaths=["frontend/public/sw.js","frontend/scripts/abbott-successor-manifest.mjs","frontend/src/components/ConnectionStatusBadge.jsx","frontend/src/utils/offlineEngineVersion.mjs","frontend/src/utils/offlinePwa111.test.mjs"];
const offlineWs112AddedPaths=["frontend/src/components/OfflineWorkspacePanel.css","frontend/src/components/OfflineWorkspacePanel.jsx","frontend/src/utils/offlineIndexedDbStore.mjs","frontend/src/utils/offlineReportGenerator.mjs","frontend/src/utils/offlineWorkspace112.test.mjs"];
const master113ManifestPath="NOACare-1.13-Master-Upgrade-Source-Manifest.json";
const master113BaselineDigest="e05f0c1bcd0f6ce544b35378333431fde2c18df335f1a613260bae89d7e0d089";
const master113ChangedPaths=["frontend/index.html","frontend/public/sw.js","frontend/scripts/abbott-successor-manifest.mjs","frontend/src/App.jsx","frontend/src/components/OfflineWorkspacePanel.jsx","frontend/src/utils/offlineEngineVersion.mjs","frontend/src/utils/offlinePwa111.test.mjs","frontend/src/utils/pwaRegistration.mjs"];
const master113AddedPaths=["frontend/public/sw-bootstrap.js","frontend/src/components/evidenceLibraryIndex113.mjs","frontend/src/components/indianMedicationSearch113.mjs","frontend/src/components/longitudinalMonitoring113.mjs","frontend/src/components/noacCounselling113.mjs","frontend/src/utils/noacare113.test.mjs"];
const uiUx114ManifestPath="NOACare-1.14-UI-UX-Master-Upgrade-Source-Manifest.json";
const uiUx114BaselineDigest="bf8b0f40436c5963bcb1d50602d14d5b15e08833222b588594bfe0baf5f06e56";
const uiUx114ChangedPaths=["frontend/public/sw.js","frontend/scripts/abbott-successor-manifest.mjs","frontend/src/components/ConnectionStatusBadge.css","frontend/src/components/OfflineWorkspacePanel.css","frontend/src/components/OfflineWorkspacePanel.jsx","frontend/src/design-system.css","frontend/src/utils/noacare113.test.mjs","frontend/src/utils/offlineEngineVersion.mjs","frontend/src/utils/offlinePwa111.test.mjs"];
const uiUx114AddedPaths=["frontend/src/utils/noacare114Ui.test.mjs"];
const workflow115ManifestPath="NOACare-1.15-Clinical-Workflow-Source-Manifest.json";
const workflow115BaselineDigest="0d2223a335a6b4d93f902d2121ffe21723f0d8cc5fecf491c356c1512a97ff39";
const workflow115ChangedPaths=["frontend/public/sw.js","frontend/scripts/abbott-successor-manifest.mjs","frontend/src/components/OfflineWorkspacePanel.jsx","frontend/src/utils/noacare113.test.mjs","frontend/src/utils/noacare114Ui.test.mjs","frontend/src/utils/offlineEngineVersion.mjs","frontend/src/utils/offlinePwa111.test.mjs","frontend/src/utils/offlineReportGenerator.mjs"];
const workflow115AddedPaths=["frontend/src/utils/noacare115.test.mjs"];
const release116ManifestPath="NOACare-1.16-Source-Manifest.json";
const release116BaselineDigest="356101bfc9297a811db5ce8dfc47dd91633e0a9e0d2670c221772e5337fe054e";
const release116ChangedPaths=["frontend/public/sw.js","frontend/scripts/abbott-successor-manifest.mjs","frontend/src/utils/noacare113.test.mjs","frontend/src/utils/noacare114Ui.test.mjs","frontend/src/utils/offlineEngineVersion.mjs","frontend/src/utils/offlinePwa111.test.mjs","frontend/src/utils/offlineReportGenerator.mjs"];
const release116AddedPaths=["frontend/src/utils/dashboardAnalytics116.mjs","frontend/src/utils/noacare116.test.mjs"];
const release117ManifestPath="NOACare-1.17-Source-Manifest.json";
const release117BaselineDigest="5fb121bc845ec43663e3cf81908f5dccb2704d48563e48c08f2f585136aadf1e";
const release117ChangedPaths=["frontend/public/sw.js","frontend/scripts/abbott-successor-manifest.mjs","frontend/src/Dashboard.css","frontend/src/Dashboard.jsx","frontend/src/utils/noacare113.test.mjs","frontend/src/utils/noacare114Ui.test.mjs","frontend/src/utils/noacare116.test.mjs","frontend/src/utils/offlineEngineVersion.mjs","frontend/src/utils/offlinePwa111.test.mjs"];
const release117AddedPaths=["frontend/src/utils/noacare117Nav.test.mjs"];
const release121ManifestPath="NOACare-1.21-Source-Manifest.json";
const release121BaselineDigest="326dccc6ee391a19d3d01ddb0acdab66d6ad0d3e01f4fa38366fac662c3651ee";
const release121ChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs","frontend/src/components/PatientReport.jsx","frontend/src/ui/DashboardAnalytics.jsx"];
const release121AddedPaths=[];
const release122ManifestPath="NOACare-1.22-Source-Manifest.json";
const release122BaselineDigest="8e5fd11aa8647e188741c3c75c186a11883cf2ff589760ab97a1300b3a5243e0";
const release122ChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs","frontend/src/utils/apiClient.js","frontend/vercel.json","frontend/vite.config.js"];
const release122AddedPaths=["frontend/src/utils/apiClient122.test.mjs"];
const release123ManifestPath="NOACare-1.23-Source-Manifest.json";
const release123BaselineDigest="1677fa579e227888d1ff2f0797d8a85a35c52cb16597306bf64ac8020dd0d8f0";
const release123ChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs","frontend/src/utils/apiClient.js"];
const release123AddedPaths=["frontend/src/utils/apiClient123.test.mjs"];
const release124ManifestPath="NOACare-1.24-Source-Manifest.json";
const release124BaselineDigest="d863eaae3884ab203c6170cd799250a788a5569df7ed22019a9aa19a52829619";
const release124ChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs","frontend/src/App.jsx","frontend/src/utils/apiClient.js"];
const release124AddedPaths=["frontend/src/utils/apiClient124.test.mjs"];
const release127ManifestPath="NOACare-1.27-Source-Manifest.json";
const release127BaselineDigest="927f958429ca412d7fc371cd8dcbe120b47c570fc34708eaf06fa22b880dfcf0";
const release127ChangedPaths=[
  "backend/routes/patients.js",
  "backend/tests/indiaDoseProjection103.test.cjs",
  "backend/tests/indiaLvtCompletion.test.cjs",
  "backend/tests/indiaScope.test.cjs",
  "backend/tests/indiaSwitchManagement107.test.cjs",
  "backend/validation/assessmentCompletion.js",
  "backend/validation/indiaCandidateRecompute.cjs",
  "backend/validation/indiaScope.cjs",
  "frontend/scripts/abbott-successor-manifest.mjs",
  "frontend/src/components/OfflineWorkspacePanel.jsx",
  "frontend/src/components/indiaIndicationScope.mjs",
  "frontend/src/components/indiaIndicationScope.test.mjs",
  "frontend/tests/indiaDemo113.test.mjs",
];
const release127AddedPaths=["frontend/src/utils/noacare127Scope.test.mjs"];
const release128CandidateManifestPath="NOACare-1.28-Extended-VTE-Candidate-Source-Manifest.json";
const release128CandidateBaselineDigest="a3646f8e2410a4c73c89e08e6ca31c7c927c12e136f6d215dd19f63918e6c6ab";
const release128CandidateChangedPaths=[
  "frontend/scripts/abbott-successor-manifest.mjs",
  "frontend/scripts/india-hybrid-1500-matrix.mjs",
  "frontend/scripts/india-hybrid-3000-matrix.mjs",
  "frontend/scripts/india-hybrid-500-matrix.mjs",
  "frontend/scripts/india-hybrid-comparator.mjs",
  "frontend/src/clinicalRules/indiaIngredientEngines.mjs",
  "frontend/src/components/ClinicalInfo.jsx",
  "frontend/src/components/indiaAdaptiveQuestionnaire.mjs",
  "frontend/src/components/indiaClinicalConsistencyValidator.mjs",
  "frontend/src/components/indiaHybridAdaptiveEngine.mjs"
];
const release128CandidateAddedPaths=[
  "frontend/tests/noacare128DabigatranNvafOverlap.test.mjs",
  "frontend/tests/noacare128ExtendedVteSafety.test.mjs"
];
const release128MetadataManifestPath="NOACare-1.28-Metadata-Candidate-Source-Manifest.json";
const release128MetadataBaselineDigest="e0582db0c2f440f736123a1d5901feb08a37e513733b31402fad84258cf55f2e";
const release128MetadataChangedPaths=["frontend/scripts/abbott-successor-manifest.mjs", "frontend/src/config/appMetadata.mjs"];
const release128MetadataAddedPaths=["frontend/tests/noacare128MetadataCorrection.test.mjs"];
const release129ManifestPath="NOACare-1.29-Source-Manifest.json";
const release129BaselineDigest="b145bc794fea07f67c4b83adab6b7176841a2d608eb533d12effca552a23bd81";
const release129ChangedPaths=[
  "frontend/scripts/abbott-successor-manifest.mjs",
  "frontend/src/components/SwitchingReference.css",
  "frontend/src/components/SwitchingReference.jsx",
  "frontend/src/components/switchingReference.mjs",
  "frontend/src/components/switchingReference.test.mjs",
  "frontend/src/config/appMetadata.mjs",
  "frontend/tests/noacare128MetadataCorrection.test.mjs"
];
const release129AddedPaths=[
  "backend/tests/renderDeploymentSync.test.cjs",
  "render.yaml"
];
const release130ManifestPath="NOACare-1.30-Security-Candidate-Source-Manifest.json";
const release130BaselineDigest="8083d3030995796c1a7ce363e69028d95cc81770178e56922cf22c69ef3a68b2";
const release130ChangedPaths=[
  "backend/config/validateProductionEnv.js",
  "backend/middleware/authMiddleware.js",
  "backend/security/trustProxyPolicy.js",
  "backend/tests/cookieAuthMiddleware.test.cjs",
  "backend/tests/pilotRoutes94.test.cjs",
  "backend/tests/productionConfig.test.cjs",
  "frontend/package-lock.json",
  "frontend/package.json",
  "frontend/scripts/abbott-successor-manifest.mjs",
  "frontend/src/config/appMetadata.mjs",
  "frontend/tests/noacare128MetadataCorrection.test.mjs"
];
const release131ManifestPath="NOACare-1.31-Security-Candidate-Source-Manifest.json";
const release131BaselineDigest="a043de6094f197e4a81d8c76611927cfaee79424f4a1a24b2c81ce6a608b836a";
const release131ChangedPaths=[
  "backend/package-lock.json",
  "backend/package.json",
  "backend/routes/adminAccounts.js",
  "backend/routes/pilotAdmin.cjs",
  "backend/server.js",
  "frontend/package-lock.json",
  "frontend/package.json",
  "frontend/scripts/abbott-successor-manifest.mjs",
  "frontend/src/config/appMetadata.mjs",
  "frontend/tests/noacare128MetadataCorrection.test.mjs"
].sort();
const release131AddedPaths=[
  ".github/workflows/noacare-security.yml",
  "backend/middleware/requireAdminMfa.js",
  "backend/migrations/005_admin_mfa_webauthn.sql",
  "backend/migrations/005_admin_mfa_webauthn_rollback.sql",
  "backend/routes/adminMfa.js",
  "backend/security/adminMfaPolicy.js",
  "backend/security/adminMfaService.js",
  "backend/tests/adminMfa131.test.cjs",
  "frontend/src/components/AdminMfaPanel.jsx"
].sort();
const release132ManifestPath="NOACare-1.32-Security-Candidate-Source-Manifest.json";
const release132BaselineDigest="e9ea87e6a49761877f389c7a5d5ed0201cba53e09a56a28c13fb57fd4e7c0dd5";
const release132ChangedPaths=[
  "backend/middleware/requireAdminMfa.js",
  "backend/routes/adminAccounts.js",
  "backend/routes/adminMfa.js",
  "backend/routes/auth.js",
  "backend/security/adminMfaService.js",
  "frontend/scripts/abbott-successor-manifest.mjs",
  "frontend/src/Dashboard.jsx",
  "frontend/src/components/AdminMfaPanel.jsx",
  "frontend/src/config/appMetadata.mjs",
  "frontend/tests/noacare128MetadataCorrection.test.mjs"
].sort();
const release132AddedPaths=[
  "backend/tests/adminMfa132Hardening.test.cjs"
].sort();
const release132FinalManifestPath="NOACare-1.32-Final-Stabilization-Source-Manifest.json";
const release132FinalBaselineDigest="f5e2db8e1893598579d85777d86fd1898889fa8d857e297074e303862df85983";
const release132FinalChangedPaths=[
  "backend/middleware/requireAdminMfa.js",
  "backend/tests/adminMfa132Hardening.test.cjs",
  "frontend/scripts/abbott-successor-manifest.mjs",
  "frontend/src/Dashboard.jsx"
].sort();
const release133ManifestPath="NOACare-1.33-Public-Self-Service-Source-Manifest.json";
const release133BaselineDigest="8edee43affebcba23e40170133a684cc877e385dede09fd565ec88236c853db6";
const release133ChangedPaths=[
  "backend/config/validateProductionEnv.js",
  "backend/routes/auth.js",
  "backend/server.js",
  "backend/tests/adminMfa132Hardening.test.cjs",
  "backend/tests/productionConfig.test.cjs",
  "frontend/scripts/abbott-successor-manifest.mjs",
  "frontend/src/Dashboard.jsx",
  "frontend/src/config/appMetadata.mjs",
  "frontend/tests/migration-rehearsal-ui.test.mjs",
  "frontend/tests/noacare128MetadataCorrection.test.mjs"
].sort();
const release133AddedPaths=[
  "backend/tests/publicSelfRegistration133.test.cjs"
].sort();
const release134ManifestPath="NOACare-1.34-Professional-Security-Source-Manifest.json";
const release134BaselineDigest="486a6b7ed9f8308b65780986af4ad33b1d2cfe042af9eaf6c624a24a160c6d1a";
const release134ChangedPaths=[
  "backend/routes/auth.js",
  "frontend/scripts/abbott-successor-manifest.mjs",
  "frontend/src/config/appMetadata.mjs",
  "frontend/src/ui/pilot94-ui.test.mjs",
  "frontend/src/ui/pilotUsability95.test.mjs",
  "frontend/tests/noacare128MetadataCorrection.test.mjs"
].sort();
const release134AddedPaths=[
  "backend/tests/professionalRegistration134.test.cjs"
].sort();
const canonicalPaths = new Set([...changedPaths,...addedPaths,...guidelinesChangedPaths,...doseHoldPresentationChangedPaths,...abbottPrimaryReferenceChangedPaths,...supexaReferenceChangedPaths,...fourDrugAuditChangedPaths,...fourDrugAuditAddedPaths,...renalUiChangedPaths,...renalUiAddedPaths,...apixabanReferenceChangedPaths,...apixabanReferenceAddedPaths,...rivaroxabanReferenceChangedPaths,...rivaroxabanReferenceAddedPaths,...ingredientFirstChangedPaths,...ingredientFirstAddedPaths,...ingredientPairsChangedPaths,...ingredientPairsAddedPaths,...ingredientDabVteChangedPaths,...ingredientDabVteAddedPaths,...ingredientRivaExtChangedPaths,...ingredientRivaExtAddedPaths,...ingredientEdoxRenalChangedPaths,...ingredientEdoxRenalAddedPaths,...ingredientDdiSwitchChangedPaths,...ingredientDdiSwitchAddedPaths,...ingredientDualOralChangedPaths,...ingredientDualOralAddedPaths,...ingredientDabEdoxDdiChangedPaths,...ingredientDabEdoxDdiAddedPaths,...ingredientApixRenalChangedPaths,...ingredientApixRenalAddedPaths,...ingredientMasterChangedPaths,...ingredientMasterAddedPaths,...dabNvafChangedPaths,...dabNvafAddedPaths,...vteRenalChangedPaths,...vteRenalAddedPaths,...resolutionGuideChangedPaths,...resolutionGuideAddedPaths,...edoxMaintenanceChangedPaths,...edoxMaintenanceAddedPaths,...dabPairChangedPaths,...dabPairAddedPaths,...dabMaintenanceChangedPaths,...dabMaintenanceAddedPaths,...rivaHighChangedPaths,...rivaHighAddedPaths,...rivaModerateChangedPaths,...rivaModerateAddedPaths,...workspaceRecoveryChangedPaths,...workspaceRecoveryAddedPaths,...edoxNvafChangedPaths,...edoxNvafAddedPaths,...doseCorrectionChangedPaths,...doseCorrectionAddedPaths,...highModerateChangedPaths,...highModerateAddedPaths,...apixRivaDdiChangedPaths,...apixRivaDdiAddedPaths,...newCaseChangedPaths,...newCaseAddedPaths,...resolutionNextChangedPaths,...resolutionNextAddedPaths,...overlapReplayChangedPaths,...overlapReplayAddedPaths,...studiedPairSwitchChangedPaths,...studiedPairSwitchAddedPaths,...vteStudiedPairChangedPaths,...vteStudiedPairAddedPaths,...nvafMaintenanceTransitionChangedPaths,...nvafMaintenanceTransitionAddedPaths,...backendByteRestoreChangedPaths,...backendByteRestoreAddedPaths,...reducedEdoxChangedPaths,...reducedEdoxAddedPaths,...extendedVteDigoxinChangedPaths,...extendedVteDigoxinAddedPaths,...dabExtendedConductionChangedPaths,...dabExtendedConductionAddedPaths,...renalCoMedChangedPaths,...renalCoMedAddedPaths,...rivaExtendedPairChangedPaths,...rivaExtendedPairAddedPaths,...acOverlapChangedPaths,...acOverlapAddedPaths,...hepaticSnapshotChangedPaths,...hepaticSnapshotAddedPaths,...renalContextChangedPaths,...renalContextAddedPaths,...medSwitchChangedPaths,...medSwitchAddedPaths,...moderatePairChangedPaths,...moderatePairAddedPaths,...ddiSwitchCompletionChangedPaths,...ddiSwitchCompletionAddedPaths,...workflowChangedPaths,...workflowAddedPaths,...clinicalWorkspaceChangedPaths,...clinicalWorkspaceAddedPaths,...validation108ChangedPaths,...validation108AddedPaths,...brandNav109ChangedPaths,...brandNav109AddedPaths,...brandExit110ChangedPaths,...brandExit110AddedPaths,...offlinePwa111ChangedPaths,...offlinePwa111AddedPaths,...offlineWs112ChangedPaths,...offlineWs112AddedPaths,...master113ChangedPaths,...master113AddedPaths,...uiUx114ChangedPaths,...uiUx114AddedPaths,...workflow115ChangedPaths,...workflow115AddedPaths,...release116ChangedPaths,...release116AddedPaths,...release117ChangedPaths,...release117AddedPaths,...release121ChangedPaths,...release121AddedPaths,...release122ChangedPaths,...release122AddedPaths,...release123ChangedPaths,...release123AddedPaths,...release124ChangedPaths,...release124AddedPaths,...release127ChangedPaths,...release127AddedPaths,...release128CandidateChangedPaths,...release128CandidateAddedPaths,...release128MetadataChangedPaths,...release128MetadataAddedPaths,...release129ChangedPaths,...release129AddedPaths,...release130ChangedPaths,...release131ChangedPaths,...release131AddedPaths,...release132ChangedPaths,...release132AddedPaths,...release132FinalChangedPaths,...release133ChangedPaths,...release133AddedPaths,...release134ChangedPaths,...release134AddedPaths]);
const predecessorManifestPath = 'NOACare-1.06-Source-Manifest.json';

// Only these explicitly declared successor text files are permitted to have a
// consistent Windows CRLF checkout. Mixed endings, bare CR and non-UTF8 are
// refused. The pinned 1.06 manifest document itself accepts the same checkout
// conversion; every unchanged predecessor source entry and all older archived
// manifests remain strictly byte-exact.
export function canonicalSuccessorBytes(path, raw) {
  // This pre-existing independently pinned migration intentionally has mixed
  // line endings. Do not normalize, repin, or alter the reviewed SQL bytes.
  if (path === 'backend/migrations/001_schema_migrations.sql') return raw;
  if (!canonicalPaths.has(path) && path !== predecessorManifestPath && path !== abbottManifestPath && path !== guidelinesManifestPath && path !== dosePresentationManifestPath && path !== primaryManifestPath && path !== supexaManifestPath && path !== auditManifestPath && path !== renalManifestPath && path !== apixabanReferenceManifestPath && path !== rivaroxabanReferenceManifestPath && path !== ingredientFirstManifestPath && path !== ingredientPairsManifestPath && path !== ingredientDabVteManifestPath && path !== ingredientRivaExtManifestPath && path !== ingredientEdoxRenalManifestPath && path !== ingredientDdiSwitchManifestPath && path !== ingredientDualOralManifestPath && path !== ingredientDabEdoxDdiManifestPath && path !== ingredientApixRenalManifestPath && path !== ingredientMasterManifestPath && path !== dabNvafManifestPath && path !== vteRenalManifestPath && path !== resolutionGuideManifestPath && path !== edoxMaintenanceManifestPath && path !== dabPairManifestPath && path !== dabMaintenanceManifestPath && path !== rivaHighManifestPath && path !== rivaModerateManifestPath && path !== workspaceRecoveryManifestPath && path !== edoxNvafManifestPath && path !== doseCorrectionManifestPath && path !== highModerateManifestPath && path !== apixRivaDdiManifestPath && path !== newCaseManifestPath && path !== resolutionNextManifestPath && path !== overlapReplayManifestPath && path !== studiedPairSwitchManifestPath && path !== vteStudiedPairManifestPath && path !== nvafMaintenanceTransitionManifestPath && path !== backendByteRestoreManifestPath && path !== reducedEdoxManifestPath && path !== extendedVteDigoxinManifestPath && path !== dabExtendedConductionManifestPath && path !== renalCoMedManifestPath && path !== rivaExtendedPairManifestPath && path !== acOverlapManifestPath && path !== hepaticSnapshotManifestPath && path !== renalContextManifestPath && path !== medSwitchManifestPath && path !== moderatePairManifestPath && path !== ddiSwitchCompletionManifestPath && path !== workflowManifestPath && path !== clinicalWorkspaceManifestPath && path !== validation108ManifestPath && path !== brandNav109ManifestPath && path !== brandExit110ManifestPath && path !== offlinePwa111ManifestPath && path !== offlineWs112ManifestPath && path !== master113ManifestPath && path !== uiUx114ManifestPath && path !== workflow115ManifestPath && path !== release116ManifestPath && path !== release117ManifestPath && path !== release121ManifestPath) return raw;
  const text = raw.toString('utf8');
  if (!Buffer.from(text,'utf8').equals(raw)) throw Error('Invalid successor UTF-8: '+path);
  if (!text.includes('\r')) return raw;
  const normalized = text.replace(/\r\n/g,'\n');
  if (normalized.includes('\r') || normalized.replace(/\n/g,'\r\n') !== text)
    throw Error('Mixed or invalid successor line endings: '+path);
  return Buffer.from(normalized,'utf8');
}
export function readSuccessorSource(path) {
  return canonicalSuccessorBytes(path,readFileSync(resolve(repoRoot,path)));
}
export function loadAbbottSuccessorManifest() {
  const bytes = canonicalSuccessorBytes(predecessorManifestPath, readFileSync(resolve(repoRoot,predecessorManifestPath)));
  if (sha(bytes) !== predecessorDigest) throw Error('Historical 1.06 manifest changed');
  const predecessor = JSON.parse(bytes);
  const abbottBytes=canonicalSuccessorBytes(abbottManifestPath,readFileSync(resolve(repoRoot,abbottManifestPath)));
  if (sha(abbottBytes)!==abbottManifestDigest) throw Error('Historical Abbott successor manifest changed');
  const abbott = JSON.parse(abbottBytes);
  const old = new Map(predecessor.files.map(f=>[f.path,f.sha256]));
  const current = new Map(abbott.files.map(f=>[f.path,f.sha256]));
  const actualAdded = [...current.keys()].filter(p=>!old.has(p)).sort();
  const actualChanged = [...old.keys()].filter(p=>current.has(p)&&old.get(p)!==current.get(p)).sort();
  const same = (a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if (abbott.clinicalReleaseAuthorization !== 'NOT_ESTABLISHED' ||
      abbott.baselineSha256 !== predecessorDigest ||
      abbott.fileCount !== abbott.files.length ||
      current.size !== abbott.fileCount ||
      abbott.fileCount !== predecessor.fileCount + addedPaths.length ||
      [...old.keys()].some(p=>!current.has(p)) ||
      !same(actualAdded,[...addedPaths].sort()) ||
      !same(actualChanged,[...changedPaths].sort()) ||
      !same(abbott.added,actualAdded) || !same(abbott.changed,actualChanged) ||
      abbott.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256))) throw Error('Invalid Abbott successor manifest delta');
  // A separately recorded presentation-only successor is bound to the exact
  // Abbott manifest above. All other file digests remain unchanged.
  const guidelinesBytes=canonicalSuccessorBytes(guidelinesManifestPath,readFileSync(resolve(repoRoot,guidelinesManifestPath)));
  if(sha(guidelinesBytes)!==guidelinesManifestDigest) throw Error('Historical Guidelines successor manifest changed');
  const successor=JSON.parse(guidelinesBytes);
  const latest=new Map(successor.files.map(f=>[f.path,f.sha256]));
  const delta=[...current.keys()].filter(p=>latest.has(p)&&current.get(p)!==latest.get(p)).sort();
  if (successor.clinicalReleaseAuthorization!=='NOT_ESTABLISHED' ||
      successor.baselineSha256!==abbottManifestDigest ||
      successor.fileCount!==abbott.fileCount || successor.fileCount!==successor.files.length ||
      latest.size!==successor.fileCount || [...current.keys()].some(p=>!latest.has(p)) ||
      !same(delta,[...guidelinesChangedPaths].sort()) || !same(successor.changed,delta) ||
      !same(successor.added,[]) || successor.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid Guidelines presentation successor manifest delta');
  // The next successor changes presentation and its regression tests only.
  const presentationBytes=canonicalSuccessorBytes(dosePresentationManifestPath,readFileSync(resolve(repoRoot,dosePresentationManifestPath)));
  if(sha(presentationBytes)!==dosePresentationManifestDigest) throw Error('Historical dose-hold presentation manifest changed');
  const presentation=JSON.parse(presentationBytes);
  const display=new Map(presentation.files.map(f=>[f.path,f.sha256]));
  const presentationDelta=[...latest.keys()].filter(p=>display.has(p)&&latest.get(p)!==display.get(p)).sort();
  if (presentation.clinicalReleaseAuthorization!=='NOT_ESTABLISHED' ||
      presentation.baselineSha256!==guidelinesManifestDigest ||
      presentation.fileCount!==successor.fileCount || presentation.fileCount!==presentation.files.length ||
      display.size!==presentation.fileCount || [...latest.keys()].some(p=>!display.has(p)) ||
      !same(presentationDelta,[...doseHoldPresentationChangedPaths].sort()) ||
      !same(presentation.changed,presentationDelta) || !same(presentation.added,[]) ||
      presentation.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid dose-hold presentation successor manifest delta');
  // The current successor changes the transient reference selector and
  // synthetic tests. It is not a clinical release or an actual-brand rule.
  const primaryBytes=canonicalSuccessorBytes(primaryManifestPath,readFileSync(resolve(repoRoot,primaryManifestPath)));
  if(sha(primaryBytes)!==primaryManifestDigest)throw Error('Historical Abbott primary reference manifest changed');
  const primary=JSON.parse(primaryBytes);
  const comparison=new Map(primary.files.map(f=>[f.path,f.sha256]));
  const primaryDelta=[...display.keys()].filter(p=>comparison.has(p)&&display.get(p)!==comparison.get(p)).sort();
  if (primary.clinicalReleaseAuthorization!=='NOT_ESTABLISHED' ||
      primary.baselineSha256!==dosePresentationManifestDigest ||
      primary.fileCount!==presentation.fileCount || primary.fileCount!==primary.files.length ||
      comparison.size!==primary.fileCount || [...display.keys()].some(p=>!comparison.has(p)) ||
      !same(primaryDelta,[...abbottPrimaryReferenceChangedPaths].sort()) ||
      !same(primary.changed,primaryDelta) || !same(primary.added,[]) ||
      primary.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid Abbott primary reference successor manifest delta');
  // Supexa source-scoped extended reference reachability and negative
  // evidence consistency checks; this is not a new clinical dose rule.
  const supexaBytes=canonicalSuccessorBytes(supexaManifestPath,readFileSync(resolve(repoRoot,supexaManifestPath)));
  if(sha(supexaBytes)!==supexaManifestDigest)throw Error('Historical Supexa reference manifest changed');
  const supexa=JSON.parse(supexaBytes);
  const supexaFiles=new Map(supexa.files.map(f=>[f.path,f.sha256]));
  const supexaDelta=[...comparison.keys()].filter(p=>supexaFiles.has(p)&&comparison.get(p)!==supexaFiles.get(p)).sort();
  if(supexa.clinicalReleaseAuthorization!=='NOT_ESTABLISHED' ||
      supexa.baselineSha256!==primaryManifestDigest ||
      supexa.fileCount!==primary.fileCount || supexa.fileCount!==supexa.files.length ||
      supexaFiles.size!==supexa.fileCount || [...comparison.keys()].some(p=>!supexaFiles.has(p)) ||
      !same(supexaDelta,[...supexaReferenceChangedPaths].sort()) ||
      !same(supexa.changed,supexaDelta) || !same(supexa.added,[]) ||
      supexa.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid Supexa reference successor manifest delta');
  // Synthetic coverage audit evidence only. No production dosing source
  // changes are permitted by this successor's delta.
  const auditBytes=canonicalSuccessorBytes(auditManifestPath,readFileSync(resolve(repoRoot,auditManifestPath)));
  if(sha(auditBytes)!==auditManifestDigest)throw Error('Historical four-drug audit manifest changed');
  const audit=JSON.parse(auditBytes);
  const auditFiles=new Map(audit.files.map(f=>[f.path,f.sha256]));
  const auditDelta=[...supexaFiles.keys()].filter(p=>auditFiles.has(p)&&supexaFiles.get(p)!==auditFiles.get(p)).sort();
  const auditAdded=[...auditFiles.keys()].filter(p=>!supexaFiles.has(p)).sort();
  if(audit.clinicalReleaseAuthorization!=='NOT_ESTABLISHED' ||
      audit.baselineSha256!==supexaManifestDigest ||
      audit.fileCount!==supexa.fileCount+fourDrugAuditAddedPaths.length || audit.fileCount!==audit.files.length ||
      auditFiles.size!==audit.fileCount || [...supexaFiles.keys()].some(p=>!auditFiles.has(p)) ||
      !same(auditDelta,[...fourDrugAuditChangedPaths].sort()) ||
      !same(auditAdded,[...fourDrugAuditAddedPaths].sort()) ||
      !same(audit.changed,auditDelta) || !same(audit.added,auditAdded) ||
      audit.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid four-drug coverage audit successor manifest delta');
  // UI-only exclusivity and synthetic reviewed-path regression. The engine
  // rule and label-evidence sources remain byte-identical.
  const renalBytes=canonicalSuccessorBytes(renalManifestPath,readFileSync(resolve(repoRoot,renalManifestPath)));
  if(sha(renalBytes)!==renalManifestDigest)throw Error('Historical renal continuation UI manifest changed');
  const renal=JSON.parse(renalBytes);
  const renalFiles=new Map(renal.files.map(f=>[f.path,f.sha256]));
  const renalDelta=[...auditFiles.keys()].filter(p=>renalFiles.has(p)&&auditFiles.get(p)!==renalFiles.get(p)).sort();
  const renalAdded=[...renalFiles.keys()].filter(p=>!auditFiles.has(p)).sort();
  if(renal.clinicalReleaseAuthorization!=='NOT_ESTABLISHED' ||
      renal.baselineSha256!==auditManifestDigest ||
      renal.fileCount!==audit.fileCount+renalUiAddedPaths.length || renal.fileCount!==renal.files.length ||
      renalFiles.size!==renal.fileCount || [...auditFiles.keys()].some(p=>!renalFiles.has(p)) ||
      !same(renalDelta,[...renalUiChangedPaths].sort()) ||
      !same(renalAdded,[...renalUiAddedPaths].sort()) ||
      !same(renal.changed,renalDelta) || !same(renal.added,renalAdded) ||
      renal.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid renal continuation UI successor manifest delta');
  // Transient Eliquis reference review only. No actual-brand or clinical release.
  const apixabanReferenceBytes=canonicalSuccessorBytes(apixabanReferenceManifestPath,readFileSync(resolve(repoRoot,apixabanReferenceManifestPath)));
  if(sha(apixabanReferenceBytes)!==apixabanReferenceManifestDigest)throw Error('Historical apixaban reference manifest changed');
  const apixabanReference=JSON.parse(apixabanReferenceBytes);
  const referenceFiles=new Map(apixabanReference.files.map(f=>[f.path,f.sha256]));
  const referenceDelta=[...renalFiles.keys()].filter(p=>referenceFiles.has(p)&&renalFiles.get(p)!==referenceFiles.get(p)).sort();
  const referenceAdded=[...referenceFiles.keys()].filter(p=>!renalFiles.has(p)).sort();
  if(apixabanReference.clinicalReleaseAuthorization!=='NOT_ESTABLISHED' ||
      apixabanReference.baselineSha256!==renalManifestDigest ||
      apixabanReference.fileCount!==renal.fileCount+apixabanReferenceAddedPaths.length || apixabanReference.fileCount!==apixabanReference.files.length ||
      referenceFiles.size!==apixabanReference.fileCount || [...renalFiles.keys()].some(p=>!referenceFiles.has(p)) ||
      !same(referenceDelta,[...apixabanReferenceChangedPaths].sort()) ||
      !same(referenceAdded,[...apixabanReferenceAddedPaths].sort()) ||
      !same(apixabanReference.changed,referenceDelta) || !same(apixabanReference.added,referenceAdded) ||
      apixabanReference.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid apixaban renal reference successor manifest delta');
  // Reviewed Rivaxa reference only; acute PE evidence and actual-brand gates unchanged.
  const rivaroxabanBytes=canonicalSuccessorBytes(rivaroxabanReferenceManifestPath,readFileSync(resolve(repoRoot,rivaroxabanReferenceManifestPath)));
  if(sha(rivaroxabanBytes)!==rivaroxabanReferenceManifestDigest)throw Error('Historical rivaroxaban reference manifest changed');
  const rivaroxabanReference=JSON.parse(rivaroxabanBytes);
  const rivaroxabanFiles=new Map(rivaroxabanReference.files.map(f=>[f.path,f.sha256]));
  const rivaroxabanDelta=[...referenceFiles.keys()].filter(p=>rivaroxabanFiles.has(p)&&referenceFiles.get(p)!==rivaroxabanFiles.get(p)).sort();
  const rivaroxabanAdded=[...rivaroxabanFiles.keys()].filter(p=>!referenceFiles.has(p)).sort();
  if(rivaroxabanReference.clinicalReleaseAuthorization!=='NOT_ESTABLISHED' ||
      rivaroxabanReference.baselineSha256!==apixabanReferenceManifestDigest ||
      rivaroxabanReference.fileCount!==apixabanReference.fileCount+rivaroxabanReferenceAddedPaths.length || rivaroxabanReference.fileCount!==rivaroxabanReference.files.length ||
      rivaroxabanFiles.size!==rivaroxabanReference.fileCount || [...referenceFiles.keys()].some(p=>!rivaroxabanFiles.has(p)) ||
      !same(rivaroxabanDelta,[...rivaroxabanReferenceChangedPaths].sort()) ||
      !same(rivaroxabanAdded,[...rivaroxabanReferenceAddedPaths].sort()) ||
      !same(rivaroxabanReference.changed,rivaroxabanDelta) || !same(rivaroxabanReference.added,rivaroxabanAdded) ||
      rivaroxabanReference.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid rivaroxaban reviewed reference successor manifest delta');
  const ingredientFirstBytes=readSuccessorSource(ingredientFirstManifestPath);
  if(sha(ingredientFirstBytes)!==ingredientFirstManifestDigest)throw Error('Historical ingredient-first manifest changed');
  const ingredientFirst=JSON.parse(ingredientFirstBytes);
  const ingredientFiles=new Map(ingredientFirst.files.map(f=>[f.path,f.sha256]));
  const ingredientDelta=[...rivaroxabanFiles.keys()].filter(p=>ingredientFiles.has(p)&&rivaroxabanFiles.get(p)!==ingredientFiles.get(p)).sort();
  const ingredientAdded=[...ingredientFiles.keys()].filter(p=>!rivaroxabanFiles.has(p)).sort();
  if(ingredientFirst.clinicalReleaseAuthorization!=='NOT_ESTABLISHED' ||
     ingredientFirst.baselineSha256!==rivaroxabanReferenceManifestDigest ||
     ingredientFirst.fileCount!==rivaroxabanReference.fileCount+ingredientFirstAddedPaths.length || ingredientFirst.fileCount!==ingredientFirst.files.length ||
     ingredientFiles.size!==ingredientFirst.fileCount || [...rivaroxabanFiles.keys()].some(p=>!ingredientFiles.has(p)) ||
     !same(ingredientDelta,[...ingredientFirstChangedPaths].sort()) ||
     !same(ingredientAdded,[...ingredientFirstAddedPaths].sort()) ||
     !same(ingredientFirst.changed,ingredientDelta) || !same(ingredientFirst.added,ingredientAdded) ||
     ingredientFirst.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient-first reference successor manifest delta');
  const pairBytes=readSuccessorSource(ingredientPairsManifestPath);
  if(sha(pairBytes)!==ingredientPairsManifestDigest)throw Error('Historical ingredient oral pairs manifest changed');
  const pairs=JSON.parse(pairBytes);
  const pairFiles=new Map(pairs.files.map(f=>[f.path,f.sha256]));
  const pairDelta=[...ingredientFiles.keys()].filter(p=>pairFiles.has(p)&&ingredientFiles.get(p)!==pairFiles.get(p)).sort();
  const pairAdded=[...pairFiles.keys()].filter(p=>!ingredientFiles.has(p)).sort();
  if(pairs.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||pairs.baselineSha256!==ingredientFirstManifestDigest||
     pairs.fileCount!==ingredientFirst.fileCount+ingredientPairsAddedPaths.length||pairs.fileCount!==pairs.files.length||
     pairFiles.size!==pairs.fileCount||[...ingredientFiles.keys()].some(p=>!pairFiles.has(p))||
     !same(pairDelta,[...ingredientPairsChangedPaths].sort())||!same(pairAdded,[...ingredientPairsAddedPaths].sort())||
     !same(pairs.changed,pairDelta)||!same(pairs.added,pairAdded)||
     pairs.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient oral pairs successor manifest delta');
  const vteBytes=readSuccessorSource(ingredientDabVteManifestPath);
  if(sha(vteBytes)!==ingredientDabVteManifestDigest)throw Error('Historical ingredient dabigatran VTE manifest changed');
  const dabVte=JSON.parse(vteBytes);
  const vteFiles=new Map(dabVte.files.map(f=>[f.path,f.sha256]));
  const vteDelta=[...pairFiles.keys()].filter(p=>vteFiles.has(p)&&pairFiles.get(p)!==vteFiles.get(p)).sort();
  const vteAdded=[...vteFiles.keys()].filter(p=>!pairFiles.has(p)).sort();
  if(dabVte.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||dabVte.baselineSha256!==ingredientPairsManifestDigest||
     dabVte.fileCount!==pairs.fileCount+ingredientDabVteAddedPaths.length||dabVte.fileCount!==dabVte.files.length||
     vteFiles.size!==dabVte.fileCount||[...pairFiles.keys()].some(p=>!vteFiles.has(p))||
     !same(vteDelta,[...ingredientDabVteChangedPaths].sort())||!same(vteAdded,[...ingredientDabVteAddedPaths].sort())||
     !same(dabVte.changed,vteDelta)||!same(dabVte.added,vteAdded)||
     dabVte.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient dabigatran VTE successor manifest delta');
  const rivaExtBytes=readSuccessorSource(ingredientRivaExtManifestPath);
  if(sha(rivaExtBytes)!==ingredientRivaExtManifestDigest)throw Error('Historical ingredient rivaroxaban extended manifest changed');
  const rivaExt=JSON.parse(rivaExtBytes);
  const extFiles=new Map(rivaExt.files.map(f=>[f.path,f.sha256]));
  const extDelta=[...vteFiles.keys()].filter(p=>extFiles.has(p)&&vteFiles.get(p)!==extFiles.get(p)).sort();
  const extAdded=[...extFiles.keys()].filter(p=>!vteFiles.has(p)).sort();
  if(rivaExt.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||rivaExt.baselineSha256!==ingredientDabVteManifestDigest||
     rivaExt.fileCount!==dabVte.fileCount+ingredientRivaExtAddedPaths.length||rivaExt.fileCount!==rivaExt.files.length||
     extFiles.size!==rivaExt.fileCount||[...vteFiles.keys()].some(p=>!extFiles.has(p))||
     !same(extDelta,[...ingredientRivaExtChangedPaths].sort())||!same(extAdded,[...ingredientRivaExtAddedPaths].sort())||
     !same(rivaExt.changed,extDelta)||!same(rivaExt.added,extAdded)||
     rivaExt.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient rivaroxaban extended successor manifest delta');
  const edoxRenalBytes=readSuccessorSource(ingredientEdoxRenalManifestPath);
  if(sha(edoxRenalBytes)!==ingredientEdoxRenalManifestDigest)throw Error('Historical ingredient edoxaban preserved renal manifest changed');
  const edoxRenal=JSON.parse(edoxRenalBytes);
  const edoxFiles=new Map(edoxRenal.files.map(f=>[f.path,f.sha256]));
  const edoxDelta=[...extFiles.keys()].filter(p=>edoxFiles.has(p)&&extFiles.get(p)!==edoxFiles.get(p)).sort();
  const edoxAdded=[...edoxFiles.keys()].filter(p=>!extFiles.has(p)).sort();
  if(edoxRenal.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||edoxRenal.baselineSha256!==ingredientRivaExtManifestDigest||
     edoxRenal.fileCount!==rivaExt.fileCount+ingredientEdoxRenalAddedPaths.length||edoxRenal.fileCount!==edoxRenal.files.length||
     edoxFiles.size!==edoxRenal.fileCount||[...extFiles.keys()].some(p=>!edoxFiles.has(p))||
     !same(edoxDelta,[...ingredientEdoxRenalChangedPaths].sort())||!same(edoxAdded,[...ingredientEdoxRenalAddedPaths].sort())||
     !same(edoxRenal.changed,edoxDelta)||!same(edoxRenal.added,edoxAdded)||
     edoxRenal.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient edoxaban preserved renal successor manifest delta');
  const ddiSwitchBytes=readSuccessorSource(ingredientDdiSwitchManifestPath);
  if(sha(ddiSwitchBytes)!==ingredientDdiSwitchManifestDigest)throw Error('Historical ingredient DDI and switching manifest changed');
  const ddiSwitch=JSON.parse(ddiSwitchBytes);
  const dsFiles=new Map(ddiSwitch.files.map(f=>[f.path,f.sha256]));
  const dsDelta=[...edoxFiles.keys()].filter(p=>dsFiles.has(p)&&edoxFiles.get(p)!==dsFiles.get(p)).sort();
  const dsAdded=[...dsFiles.keys()].filter(p=>!edoxFiles.has(p)).sort();
  if(ddiSwitch.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||ddiSwitch.baselineSha256!==ingredientEdoxRenalManifestDigest||
     ddiSwitch.fileCount!==edoxRenal.fileCount+ingredientDdiSwitchAddedPaths.length||ddiSwitch.fileCount!==ddiSwitch.files.length||
     dsFiles.size!==ddiSwitch.fileCount||[...edoxFiles.keys()].some(p=>!dsFiles.has(p))||
     !same(dsDelta,[...ingredientDdiSwitchChangedPaths].sort())||!same(dsAdded,[...ingredientDdiSwitchAddedPaths].sort())||
     !same(ddiSwitch.changed,dsDelta)||!same(ddiSwitch.added,dsAdded)||
     ddiSwitch.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient DDI and switching successor manifest delta');
  const dualOralBytes=readSuccessorSource(ingredientDualOralManifestPath);
  if(sha(dualOralBytes)!==ingredientDualOralManifestDigest)throw Error('Historical ingredient dual oral review manifest changed');
  const dualOral=JSON.parse(dualOralBytes);
  const dualFiles=new Map(dualOral.files.map(f=>[f.path,f.sha256]));
  const dualDelta=[...dsFiles.keys()].filter(p=>dualFiles.has(p)&&dsFiles.get(p)!==dualFiles.get(p)).sort();
  const dualAdded=[...dualFiles.keys()].filter(p=>!dsFiles.has(p)).sort();
  if(dualOral.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||dualOral.baselineSha256!==ingredientDdiSwitchManifestDigest||
     dualOral.fileCount!==ddiSwitch.fileCount+ingredientDualOralAddedPaths.length||dualOral.fileCount!==dualOral.files.length||
     dualFiles.size!==dualOral.fileCount||[...dsFiles.keys()].some(p=>!dualFiles.has(p))||
     !same(dualDelta,[...ingredientDualOralChangedPaths].sort())||!same(dualAdded,[...ingredientDualOralAddedPaths].sort())||
     !same(dualOral.changed,dualDelta)||!same(dualOral.added,dualAdded)||
     dualOral.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient dual oral review successor manifest delta');
  const dabEdoxDdiBytes=readSuccessorSource(ingredientDabEdoxDdiManifestPath);
  if(sha(dabEdoxDdiBytes)!==ingredientDabEdoxDdiManifestDigest)throw Error('Historical ingredient dabigatran edoxaban DDI review manifest changed');
  const dabEdoxDdi=JSON.parse(dabEdoxDdiBytes);
  const deFiles=new Map(dabEdoxDdi.files.map(f=>[f.path,f.sha256]));
  const deDelta=[...dualFiles.keys()].filter(p=>deFiles.has(p)&&dualFiles.get(p)!==deFiles.get(p)).sort();
  const deAdded=[...deFiles.keys()].filter(p=>!dualFiles.has(p)).sort();
  if(dabEdoxDdi.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||dabEdoxDdi.baselineSha256!==ingredientDualOralManifestDigest||
     dabEdoxDdi.fileCount!==dualOral.fileCount+ingredientDabEdoxDdiAddedPaths.length||dabEdoxDdi.fileCount!==dabEdoxDdi.files.length||
     deFiles.size!==dabEdoxDdi.fileCount||[...dualFiles.keys()].some(p=>!deFiles.has(p))||
     !same(deDelta,[...ingredientDabEdoxDdiChangedPaths].sort())||!same(deAdded,[...ingredientDabEdoxDdiAddedPaths].sort())||
     !same(dabEdoxDdi.changed,deDelta)||!same(dabEdoxDdi.added,deAdded)||
     dabEdoxDdi.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient dabigatran edoxaban DDI review successor manifest delta');
  const apixRenalBytes=readSuccessorSource(ingredientApixRenalManifestPath);
  if(sha(apixRenalBytes)!==ingredientApixRenalManifestDigest)throw Error('Historical ingredient apixaban renal overlap manifest changed');
  const apixRenal=JSON.parse(apixRenalBytes);
  const arFiles=new Map(apixRenal.files.map(f=>[f.path,f.sha256]));
  const arDelta=[...deFiles.keys()].filter(p=>arFiles.has(p)&&deFiles.get(p)!==arFiles.get(p)).sort();
  const arAdded=[...arFiles.keys()].filter(p=>!deFiles.has(p)).sort();
  if(apixRenal.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||apixRenal.baselineSha256!==ingredientDabEdoxDdiManifestDigest||
     apixRenal.fileCount!==dabEdoxDdi.fileCount+ingredientApixRenalAddedPaths.length||apixRenal.fileCount!==apixRenal.files.length||
     arFiles.size!==apixRenal.fileCount||[...deFiles.keys()].some(p=>!arFiles.has(p))||
     !same(arDelta,[...ingredientApixRenalChangedPaths].sort())||!same(arAdded,[...ingredientApixRenalAddedPaths].sort())||
     !same(apixRenal.changed,arDelta)||!same(apixRenal.added,arAdded)||
     apixRenal.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient apixaban severe renal overlap successor manifest delta');
  const masterBytes=readSuccessorSource(ingredientMasterManifestPath);
  if(sha(masterBytes)!==ingredientMasterManifestDigest)throw Error('Historical India master readiness manifest changed');
  const master=JSON.parse(masterBytes);
  const masterFiles=new Map(master.files.map(f=>[f.path,f.sha256]));
  const masterDelta=[...arFiles.keys()].filter(p=>masterFiles.has(p)&&arFiles.get(p)!==masterFiles.get(p)).sort();
  const masterAdded=[...masterFiles.keys()].filter(p=>!arFiles.has(p)).sort();
  if(master.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||master.baselineSha256!==ingredientApixRenalManifestDigest||
     master.fileCount!==apixRenal.fileCount+ingredientMasterAddedPaths.length||master.fileCount!==master.files.length||
     masterFiles.size!==master.fileCount||[...arFiles.keys()].some(p=>!masterFiles.has(p))||
     !same(masterDelta,[...ingredientMasterChangedPaths].sort())||!same(masterAdded,[...ingredientMasterAddedPaths].sort())||
     !same(master.changed,masterDelta)||!same(master.added,masterAdded)||
     master.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient India master readiness successor manifest delta');
  const dabNvafBytes=readSuccessorSource(dabNvafManifestPath);
  if(sha(dabNvafBytes)!==dabNvafManifestDigest)throw Error('Historical dabigatran NVAF overlap manifest changed');
  const dabNvaf=JSON.parse(dabNvafBytes);
  const dnFiles=new Map(dabNvaf.files.map(f=>[f.path,f.sha256]));
  const dnDelta=[...masterFiles.keys()].filter(p=>dnFiles.has(p)&&masterFiles.get(p)!==dnFiles.get(p)).sort();
  const dnAdded=[...dnFiles.keys()].filter(p=>!masterFiles.has(p)).sort();
  if(dabNvaf.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||dabNvaf.baselineSha256!==ingredientMasterManifestDigest||
     dabNvaf.fileCount!==master.fileCount+dabNvafAddedPaths.length||dabNvaf.fileCount!==dabNvaf.files.length||
     dnFiles.size!==dabNvaf.fileCount||[...masterFiles.keys()].some(p=>!dnFiles.has(p))||
     !same(dnDelta,[...dabNvafChangedPaths].sort())||!same(dnAdded,[...dabNvafAddedPaths].sort())||
     !same(dabNvaf.changed,dnDelta)||!same(dabNvaf.added,dnAdded)||
     dabNvaf.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient dabigatran NVAF overlap successor manifest delta');
  const vteRenalBytes=readSuccessorSource(vteRenalManifestPath);
  if(sha(vteRenalBytes)!==vteRenalManifestDigest)throw Error('Historical ingredient VTE renal overlap manifest changed');
  const vteRenal=JSON.parse(vteRenalBytes);
  const vrFiles=new Map(vteRenal.files.map(f=>[f.path,f.sha256]));
  const vrDelta=[...dnFiles.keys()].filter(p=>vrFiles.has(p)&&dnFiles.get(p)!==vrFiles.get(p)).sort();
  const vrAdded=[...vrFiles.keys()].filter(p=>!dnFiles.has(p)).sort();
  if(vteRenal.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||vteRenal.baselineSha256!==dabNvafManifestDigest||
     vteRenal.fileCount!==dabNvaf.fileCount+vteRenalAddedPaths.length||vteRenal.fileCount!==vteRenal.files.length||
     vrFiles.size!==vteRenal.fileCount||[...dnFiles.keys()].some(p=>!vrFiles.has(p))||
     !same(vrDelta,[...vteRenalChangedPaths].sort())||!same(vrAdded,[...vteRenalAddedPaths].sort())||
     !same(vteRenal.changed,vrDelta)||!same(vteRenal.added,vrAdded)||
     vteRenal.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient VTE renal overlap successor manifest delta');
  const guideBytes=readSuccessorSource(resolutionGuideManifestPath);
  if(sha(guideBytes)!==resolutionGuideManifestDigest)throw Error('Historical India dose resolution guide manifest changed');
  const guide=JSON.parse(guideBytes);
  const guideFiles=new Map(guide.files.map(f=>[f.path,f.sha256]));
  const guideDelta=[...vrFiles.keys()].filter(p=>guideFiles.has(p)&&vrFiles.get(p)!==guideFiles.get(p)).sort();
  const guideAdded=[...guideFiles.keys()].filter(p=>!vrFiles.has(p)).sort();
  if(guide.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||guide.baselineSha256!==vteRenalManifestDigest||
     guide.fileCount!==vteRenal.fileCount+resolutionGuideAddedPaths.length||guide.fileCount!==guide.files.length||
     guideFiles.size!==guide.fileCount||[...vrFiles.keys()].some(p=>!guideFiles.has(p))||
     !same(guideDelta,[...resolutionGuideChangedPaths].sort())||!same(guideAdded,[...resolutionGuideAddedPaths].sort())||
     !same(guide.changed,guideDelta)||!same(guide.added,guideAdded)||
     guide.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India dose resolution guide successor manifest delta');
  const emBytes=readSuccessorSource(edoxMaintenanceManifestPath);
  if(sha(emBytes)!==edoxMaintenanceManifestDigest)throw Error('Historical edoxaban maintenance manifest changed');
  const edoxMaintenance=JSON.parse(emBytes);
  const emFiles=new Map(edoxMaintenance.files.map(f=>[f.path,f.sha256]));
  const emDelta=[...guideFiles.keys()].filter(p=>emFiles.has(p)&&guideFiles.get(p)!==emFiles.get(p)).sort();
  const emAdded=[...emFiles.keys()].filter(p=>!guideFiles.has(p)).sort();
  if(edoxMaintenance.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||edoxMaintenance.baselineSha256!==resolutionGuideManifestDigest||
     edoxMaintenance.fileCount!==guide.fileCount+edoxMaintenanceAddedPaths.length||edoxMaintenance.fileCount!==edoxMaintenance.files.length||
     emFiles.size!==edoxMaintenance.fileCount||[...guideFiles.keys()].some(p=>!emFiles.has(p))||
     !same(emDelta,[...edoxMaintenanceChangedPaths].sort())||!same(emAdded,[...edoxMaintenanceAddedPaths].sort())||
     !same(edoxMaintenance.changed,emDelta)||!same(edoxMaintenance.added,emAdded)||
     edoxMaintenance.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient edoxaban maintenance/clearance successor manifest delta');
  const dpBytes=readSuccessorSource(dabPairManifestPath);
  if(sha(dpBytes)!==dabPairManifestDigest)throw Error('Historical dabigatran studied pair DDI manifest changed');
  const dabPair=JSON.parse(dpBytes);
  const dpFiles=new Map(dabPair.files.map(f=>[f.path,f.sha256]));
  const dpDelta=[...emFiles.keys()].filter(p=>dpFiles.has(p)&&emFiles.get(p)!==dpFiles.get(p)).sort();
  const dpAdded=[...dpFiles.keys()].filter(p=>!emFiles.has(p)).sort();
  if(dabPair.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||dabPair.baselineSha256!==edoxMaintenanceManifestDigest||
     dabPair.fileCount!==edoxMaintenance.fileCount+dabPairAddedPaths.length||dabPair.fileCount!==dabPair.files.length||
     dpFiles.size!==dabPair.fileCount||[...emFiles.keys()].some(p=>!dpFiles.has(p))||
     !same(dpDelta,[...dabPairChangedPaths].sort())||!same(dpAdded,[...dabPairAddedPaths].sort())||
     !same(dabPair.changed,dpDelta)||!same(dabPair.added,dpAdded)||
     dabPair.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid dabigatran studied pair DDI successor manifest delta');
  const dmBytes=readSuccessorSource(dabMaintenanceManifestPath);
  if(sha(dmBytes)!==dabMaintenanceManifestDigest)throw Error('Historical ingredient dabigatran maintenance manifest changed');
  const dm=JSON.parse(dmBytes);
  const dmFiles=new Map(dm.files.map(f=>[f.path,f.sha256]));
  const dmDelta=[...dpFiles.keys()].filter(p=>dmFiles.has(p)&&dpFiles.get(p)!==dmFiles.get(p)).sort();
  const dmAdded=[...dmFiles.keys()].filter(p=>!dpFiles.has(p)).sort();
  if(dm.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||dm.baselineSha256!==dabPairManifestDigest||
     dm.fileCount!==dabPair.fileCount+dabMaintenanceAddedPaths.length||dm.fileCount!==dm.files.length||
     dmFiles.size!==dm.fileCount||[...dpFiles.keys()].some(p=>!dmFiles.has(p))||
     !same(dmDelta,[...dabMaintenanceChangedPaths].sort())||!same(dmAdded,[...dabMaintenanceAddedPaths].sort())||
     !same(dm.changed,dmDelta)||!same(dm.added,dmAdded)||
     dm.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient dabigatran maintenance successor manifest delta');
  const rhBytes=readSuccessorSource(rivaHighManifestPath);
  if(sha(rhBytes)!==rivaHighManifestDigest)throw Error('Historical rivaroxaban higher recurrence manifest changed');
  const rh=JSON.parse(rhBytes);
  const rhFiles=new Map(rh.files.map(f=>[f.path,f.sha256]));
  const rhDelta=[...dmFiles.keys()].filter(p=>rhFiles.has(p)&&dmFiles.get(p)!==rhFiles.get(p)).sort();
  const rhAdded=[...rhFiles.keys()].filter(p=>!dmFiles.has(p)).sort();
  if(rh.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||rh.baselineSha256!==dabMaintenanceManifestDigest||
     rh.fileCount!==dm.fileCount+rivaHighAddedPaths.length||rh.fileCount!==rh.files.length||
     rhFiles.size!==rh.fileCount||[...dmFiles.keys()].some(p=>!rhFiles.has(p))||
     !same(rhDelta,[...rivaHighChangedPaths].sort())||!same(rhAdded,[...rivaHighAddedPaths].sort())||
     !same(rh.changed,rhDelta)||!same(rh.added,rhAdded)||
     rh.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient rivaroxaban higher recurrence successor manifest delta');
  const rmBytes=readSuccessorSource(rivaModerateManifestPath);
  if(sha(rmBytes)!==rivaModerateManifestDigest)throw Error('Historical rivaroxaban moderate renal manifest changed');
  const rm=JSON.parse(rmBytes);
  const rmFiles=new Map(rm.files.map(f=>[f.path,f.sha256]));
  const rmDelta=[...rhFiles.keys()].filter(p=>rmFiles.has(p)&&rhFiles.get(p)!==rmFiles.get(p)).sort();
  const rmAdded=[...rmFiles.keys()].filter(p=>!rhFiles.has(p)).sort();
  if(rm.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||rm.baselineSha256!==rivaHighManifestDigest||
     rm.fileCount!==rh.fileCount+rivaModerateAddedPaths.length||rm.fileCount!==rm.files.length||
     rmFiles.size!==rm.fileCount||[...rhFiles.keys()].some(p=>!rmFiles.has(p))||
     !same(rmDelta,[...rivaModerateChangedPaths].sort())||!same(rmAdded,[...rivaModerateAddedPaths].sort())||
     !same(rm.changed,rmDelta)||!same(rm.added,rmAdded)||
     rm.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient rivaroxaban moderate renal successor manifest delta');
  const wrBytes=readSuccessorSource(workspaceRecoveryManifestPath);
  if(sha(wrBytes)!==workspaceRecoveryManifestDigest)throw Error('Historical workspace recovery manifest changed');
  const wr=JSON.parse(wrBytes);
  const wrFiles=new Map(wr.files.map(f=>[f.path,f.sha256]));
  const wrDelta=[...rmFiles.keys()].filter(p=>wrFiles.has(p)&&rmFiles.get(p)!==wrFiles.get(p)).sort();
  const wrAdded=[...wrFiles.keys()].filter(p=>!rmFiles.has(p)).sort();
  if(wr.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||wr.baselineSha256!==rivaModerateManifestDigest||
     wr.fileCount!==rm.fileCount+workspaceRecoveryAddedPaths.length||wr.fileCount!==wr.files.length||
     wrFiles.size!==wr.fileCount||[...rmFiles.keys()].some(p=>!wrFiles.has(p))||
     !same(wrDelta,[...workspaceRecoveryChangedPaths].sort())||!same(wrAdded,[...workspaceRecoveryAddedPaths].sort())||
     !same(wr.changed,wrDelta)||!same(wr.added,wrAdded)||
     wr.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid workspace loading recovery successor manifest delta');
  const enBytes=readSuccessorSource(edoxNvafManifestPath);
  if(sha(enBytes)!==edoxNvafManifestDigest)throw Error('Historical ingredient edoxaban NVAF manifest changed');
  const en=JSON.parse(enBytes);
  const enFiles=new Map(en.files.map(f=>[f.path,f.sha256]));
  const enDelta=[...wrFiles.keys()].filter(p=>enFiles.has(p)&&wrFiles.get(p)!==enFiles.get(p)).sort();
  const enAdded=[...enFiles.keys()].filter(p=>!wrFiles.has(p)).sort();
  if(en.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||en.baselineSha256!==workspaceRecoveryManifestDigest||
     en.fileCount!==wr.fileCount+edoxNvafAddedPaths.length||en.fileCount!==en.files.length||
     enFiles.size!==en.fileCount||[...wrFiles.keys()].some(p=>!enFiles.has(p))||
     !same(enDelta,[...edoxNvafChangedPaths].sort())||!same(enAdded,[...edoxNvafAddedPaths].sort())||
     !same(en.changed,enDelta)||!same(en.added,enAdded)||
     en.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient edoxaban NVAF preserved-clearance successor manifest delta');
  const dcBytes=readSuccessorSource(doseCorrectionManifestPath);
  if(sha(dcBytes)!==doseCorrectionManifestDigest)throw Error('Historical dose correction navigation manifest changed');
  const dc=JSON.parse(dcBytes);
  const dcFiles=new Map(dc.files.map(f=>[f.path,f.sha256]));
  const dcDelta=[...enFiles.keys()].filter(p=>dcFiles.has(p)&&enFiles.get(p)!==dcFiles.get(p)).sort();
  const dcAdded=[...dcFiles.keys()].filter(p=>!enFiles.has(p)).sort();
  if(dc.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||dc.baselineSha256!==edoxNvafManifestDigest||
     dc.fileCount!==en.fileCount+doseCorrectionAddedPaths.length||dc.fileCount!==dc.files.length||
     dcFiles.size!==dc.fileCount||[...enFiles.keys()].some(p=>!dcFiles.has(p))||
     !same(dcDelta,[...doseCorrectionChangedPaths].sort())||!same(dcAdded,[...doseCorrectionAddedPaths].sort())||
     !same(dc.changed,dcDelta)||!same(dc.added,dcAdded)||
     dc.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid dose correction navigation successor manifest delta');
  const hmBytes=readSuccessorSource(highModerateManifestPath);
  if(sha(hmBytes)!==highModerateManifestDigest)throw Error('Historical high recurrence moderate renal manifest changed');
  const hm=JSON.parse(hmBytes);
  const hmFiles=new Map(hm.files.map(f=>[f.path,f.sha256]));
  const hmDelta=[...dcFiles.keys()].filter(p=>hmFiles.has(p)&&dcFiles.get(p)!==hmFiles.get(p)).sort();
  const hmAdded=[...hmFiles.keys()].filter(p=>!dcFiles.has(p)).sort();
  if(hm.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||hm.baselineSha256!==doseCorrectionManifestDigest||
     hm.fileCount!==dc.fileCount+highModerateAddedPaths.length||hm.fileCount!==hm.files.length||
     hmFiles.size!==hm.fileCount||[...dcFiles.keys()].some(p=>!hmFiles.has(p))||
     !same(hmDelta,[...highModerateChangedPaths].sort())||!same(hmAdded,[...highModerateAddedPaths].sort())||
     !same(hm.changed,hmDelta)||!same(hm.added,hmAdded)||
     hm.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient rivaroxaban high recurrence moderate renal successor manifest delta');
  const arDdiBytes=readSuccessorSource(apixRivaDdiManifestPath);
  if(sha(arDdiBytes)!==apixRivaDdiManifestDigest)throw Error('Historical apixaban rivaroxaban DDI manifest changed');
  const arDdi=JSON.parse(arDdiBytes);
  const arDdiFiles=new Map(arDdi.files.map(f=>[f.path,f.sha256]));
  const arDdiDelta=[...hmFiles.keys()].filter(p=>arDdiFiles.has(p)&&hmFiles.get(p)!==arDdiFiles.get(p)).sort();
  const arDdiAdded=[...arDdiFiles.keys()].filter(p=>!hmFiles.has(p)).sort();
  if(arDdi.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||arDdi.baselineSha256!==highModerateManifestDigest||
     arDdi.fileCount!==hm.fileCount+apixRivaDdiAddedPaths.length||arDdi.fileCount!==arDdi.files.length||
     arDdiFiles.size!==arDdi.fileCount||[...hmFiles.keys()].some(p=>!arDdiFiles.has(p))||
     !same(arDdiDelta,[...apixRivaDdiChangedPaths].sort())||!same(arDdiAdded,[...apixRivaDdiAddedPaths].sort())||
     !same(arDdi.changed,arDdiDelta)||!same(arDdi.added,arDdiAdded)||
     arDdi.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid ingredient apixaban rivaroxaban DDI successor manifest delta');
  const ncBytes=readSuccessorSource(newCaseManifestPath);
  if(sha(ncBytes)!==newCaseManifestDigest)throw Error('Historical new-case coverage successor manifest changed');
  const nc=JSON.parse(ncBytes);
  const ncFiles=new Map(nc.files.map(f=>[f.path,f.sha256]));
  // Preserve the pinned historical manifests. Compare this change against the
  // separately pinned, unchanged Git checkout and disclose older byte drift.
  const checkoutBytes=readSuccessorSource(checkoutBaselinePath);
  if(sha(checkoutBytes)!==checkoutBaselineDigest)throw Error('Checkout baseline provenance changed');
  const checkout=JSON.parse(checkoutBytes);
  const checkoutDifferences=new Map(checkout.differences.map(d=>[d.path,d]));
  if(checkout.baselineCommit!==checkoutBaselineCommit||
     checkout.previousManifest!==apixRivaDdiManifestPath||
     checkout.previousManifestSha256!==apixRivaDdiManifestDigest||
     checkoutDifferences.size!==checkout.differences.length||
     checkout.differences.some(d=>arDdiFiles.get(d.path)!==d.previousSha256||
       !/^[a-f0-9]{64}$/.test(d.gitBaselineSha256)||d.gitBaselineSha256===d.previousSha256||
       !['LINE_ENDING_EQUIVALENT','PREEXISTING_CHECKOUT_DRIFT'].includes(d.kind)))
    throw Error('Invalid checkout baseline provenance');
  const ncDelta=[...arDdiFiles.keys()].filter(p=>ncFiles.has(p)&&
    (checkoutDifferences.get(p)?.gitBaselineSha256||arDdiFiles.get(p))!==ncFiles.get(p)).sort();
  const ncAdded=[...ncFiles.keys()].filter(p=>!arDdiFiles.has(p)).sort();
  if(nc.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||nc.baselineSha256!==apixRivaDdiManifestDigest||
     nc.checkoutBaselineCommit!==checkoutBaselineCommit||nc.checkoutBaselineSha256!==checkoutBaselineDigest||
     nc.fileCount!==arDdi.fileCount+newCaseAddedPaths.length||nc.fileCount!==nc.files.length||
     ncFiles.size!==nc.fileCount||[...arDdiFiles.keys()].some(p=>!ncFiles.has(p))||
     !same(ncDelta,[...newCaseChangedPaths].sort())||!same(ncAdded,[...newCaseAddedPaths].sort())||
     !same(nc.changed,ncDelta)||!same(nc.added,ncAdded)||
     nc.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India new-case coverage successor manifest delta');
  const nextBytes=readSuccessorSource(resolutionNextManifestPath);
  if(sha(nextBytes)!==resolutionNextManifestDigest)throw Error('Assessment resolution predecessor manifest digest mismatch');
  const next=JSON.parse(nextBytes);
  const nextFiles=new Map(next.files.map(f=>[f.path,f.sha256]));
  const nextDelta=[...ncFiles.keys()].filter(p=>nextFiles.has(p)&&ncFiles.get(p)!==nextFiles.get(p)).sort();
  const nextAdded=[...nextFiles.keys()].filter(p=>!ncFiles.has(p)).sort();
  if(next.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||next.baselineSha256!==newCaseManifestDigest||
     next.fileCount!==nc.fileCount+resolutionNextAddedPaths.length||next.fileCount!==next.files.length||
     nextFiles.size!==next.fileCount||[...ncFiles.keys()].some(p=>!nextFiles.has(p))||
     !same(nextDelta,[...resolutionNextChangedPaths].sort())||!same(nextAdded,[...resolutionNextAddedPaths].sort())||
     !same(next.changed,nextDelta)||!same(next.added,nextAdded)||
     next.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India assessment resolution successor manifest delta');
  const overlapReplayBytes=readSuccessorSource(overlapReplayManifestPath);
  if(sha(overlapReplayBytes)!==overlapReplayManifestDigest)throw Error('Overlap replay predecessor manifest digest mismatch');
  const overlapReplay=JSON.parse(overlapReplayBytes);
  const overlapReplayFiles=new Map(overlapReplay.files.map(f=>[f.path,f.sha256]));
  const overlapReplayDelta=[...nextFiles.keys()].filter(p=>overlapReplayFiles.has(p)&&nextFiles.get(p)!==overlapReplayFiles.get(p)).sort();
  const overlapReplayAdded=[...overlapReplayFiles.keys()].filter(p=>!nextFiles.has(p)).sort();
  if(overlapReplay.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||overlapReplay.baselineSha256!==resolutionNextManifestDigest||
     overlapReplay.fileCount!==next.fileCount+overlapReplayAddedPaths.length||overlapReplay.fileCount!==overlapReplay.files.length||
     overlapReplayFiles.size!==overlapReplay.fileCount||[...nextFiles.keys()].some(p=>!overlapReplayFiles.has(p))||
     !same(overlapReplayDelta,[...overlapReplayChangedPaths].sort())||!same(overlapReplayAdded,[...overlapReplayAddedPaths].sort())||
     !same(overlapReplay.changed,overlapReplayDelta)||!same(overlapReplay.added,overlapReplayAdded)||
     overlapReplay.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India NVAF overlap replay successor manifest delta');
  const studiedPairSwitch=JSON.parse(readSuccessorSource(studiedPairSwitchManifestPath));
  const studiedPairSwitchFiles=new Map(studiedPairSwitch.files.map(f=>[f.path,f.sha256]));
  const studiedPairSwitchDelta=[...overlapReplayFiles.keys()].filter(p=>studiedPairSwitchFiles.has(p)&&overlapReplayFiles.get(p)!==studiedPairSwitchFiles.get(p)).sort();
  const studiedPairSwitchAdded=[...studiedPairSwitchFiles.keys()].filter(p=>!overlapReplayFiles.has(p)).sort();
  if(studiedPairSwitch.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||studiedPairSwitch.baselineSha256!==overlapReplayManifestDigest||
     studiedPairSwitch.fileCount!==overlapReplay.fileCount+studiedPairSwitchAddedPaths.length||studiedPairSwitch.fileCount!==studiedPairSwitch.files.length||
     studiedPairSwitchFiles.size!==studiedPairSwitch.fileCount||[...overlapReplayFiles.keys()].some(p=>!studiedPairSwitchFiles.has(p))||
     !same(studiedPairSwitchDelta,[...studiedPairSwitchChangedPaths].sort())||!same(studiedPairSwitchAdded,[...studiedPairSwitchAddedPaths].sort())||
     !same(studiedPairSwitch.changed,studiedPairSwitchDelta)||!same(studiedPairSwitch.added,studiedPairSwitchAdded)||
     studiedPairSwitch.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India studied pair switching safety successor manifest delta');
  const vteStudiedPair=JSON.parse(readSuccessorSource(vteStudiedPairManifestPath));
  const vteStudiedPairFiles=new Map(vteStudiedPair.files.map(f=>[f.path,f.sha256]));
  const vteStudiedPairDelta=[...studiedPairSwitchFiles.keys()].filter(p=>vteStudiedPairFiles.has(p)&&studiedPairSwitchFiles.get(p)!==vteStudiedPairFiles.get(p)).sort();
  const vteStudiedPairAdded=[...vteStudiedPairFiles.keys()].filter(p=>!studiedPairSwitchFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(studiedPairSwitchManifestPath)).digest('hex')!==studiedPairSwitchManifestDigest||
     vteStudiedPair.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||vteStudiedPair.baselineSha256!==studiedPairSwitchManifestDigest||
     vteStudiedPair.fileCount!==studiedPairSwitch.fileCount+vteStudiedPairAddedPaths.length||vteStudiedPair.fileCount!==vteStudiedPair.files.length||
     vteStudiedPairFiles.size!==vteStudiedPair.fileCount||[...studiedPairSwitchFiles.keys()].some(p=>!vteStudiedPairFiles.has(p))||
     !same(vteStudiedPairDelta,[...vteStudiedPairChangedPaths].sort())||!same(vteStudiedPairAdded,[...vteStudiedPairAddedPaths].sort())||
     !same(vteStudiedPair.changed,vteStudiedPairDelta)||!same(vteStudiedPair.added,vteStudiedPairAdded)||
     vteStudiedPair.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India VTE studied pair transition successor manifest delta');
  const nvafMaintenanceTransition=JSON.parse(readSuccessorSource(nvafMaintenanceTransitionManifestPath));
  const nvafMaintenanceTransitionFiles=new Map(nvafMaintenanceTransition.files.map(f=>[f.path,f.sha256]));
  const nvafMaintenanceTransitionDelta=[...vteStudiedPairFiles.keys()].filter(p=>nvafMaintenanceTransitionFiles.has(p)&&vteStudiedPairFiles.get(p)!==nvafMaintenanceTransitionFiles.get(p)).sort();
  const nvafMaintenanceTransitionAdded=[...nvafMaintenanceTransitionFiles.keys()].filter(p=>!vteStudiedPairFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(vteStudiedPairManifestPath)).digest('hex')!==vteStudiedPairManifestDigest||
     nvafMaintenanceTransition.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||nvafMaintenanceTransition.baselineSha256!==vteStudiedPairManifestDigest||
     nvafMaintenanceTransition.fileCount!==vteStudiedPair.fileCount+nvafMaintenanceTransitionAddedPaths.length||nvafMaintenanceTransition.fileCount!==nvafMaintenanceTransition.files.length||
     nvafMaintenanceTransitionFiles.size!==nvafMaintenanceTransition.fileCount||[...vteStudiedPairFiles.keys()].some(p=>!nvafMaintenanceTransitionFiles.has(p))||
     !same(nvafMaintenanceTransitionDelta,[...nvafMaintenanceTransitionChangedPaths].sort())||!same(nvafMaintenanceTransitionAdded,[...nvafMaintenanceTransitionAddedPaths].sort())||
     !same(nvafMaintenanceTransition.changed,nvafMaintenanceTransitionDelta)||!same(nvafMaintenanceTransition.added,nvafMaintenanceTransitionAdded)||
     nvafMaintenanceTransition.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India NVAF maintenance correction transition successor manifest delta');
  const backendByteRestore=JSON.parse(readSuccessorSource(backendByteRestoreManifestPath));
  const backendByteRestoreFiles=new Map(backendByteRestore.files.map(f=>[f.path,f.sha256]));
  const backendByteRestoreDelta=[...nvafMaintenanceTransitionFiles.keys()].filter(p=>backendByteRestoreFiles.has(p)&&nvafMaintenanceTransitionFiles.get(p)!==backendByteRestoreFiles.get(p)).sort();
  const backendByteRestoreAdded=[...backendByteRestoreFiles.keys()].filter(p=>!nvafMaintenanceTransitionFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(nvafMaintenanceTransitionManifestPath)).digest('hex')!==nvafMaintenanceTransitionManifestDigest||
     backendByteRestore.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||backendByteRestore.baselineSha256!==nvafMaintenanceTransitionManifestDigest||
     backendByteRestore.fileCount!==nvafMaintenanceTransition.fileCount+backendByteRestoreAddedPaths.length||backendByteRestore.fileCount!==backendByteRestore.files.length||
     backendByteRestoreFiles.size!==backendByteRestore.fileCount||[...nvafMaintenanceTransitionFiles.keys()].some(p=>!backendByteRestoreFiles.has(p))||
     !same(backendByteRestoreDelta,[...backendByteRestoreChangedPaths].sort())||!same(backendByteRestoreAdded,[...backendByteRestoreAddedPaths].sort())||
     !same(backendByteRestore.changed,backendByteRestoreDelta)||!same(backendByteRestore.added,backendByteRestoreAdded)||
     backendByteRestore.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India backend byte restoration successor manifest delta');
  const reducedEdox=JSON.parse(readSuccessorSource(reducedEdoxManifestPath));
  const reducedEdoxFiles=new Map(reducedEdox.files.map(f=>[f.path,f.sha256]));
  const reducedEdoxDelta=[...backendByteRestoreFiles.keys()].filter(p=>reducedEdoxFiles.has(p)&&backendByteRestoreFiles.get(p)!==reducedEdoxFiles.get(p)).sort();
  const reducedEdoxAdded=[...reducedEdoxFiles.keys()].filter(p=>!backendByteRestoreFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(backendByteRestoreManifestPath)).digest('hex')!==backendByteRestoreManifestDigest||
     reducedEdox.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||reducedEdox.baselineSha256!==backendByteRestoreManifestDigest||
     reducedEdox.fileCount!==backendByteRestore.fileCount+reducedEdoxAddedPaths.length||reducedEdox.fileCount!==reducedEdox.files.length||
     reducedEdoxFiles.size!==reducedEdox.fileCount||[...backendByteRestoreFiles.keys()].some(p=>!reducedEdoxFiles.has(p))||
     !same(reducedEdoxDelta,[...reducedEdoxChangedPaths].sort())||!same(reducedEdoxAdded,[...reducedEdoxAddedPaths].sort())||
     !same(reducedEdox.changed,reducedEdoxDelta)||!same(reducedEdox.added,reducedEdoxAdded)||
     reducedEdox.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India reduced edoxaban successor manifest delta');
  const extendedVteDigoxin=JSON.parse(readSuccessorSource(extendedVteDigoxinManifestPath));
  const extendedVteDigoxinFiles=new Map(extendedVteDigoxin.files.map(f=>[f.path,f.sha256]));
  const extendedVteDigoxinDelta=[...reducedEdoxFiles.keys()].filter(p=>extendedVteDigoxinFiles.has(p)&&reducedEdoxFiles.get(p)!==extendedVteDigoxinFiles.get(p)).sort();
  const extendedVteDigoxinAdded=[...extendedVteDigoxinFiles.keys()].filter(p=>!reducedEdoxFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(reducedEdoxManifestPath)).digest('hex')!==reducedEdoxManifestDigest||
     extendedVteDigoxin.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||extendedVteDigoxin.baselineSha256!==reducedEdoxManifestDigest||
     extendedVteDigoxin.fileCount!==reducedEdox.fileCount+extendedVteDigoxinAddedPaths.length||extendedVteDigoxin.fileCount!==extendedVteDigoxin.files.length||
     extendedVteDigoxinFiles.size!==extendedVteDigoxin.fileCount||[...reducedEdoxFiles.keys()].some(p=>!extendedVteDigoxinFiles.has(p))||
     !same(extendedVteDigoxinDelta,[...extendedVteDigoxinChangedPaths].sort())||!same(extendedVteDigoxinAdded,[...extendedVteDigoxinAddedPaths].sort())||
     !same(extendedVteDigoxin.changed,extendedVteDigoxinDelta)||!same(extendedVteDigoxin.added,extendedVteDigoxinAdded)||
     extendedVteDigoxin.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India extended VTE digoxin successor manifest delta');
  const dabExtendedConduction=JSON.parse(readSuccessorSource(dabExtendedConductionManifestPath));
  const dabExtendedConductionFiles=new Map(dabExtendedConduction.files.map(f=>[f.path,f.sha256]));
  const dabExtendedConductionDelta=[...extendedVteDigoxinFiles.keys()].filter(p=>dabExtendedConductionFiles.has(p)&&extendedVteDigoxinFiles.get(p)!==dabExtendedConductionFiles.get(p)).sort();
  const dabExtendedConductionAdded=[...dabExtendedConductionFiles.keys()].filter(p=>!extendedVteDigoxinFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(extendedVteDigoxinManifestPath)).digest('hex')!==extendedVteDigoxinManifestDigest||
     dabExtendedConduction.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||dabExtendedConduction.baselineSha256!==extendedVteDigoxinManifestDigest||
     dabExtendedConduction.fileCount!==extendedVteDigoxin.fileCount+dabExtendedConductionAddedPaths.length||dabExtendedConduction.fileCount!==dabExtendedConduction.files.length||
     dabExtendedConductionFiles.size!==dabExtendedConduction.fileCount||[...extendedVteDigoxinFiles.keys()].some(p=>!dabExtendedConductionFiles.has(p))||
     !same(dabExtendedConductionDelta,[...dabExtendedConductionChangedPaths].sort())||!same(dabExtendedConductionAdded,[...dabExtendedConductionAddedPaths].sort())||
     !same(dabExtendedConduction.changed,dabExtendedConductionDelta)||!same(dabExtendedConduction.added,dabExtendedConductionAdded)||
     dabExtendedConduction.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India dabigatran extended conduction successor manifest delta');
  const renalCoMed=JSON.parse(readSuccessorSource(renalCoMedManifestPath));
  const renalCoMedFiles=new Map(renalCoMed.files.map(f=>[f.path,f.sha256]));
  const renalCoMedDelta=[...dabExtendedConductionFiles.keys()].filter(p=>renalCoMedFiles.has(p)&&dabExtendedConductionFiles.get(p)!==renalCoMedFiles.get(p)).sort();
  const renalCoMedAdded=[...renalCoMedFiles.keys()].filter(p=>!dabExtendedConductionFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(dabExtendedConductionManifestPath)).digest('hex')!==dabExtendedConductionManifestDigest||
     renalCoMed.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||renalCoMed.baselineSha256!==dabExtendedConductionManifestDigest||
     renalCoMed.fileCount!==dabExtendedConduction.fileCount+renalCoMedAddedPaths.length||renalCoMed.fileCount!==renalCoMed.files.length||
     renalCoMedFiles.size!==renalCoMed.fileCount||[...dabExtendedConductionFiles.keys()].some(p=>!renalCoMedFiles.has(p))||
     !same(renalCoMedDelta,[...renalCoMedChangedPaths].sort())||!same(renalCoMedAdded,[...renalCoMedAddedPaths].sort())||
     !same(renalCoMed.changed,renalCoMedDelta)||!same(renalCoMed.added,renalCoMedAdded)||
     renalCoMed.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India renal co-medication successor manifest delta');
  const rivaExtendedPair=JSON.parse(readSuccessorSource(rivaExtendedPairManifestPath));
  const rivaExtendedPairFiles=new Map(rivaExtendedPair.files.map(f=>[f.path,f.sha256]));
  const rivaExtendedPairDelta=[...renalCoMedFiles.keys()].filter(p=>rivaExtendedPairFiles.has(p)&&renalCoMedFiles.get(p)!==rivaExtendedPairFiles.get(p)).sort();
  const rivaExtendedPairAdded=[...rivaExtendedPairFiles.keys()].filter(p=>!renalCoMedFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(renalCoMedManifestPath)).digest('hex')!==renalCoMedManifestDigest||
     rivaExtendedPair.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||rivaExtendedPair.baselineSha256!==renalCoMedManifestDigest||
     rivaExtendedPair.fileCount!==renalCoMed.fileCount+rivaExtendedPairAddedPaths.length||rivaExtendedPair.fileCount!==rivaExtendedPair.files.length||
     rivaExtendedPairFiles.size!==rivaExtendedPair.fileCount||[...renalCoMedFiles.keys()].some(p=>!rivaExtendedPairFiles.has(p))||
     !same(rivaExtendedPairDelta,[...rivaExtendedPairChangedPaths].sort())||!same(rivaExtendedPairAdded,[...rivaExtendedPairAddedPaths].sort())||
     !same(rivaExtendedPair.changed,rivaExtendedPairDelta)||!same(rivaExtendedPair.added,rivaExtendedPairAdded)||
     rivaExtendedPair.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India rivaroxaban extended pair successor manifest delta');
  const acOverlap=JSON.parse(readSuccessorSource(acOverlapManifestPath));
  const acOverlapFiles=new Map(acOverlap.files.map(f=>[f.path,f.sha256]));
  const acOverlapDelta=[...rivaExtendedPairFiles.keys()].filter(p=>acOverlapFiles.has(p)&&rivaExtendedPairFiles.get(p)!==acOverlapFiles.get(p)).sort();
  const acOverlapAdded=[...acOverlapFiles.keys()].filter(p=>!rivaExtendedPairFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(rivaExtendedPairManifestPath)).digest('hex')!==rivaExtendedPairManifestDigest||
     acOverlap.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||acOverlap.baselineSha256!==rivaExtendedPairManifestDigest||
     acOverlap.fileCount!==rivaExtendedPair.fileCount+acOverlapAddedPaths.length||acOverlap.fileCount!==acOverlap.files.length||
     acOverlapFiles.size!==acOverlap.fileCount||[...rivaExtendedPairFiles.keys()].some(p=>!acOverlapFiles.has(p))||
     !same(acOverlapDelta,[...acOverlapChangedPaths].sort())||!same(acOverlapAdded,[...acOverlapAddedPaths].sort())||
     !same(acOverlap.changed,acOverlapDelta)||!same(acOverlap.added,acOverlapAdded)||
     acOverlap.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India anticoagulant overlap successor manifest delta');
  const hepaticSnapshot=JSON.parse(readSuccessorSource(hepaticSnapshotManifestPath));
  const hepaticSnapshotFiles=new Map(hepaticSnapshot.files.map(f=>[f.path,f.sha256]));
  const hepaticSnapshotDelta=[...acOverlapFiles.keys()].filter(p=>hepaticSnapshotFiles.has(p)&&acOverlapFiles.get(p)!==hepaticSnapshotFiles.get(p)).sort();
  const hepaticSnapshotAdded=[...hepaticSnapshotFiles.keys()].filter(p=>!acOverlapFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(acOverlapManifestPath)).digest('hex')!==acOverlapManifestDigest||
     hepaticSnapshot.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||hepaticSnapshot.baselineSha256!==acOverlapManifestDigest||
     hepaticSnapshot.fileCount!==acOverlap.fileCount+hepaticSnapshotAddedPaths.length||hepaticSnapshot.fileCount!==hepaticSnapshot.files.length||
     hepaticSnapshotFiles.size!==hepaticSnapshot.fileCount||[...acOverlapFiles.keys()].some(p=>!hepaticSnapshotFiles.has(p))||
     !same(hepaticSnapshotDelta,[...hepaticSnapshotChangedPaths].sort())||!same(hepaticSnapshotAdded,[...hepaticSnapshotAddedPaths].sort())||
     !same(hepaticSnapshot.changed,hepaticSnapshotDelta)||!same(hepaticSnapshot.added,hepaticSnapshotAdded)||
     hepaticSnapshot.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India hepatic snapshot successor manifest delta');
  const renalContext=JSON.parse(readSuccessorSource(renalContextManifestPath));
  const renalContextFiles=new Map(renalContext.files.map(f=>[f.path,f.sha256]));
  const renalContextDelta=[...hepaticSnapshotFiles.keys()].filter(p=>renalContextFiles.has(p)&&hepaticSnapshotFiles.get(p)!==renalContextFiles.get(p)).sort();
  const renalContextAdded=[...renalContextFiles.keys()].filter(p=>!hepaticSnapshotFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(hepaticSnapshotManifestPath)).digest('hex')!==hepaticSnapshotManifestDigest||
     renalContext.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||renalContext.baselineSha256!==hepaticSnapshotManifestDigest||
     renalContext.fileCount!==hepaticSnapshot.fileCount+renalContextAddedPaths.length||renalContext.fileCount!==renalContext.files.length||
     renalContextFiles.size!==renalContext.fileCount||[...hepaticSnapshotFiles.keys()].some(p=>!renalContextFiles.has(p))||
     !same(renalContextDelta,[...renalContextChangedPaths].sort())||!same(renalContextAdded,[...renalContextAddedPaths].sort())||
     !same(renalContext.changed,renalContextDelta)||!same(renalContext.added,renalContextAdded)||
     renalContext.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India renal context successor manifest delta');
  const medSwitch=JSON.parse(readSuccessorSource(medSwitchManifestPath));
  const medSwitchFiles=new Map(medSwitch.files.map(f=>[f.path,f.sha256]));
  const medSwitchDelta=[...renalContextFiles.keys()].filter(p=>medSwitchFiles.has(p)&&renalContextFiles.get(p)!==medSwitchFiles.get(p)).sort();
  const medSwitchAdded=[...medSwitchFiles.keys()].filter(p=>!renalContextFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(renalContextManifestPath)).digest('hex')!==renalContextManifestDigest||
     medSwitch.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||medSwitch.baselineSha256!==renalContextManifestDigest||
     medSwitch.fileCount!==renalContext.fileCount+medSwitchAddedPaths.length||medSwitch.fileCount!==medSwitch.files.length||
     medSwitchFiles.size!==medSwitch.fileCount||[...renalContextFiles.keys()].some(p=>!medSwitchFiles.has(p))||
     !same(medSwitchDelta,[...medSwitchChangedPaths].sort())||!same(medSwitchAdded,[...medSwitchAddedPaths].sort())||
     !same(medSwitch.changed,medSwitchDelta)||!same(medSwitch.added,medSwitchAdded)||
     medSwitch.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India medication and switch integrity successor manifest delta');
  const moderatePair=JSON.parse(readSuccessorSource(moderatePairManifestPath));
  const moderatePairFiles=new Map(moderatePair.files.map(f=>[f.path,f.sha256]));
  const moderatePairDelta=[...medSwitchFiles.keys()].filter(p=>moderatePairFiles.has(p)&&medSwitchFiles.get(p)!==moderatePairFiles.get(p)).sort();
  const moderatePairAdded=[...moderatePairFiles.keys()].filter(p=>!medSwitchFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(medSwitchManifestPath)).digest('hex')!==medSwitchManifestDigest||
     moderatePair.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||moderatePair.baselineSha256!==medSwitchManifestDigest||
     moderatePair.fileCount!==medSwitch.fileCount+moderatePairAddedPaths.length||moderatePair.fileCount!==moderatePair.files.length||
     moderatePairFiles.size!==moderatePair.fileCount||[...medSwitchFiles.keys()].some(p=>!moderatePairFiles.has(p))||
     !same(moderatePairDelta,[...moderatePairChangedPaths].sort())||!same(moderatePairAdded,[...moderatePairAddedPaths].sort())||
     !same(moderatePair.changed,moderatePairDelta)||!same(moderatePair.added,moderatePairAdded)||
     moderatePair.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India moderate renal co-medication successor manifest delta');
  const ddiSwitchCompletion=JSON.parse(readSuccessorSource(ddiSwitchCompletionManifestPath));
  const ddiSwitchCompletionFiles=new Map(ddiSwitchCompletion.files.map(f=>[f.path,f.sha256]));
  const ddiSwitchCompletionDelta=[...moderatePairFiles.keys()].filter(p=>ddiSwitchCompletionFiles.has(p)&&moderatePairFiles.get(p)!==ddiSwitchCompletionFiles.get(p)).sort();
  const ddiSwitchCompletionAdded=[...ddiSwitchCompletionFiles.keys()].filter(p=>!moderatePairFiles.has(p)).sort();
  if(createHash('sha256').update(readSuccessorSource(moderatePairManifestPath)).digest('hex')!==moderatePairManifestDigest||
     ddiSwitchCompletion.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||ddiSwitchCompletion.baselineSha256!==moderatePairManifestDigest||
     ddiSwitchCompletion.fileCount!==moderatePair.fileCount+ddiSwitchCompletionAddedPaths.length||ddiSwitchCompletion.fileCount!==ddiSwitchCompletion.files.length||
     ddiSwitchCompletionFiles.size!==ddiSwitchCompletion.fileCount||[...moderatePairFiles.keys()].some(p=>!ddiSwitchCompletionFiles.has(p))||
     !same(ddiSwitchCompletionDelta,[...ddiSwitchCompletionChangedPaths].sort())||!same(ddiSwitchCompletionAdded,[...ddiSwitchCompletionAddedPaths].sort())||
     !same(ddiSwitchCompletion.changed,ddiSwitchCompletionDelta)||!same(ddiSwitchCompletion.added,ddiSwitchCompletionAdded)||
     ddiSwitchCompletion.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))
    throw Error('Invalid India DDI and switching completion successor manifest delta');
  if(sha(readSuccessorSource(ddiSwitchCompletionManifestPath))!==workflowBaselineDigest)throw Error('Historical DDI and switching completion manifest changed');
  const workflow=JSON.parse(readSuccessorSource(workflowManifestPath));
  const workflowFiles=new Map(workflow.files.map(f=>[f.path,f.sha256]));
  const workflowDelta=[...ddiSwitchCompletionFiles.keys()].filter(p=>workflowFiles.has(p)&&ddiSwitchCompletionFiles.get(p)!==workflowFiles.get(p)).sort();
  const workflowAdded=[...workflowFiles.keys()].filter(p=>!ddiSwitchCompletionFiles.has(p)).sort();
  if(workflow.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||workflow.baselineSha256!==workflowBaselineDigest||workflow.fileCount!==ddiSwitchCompletion.fileCount+workflowAddedPaths.length||workflow.fileCount!==workflow.files.length||workflowFiles.size!==workflow.fileCount||[...ddiSwitchCompletionFiles.keys()].some(p=>!workflowFiles.has(p))||!same(workflowDelta,workflowChangedPaths)||!same(workflowAdded,workflowAddedPaths)||!same(workflow.changed,workflowDelta)||!same(workflow.added,workflowAdded)||workflow.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid workflow overview successor manifest delta');
  if(sha(readSuccessorSource(workflowManifestPath))!==clinicalWorkspaceBaselineDigest)throw Error('Historical workflow overview manifest changed');
  const clinicalWorkspace=JSON.parse(readSuccessorSource(clinicalWorkspaceManifestPath));
  const clinicalWorkspaceFiles=new Map(clinicalWorkspace.files.map(f=>[f.path,f.sha256]));
  const clinicalWorkspaceDelta=[...workflowFiles.keys()].filter(p=>clinicalWorkspaceFiles.has(p)&&workflowFiles.get(p)!==clinicalWorkspaceFiles.get(p)).sort();
  const clinicalWorkspaceAdded=[...clinicalWorkspaceFiles.keys()].filter(p=>!workflowFiles.has(p)).sort();
  if(clinicalWorkspace.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||clinicalWorkspace.baselineSha256!==clinicalWorkspaceBaselineDigest||clinicalWorkspace.fileCount!==workflow.fileCount+clinicalWorkspaceAddedPaths.length||clinicalWorkspace.fileCount!==clinicalWorkspace.files.length||clinicalWorkspaceFiles.size!==clinicalWorkspace.fileCount||[...workflowFiles.keys()].some(p=>!clinicalWorkspaceFiles.has(p))||!same(clinicalWorkspaceDelta,clinicalWorkspaceChangedPaths)||!same(clinicalWorkspaceAdded,clinicalWorkspaceAddedPaths)||!same(clinicalWorkspace.changed,clinicalWorkspaceDelta)||!same(clinicalWorkspace.added,clinicalWorkspaceAdded)||clinicalWorkspace.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid clinical workspace successor manifest delta');
  if(sha(readSuccessorSource(clinicalWorkspaceManifestPath))!==validation108BaselineDigest)throw Error('Historical clinical workspace manifest changed');
  const validation108=JSON.parse(readSuccessorSource(validation108ManifestPath));
  const validation108Files=new Map(validation108.files.map(f=>[f.path,f.sha256]));
  const validation108Delta=[...clinicalWorkspaceFiles.keys()].filter(p=>validation108Files.has(p)&&clinicalWorkspaceFiles.get(p)!==validation108Files.get(p)).sort();
  const validation108Added=[...validation108Files.keys()].filter(p=>!clinicalWorkspaceFiles.has(p)).sort();
  if(validation108.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||validation108.baselineSha256!==validation108BaselineDigest||validation108.fileCount!==clinicalWorkspace.fileCount+validation108AddedPaths.length||validation108.fileCount!==validation108.files.length||validation108Files.size!==validation108.fileCount||[...clinicalWorkspaceFiles.keys()].some(p=>!validation108Files.has(p))||!same(validation108Delta,validation108ChangedPaths)||!same(validation108Added,validation108AddedPaths)||!same(validation108.changed,validation108Delta)||!same(validation108.added,validation108Added)||validation108.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid clinical validation 1.08 successor manifest delta');
  if(sha(readSuccessorSource(validation108ManifestPath))!==brandNav109BaselineDigest)throw Error('Historical clinical validation 1.08 manifest changed');
  const brandNav109=JSON.parse(readSuccessorSource(brandNav109ManifestPath));
  const brandNav109Files=new Map(brandNav109.files.map(f=>[f.path,f.sha256]));
  const brandNav109Delta=[...validation108Files.keys()].filter(p=>brandNav109Files.has(p)&&validation108Files.get(p)!==brandNav109Files.get(p)).sort();
  const brandNav109Added=[...brandNav109Files.keys()].filter(p=>!validation108Files.has(p)).sort();
  if(brandNav109.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||brandNav109.baselineSha256!==brandNav109BaselineDigest||brandNav109.fileCount!==validation108.fileCount+brandNav109AddedPaths.length||brandNav109.fileCount!==brandNav109.files.length||brandNav109Files.size!==brandNav109.fileCount||[...validation108Files.keys()].some(p=>!brandNav109Files.has(p))||!same(brandNav109Delta,brandNav109ChangedPaths)||!same(brandNav109Added,brandNav109AddedPaths)||!same(brandNav109.changed,brandNav109Delta)||!same(brandNav109.added,brandNav109Added)||brandNav109.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid brand and navigation 1.09 successor manifest delta');
  if(sha(readSuccessorSource(brandNav109ManifestPath))!==brandExit110BaselineDigest)throw Error('Historical brand and navigation 1.09 manifest changed');
  const brandExit110=JSON.parse(readSuccessorSource(brandExit110ManifestPath));
  const brandExit110Files=new Map(brandExit110.files.map(f=>[f.path,f.sha256]));
  const brandExit110Delta=[...brandNav109Files.keys()].filter(p=>brandExit110Files.has(p)&&brandNav109Files.get(p)!==brandExit110Files.get(p)).sort();
  const brandExit110Added=[...brandExit110Files.keys()].filter(p=>!brandNav109Files.has(p)).sort();
  if(brandExit110.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||brandExit110.baselineSha256!==brandExit110BaselineDigest||brandExit110.fileCount!==brandNav109.fileCount+brandExit110AddedPaths.length||brandExit110.fileCount!==brandExit110.files.length||brandExit110Files.size!==brandExit110.fileCount||[...brandNav109Files.keys()].some(p=>!brandExit110Files.has(p))||!same(brandExit110Delta,brandExit110ChangedPaths)||!same(brandExit110Added,brandExit110AddedPaths)||!same(brandExit110.changed,brandExit110Delta)||!same(brandExit110.added,brandExit110Added)||brandExit110.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid clickable brand exit 1.10 successor manifest delta');
  if(sha(readSuccessorSource(brandExit110ManifestPath))!==offlinePwa111BaselineDigest)throw Error('Historical clickable brand exit 1.10 manifest changed');
  const offlinePwa111=JSON.parse(readSuccessorSource(offlinePwa111ManifestPath));
  const offlinePwa111Files=new Map(offlinePwa111.files.map(f=>[f.path,f.sha256]));
  const offlinePwa111Delta=[...brandExit110Files.keys()].filter(p=>offlinePwa111Files.has(p)&&brandExit110Files.get(p)!==offlinePwa111Files.get(p)).sort();
  const offlinePwa111Added=[...offlinePwa111Files.keys()].filter(p=>!brandExit110Files.has(p)).sort();
  if(offlinePwa111.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||offlinePwa111.baselineSha256!==offlinePwa111BaselineDigest||offlinePwa111.fileCount!==brandExit110.fileCount+offlinePwa111AddedPaths.length||offlinePwa111.fileCount!==offlinePwa111.files.length||offlinePwa111Files.size!==offlinePwa111.fileCount||[...brandExit110Files.keys()].some(p=>!offlinePwa111Files.has(p))||!same(offlinePwa111Delta,offlinePwa111ChangedPaths)||!same(offlinePwa111Added,offlinePwa111AddedPaths)||!same(offlinePwa111.changed,offlinePwa111Delta)||!same(offlinePwa111.added,offlinePwa111Added)||offlinePwa111.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid offline PWA 1.11 successor manifest delta');
  if(sha(readSuccessorSource(offlinePwa111ManifestPath))!==offlineWs112BaselineDigest)throw Error('Historical offline PWA 1.11 manifest changed');
  const offlineWs112=JSON.parse(readSuccessorSource(offlineWs112ManifestPath));
  const offlineWs112Files=new Map(offlineWs112.files.map(f=>[f.path,f.sha256]));
  const offlineWs112Delta=[...offlinePwa111Files.keys()].filter(p=>offlineWs112Files.has(p)&&offlinePwa111Files.get(p)!==offlineWs112Files.get(p)).sort();
  const offlineWs112Added=[...offlineWs112Files.keys()].filter(p=>!offlinePwa111Files.has(p)).sort();
  if(offlineWs112.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||offlineWs112.baselineSha256!==offlineWs112BaselineDigest||offlineWs112.fileCount!==offlinePwa111.fileCount+offlineWs112AddedPaths.length||offlineWs112.fileCount!==offlineWs112.files.length||offlineWs112Files.size!==offlineWs112.fileCount||[...offlinePwa111Files.keys()].some(p=>!offlineWs112Files.has(p))||!same(offlineWs112Delta,offlineWs112ChangedPaths)||!same(offlineWs112Added,offlineWs112AddedPaths)||!same(offlineWs112.changed,offlineWs112Delta)||!same(offlineWs112.added,offlineWs112Added)||offlineWs112.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid offline workspace 1.12 successor manifest delta');
  if(sha(readSuccessorSource(offlineWs112ManifestPath))!==master113BaselineDigest)throw Error('Historical offline workspace 1.12 manifest changed');
  const master113=JSON.parse(readSuccessorSource(master113ManifestPath));
  const master113Files=new Map(master113.files.map(f=>[f.path,f.sha256]));
  const master113Delta=[...offlineWs112Files.keys()].filter(p=>master113Files.has(p)&&offlineWs112Files.get(p)!==master113Files.get(p)).sort();
  const master113Added=[...master113Files.keys()].filter(p=>!offlineWs112Files.has(p)).sort();
  if(master113.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||master113.baselineSha256!==master113BaselineDigest||master113.fileCount!==offlineWs112.fileCount+master113AddedPaths.length||master113.fileCount!==master113.files.length||master113Files.size!==master113.fileCount||[...offlineWs112Files.keys()].some(p=>!master113Files.has(p))||!same(master113Delta,master113ChangedPaths)||!same(master113Added,master113AddedPaths)||!same(master113.changed,master113Delta)||!same(master113.added,master113Added)||master113.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid master upgrade 1.13 successor manifest delta');
  if(sha(readSuccessorSource(master113ManifestPath))!==uiUx114BaselineDigest)throw Error('Historical master 1.13 manifest changed');
  const uiUx114=JSON.parse(readSuccessorSource(uiUx114ManifestPath));
  const uiUx114Files=new Map(uiUx114.files.map(f=>[f.path,f.sha256]));
  const uiUx114Delta=[...master113Files.keys()].filter(p=>uiUx114Files.has(p)&&master113Files.get(p)!==uiUx114Files.get(p)).sort();
  const uiUx114Added=[...uiUx114Files.keys()].filter(p=>!master113Files.has(p)).sort();
  if(uiUx114.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||uiUx114.baselineSha256!==uiUx114BaselineDigest||uiUx114.fileCount!==master113.fileCount+uiUx114AddedPaths.length||uiUx114.fileCount!==uiUx114.files.length||uiUx114Files.size!==uiUx114.fileCount||[...master113Files.keys()].some(p=>!uiUx114Files.has(p))||!same(uiUx114Delta,uiUx114ChangedPaths)||!same(uiUx114Added,uiUx114AddedPaths)||!same(uiUx114.changed,uiUx114Delta)||!same(uiUx114.added,uiUx114Added)||uiUx114.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid UI/UX 1.14 successor manifest delta');
  if(sha(readSuccessorSource(uiUx114ManifestPath))!==workflow115BaselineDigest)throw Error('Historical UI/UX 1.14 manifest changed');
  const workflow115=JSON.parse(readSuccessorSource(workflow115ManifestPath));
  const workflow115Files=new Map(workflow115.files.map(f=>[f.path,f.sha256]));
  const workflow115Delta=[...uiUx114Files.keys()].filter(p=>workflow115Files.has(p)&&uiUx114Files.get(p)!==workflow115Files.get(p)).sort();
  const workflow115Added=[...workflow115Files.keys()].filter(p=>!uiUx114Files.has(p)).sort();
  if(workflow115.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||workflow115.baselineSha256!==workflow115BaselineDigest||workflow115.fileCount!==uiUx114.fileCount+workflow115AddedPaths.length||workflow115.fileCount!==workflow115.files.length||workflow115Files.size!==workflow115.fileCount||[...uiUx114Files.keys()].some(p=>!workflow115Files.has(p))||!same(workflow115Delta,workflow115ChangedPaths)||!same(workflow115Added,workflow115AddedPaths)||!same(workflow115.changed,workflow115Delta)||!same(workflow115.added,workflow115Added)||workflow115.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid workflow 1.15 successor manifest delta');
  if(sha(readSuccessorSource(workflow115ManifestPath))!==release116BaselineDigest)throw Error('Historical workflow 1.15 manifest changed');
  const release116=JSON.parse(readSuccessorSource(release116ManifestPath));
  const release116Files=new Map(release116.files.map(f=>[f.path,f.sha256]));
  const release116Delta=[...workflow115Files.keys()].filter(p=>release116Files.has(p)&&workflow115Files.get(p)!==release116Files.get(p)).sort();
  const release116Added=[...release116Files.keys()].filter(p=>!workflow115Files.has(p)).sort();
  if(release116.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release116.baselineSha256!==release116BaselineDigest||release116.fileCount!==workflow115.fileCount+release116AddedPaths.length||release116.fileCount!==release116.files.length||release116Files.size!==release116.fileCount||[...workflow115Files.keys()].some(p=>!release116Files.has(p))||!same(release116Delta,release116ChangedPaths)||!same(release116Added,release116AddedPaths)||!same(release116.changed,release116Delta)||!same(release116.added,release116Added)||release116.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.16 successor manifest delta');
  if(sha(readSuccessorSource(release116ManifestPath))!==release117BaselineDigest)throw Error('Historical release 1.16 manifest changed');
  const release117=JSON.parse(readSuccessorSource(release117ManifestPath));
  const release117Files=new Map(release117.files.map(f=>[f.path,f.sha256]));
  const release117Delta=[...release116Files.keys()].filter(p=>release117Files.has(p)&&release116Files.get(p)!==release117Files.get(p)).sort();
  const release117Added=[...release117Files.keys()].filter(p=>!release116Files.has(p)).sort();
  if(release117.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release117.baselineSha256!==release117BaselineDigest||release117.fileCount!==release116.fileCount+release117AddedPaths.length||release117.fileCount!==release117.files.length||release117Files.size!==release117.fileCount||[...release116Files.keys()].some(p=>!release117Files.has(p))||!same(release117Delta,release117ChangedPaths)||!same(release117Added,release117AddedPaths)||!same(release117.changed,release117Delta)||!same(release117.added,release117Added)||release117.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.17 successor manifest delta');
  if(sha(readSuccessorSource(release117ManifestPath))!==release121BaselineDigest)throw Error('Historical release 1.17 manifest changed');
  const release121=JSON.parse(readSuccessorSource(release121ManifestPath));
  const release121Files=new Map(release121.files.map(f=>[f.path,f.sha256]));
  const release121Delta=[...release117Files.keys()].filter(p=>release121Files.has(p)&&release117Files.get(p)!==release121Files.get(p)).sort();
  const release121Added=[...release121Files.keys()].filter(p=>!release117Files.has(p)).sort();
  if(release121.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release121.baselineSha256!==release121BaselineDigest||release121.fileCount!==release117.fileCount+release121AddedPaths.length||release121.fileCount!==release121.files.length||release121Files.size!==release121.fileCount||[...release117Files.keys()].some(p=>!release121Files.has(p))||!same(release121Delta,release121ChangedPaths)||!same(release121Added,release121AddedPaths)||!same(release121.changed,release121Delta)||!same(release121.added,release121Added)||release121.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.21 successor manifest delta');
  if(sha(readSuccessorSource(release121ManifestPath))!==release122BaselineDigest)throw Error('Historical release 1.21 manifest changed');
  const release122=JSON.parse(readSuccessorSource(release122ManifestPath));
  const release122Files=new Map(release122.files.map(f=>[f.path,f.sha256]));
  const release122Delta=[...release121Files.keys()].filter(p=>release122Files.has(p)&&release121Files.get(p)!==release122Files.get(p)).sort();
  const release122Added=[...release122Files.keys()].filter(p=>!release121Files.has(p)).sort();
  if(release122.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release122.baselineSha256!==release122BaselineDigest||release122.fileCount!==release121.fileCount+release122AddedPaths.length||release122.fileCount!==release122.files.length||release122Files.size!==release122.fileCount||[...release121Files.keys()].some(p=>!release122Files.has(p))||!same(release122Delta,release122ChangedPaths)||!same(release122Added,release122AddedPaths)||!same(release122.changed,release122Delta)||!same(release122.added,release122Added)||release122.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.22 successor manifest delta');
  if(sha(readSuccessorSource(release122ManifestPath))!==release123BaselineDigest)throw Error('Historical release 1.22 manifest changed');
  const release123=JSON.parse(readSuccessorSource(release123ManifestPath));
  const release123Files=new Map(release123.files.map(f=>[f.path,f.sha256]));
  const release123Delta=[...release122Files.keys()].filter(p=>release123Files.has(p)&&release122Files.get(p)!==release123Files.get(p)).sort();
  const release123Added=[...release123Files.keys()].filter(p=>!release122Files.has(p)).sort();
  if(release123.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release123.baselineSha256!==release123BaselineDigest||release123.fileCount!==release122.fileCount+release123AddedPaths.length||release123.fileCount!==release123.files.length||release123Files.size!==release123.fileCount||[...release122Files.keys()].some(p=>!release123Files.has(p))||!same(release123Delta,release123ChangedPaths)||!same(release123Added,release123AddedPaths)||!same(release123.changed,release123Delta)||!same(release123.added,release123Added)||release123.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.23 successor manifest delta');
  if(sha(readSuccessorSource(release123ManifestPath))!==release124BaselineDigest)throw Error('Historical release 1.23 manifest changed');
  const release124=JSON.parse(readSuccessorSource(release124ManifestPath));
  const release124Files=new Map(release124.files.map(f=>[f.path,f.sha256]));
  const release124Delta=[...release123Files.keys()].filter(p=>release124Files.has(p)&&release123Files.get(p)!==release124Files.get(p)).sort();
  const release124Added=[...release124Files.keys()].filter(p=>!release123Files.has(p)).sort();
  if(release124.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release124.baselineSha256!==release124BaselineDigest||release124.fileCount!==release123.fileCount+release124AddedPaths.length||release124.fileCount!==release124.files.length||release124Files.size!==release124.fileCount||[...release123Files.keys()].some(p=>!release124Files.has(p))||!same(release124Delta,release124ChangedPaths)||!same(release124Added,release124AddedPaths)||!same(release124.changed,release124Delta)||!same(release124.added,release124Added)||release124.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.24 successor manifest delta');
  if(sha(readSuccessorSource(release124ManifestPath))!==release127BaselineDigest)throw Error('Historical release 1.24 manifest changed');
  const release127=JSON.parse(readSuccessorSource(release127ManifestPath));
  const release127Files=new Map(release127.files.map(f=>[f.path,f.sha256]));
  const release127Delta=[...release124Files.keys()].filter(p=>release127Files.has(p)&&release124Files.get(p)!==release127Files.get(p)).sort();
  const release127Added=[...release127Files.keys()].filter(p=>!release124Files.has(p)).sort();
  if(release127.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release127.baselineSha256!==release127BaselineDigest||release127.fileCount!==release124.fileCount+release127AddedPaths.length||release127.fileCount!==release127.files.length||release127Files.size!==release127.fileCount||[...release124Files.keys()].some(p=>!release127Files.has(p))||!same(release127Delta,release127ChangedPaths)||!same(release127Added,release127AddedPaths)||!same(release127.changed,release127Delta)||!same(release127.added,release127Added)||release127.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.27 successor manifest delta');
  if(sha(readSuccessorSource(release127ManifestPath))!==release128CandidateBaselineDigest)throw Error('Historical release 1.27 manifest changed');
  const release128Candidate=JSON.parse(readSuccessorSource(release128CandidateManifestPath));
  const release128CandidateFiles=new Map(release128Candidate.files.map(f=>[f.path,f.sha256]));
  const release128CandidateDelta=[...release127Files.keys()].filter(p=>release128CandidateFiles.has(p)&&release127Files.get(p)!==release128CandidateFiles.get(p)).sort();
  const release128CandidateAdded=[...release128CandidateFiles.keys()].filter(p=>!release127Files.has(p)).sort();
  if(release128Candidate.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release128Candidate.baselineSha256!==release128CandidateBaselineDigest||release128Candidate.fileCount!==release127.fileCount+release128CandidateAddedPaths.length||release128Candidate.fileCount!==release128Candidate.files.length||release128CandidateFiles.size!==release128Candidate.fileCount||[...release127Files.keys()].some(p=>!release128CandidateFiles.has(p))||!same(release128CandidateDelta,release128CandidateChangedPaths)||!same(release128CandidateAdded,release128CandidateAddedPaths)||!same(release128Candidate.changed,release128CandidateDelta)||!same(release128Candidate.added,release128CandidateAdded)||release128Candidate.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.28 review-candidate successor manifest delta');
  // Preserve the review-candidate history and authorize no clinical change.
  if(sha(readSuccessorSource(release128CandidateManifestPath))!==release128MetadataBaselineDigest)throw Error('Historical release 1.28 manifest changed');
  const release128Metadata=JSON.parse(readSuccessorSource(release128MetadataManifestPath));
  const release128MetadataFiles=new Map(release128Metadata.files.map(f=>[f.path,f.sha256]));
  const release128MetadataDelta=[...release128CandidateFiles.keys()].filter(p=>release128MetadataFiles.has(p)&&release128CandidateFiles.get(p)!==release128MetadataFiles.get(p)).sort();
  const release128MetadataAdded=[...release128MetadataFiles.keys()].filter(p=>!release128CandidateFiles.has(p)).sort();
  if(release128Metadata.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release128Metadata.baselineManifest!==release128CandidateManifestPath||release128Metadata.baselineSha256!==release128MetadataBaselineDigest||release128Metadata.fileCount!==release128Candidate.fileCount+release128MetadataAddedPaths.length||release128Metadata.fileCount!==release128Metadata.files.length||release128MetadataFiles.size!==release128Metadata.fileCount||[...release128CandidateFiles.keys()].some(p=>!release128MetadataFiles.has(p))||!same(release128MetadataDelta,release128MetadataChangedPaths)||!same(release128MetadataAdded,release128MetadataAddedPaths)||!same(release128Metadata.changed,release128MetadataDelta)||!same(release128Metadata.added,release128MetadataAdded)||release128Metadata.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.28 metadata review-candidate successor manifest delta');
  if(sha(readSuccessorSource(release128MetadataManifestPath))!==release129BaselineDigest)throw Error('Historical release 1.28 metadata manifest changed');
  const release129=JSON.parse(readSuccessorSource(release129ManifestPath));
  const release129Files=new Map(release129.files.map(f=>[f.path,f.sha256]));
  const release129Delta=[...release128MetadataFiles.keys()].filter(p=>release129Files.has(p)&&release128MetadataFiles.get(p)!==release129Files.get(p)).sort();
  const release129Added=[...release129Files.keys()].filter(p=>!release128MetadataFiles.has(p)).sort();
  if(release129.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release129.baselineManifest!==release128MetadataManifestPath||release129.baselineSha256!==release129BaselineDigest||release129.fileCount!==release128Metadata.fileCount+release129AddedPaths.length||release129.fileCount!==release129.files.length||release129Files.size!==release129.fileCount||[...release128MetadataFiles.keys()].some(p=>!release129Files.has(p))||!same(release129Delta,release129ChangedPaths)||!same(release129Added,release129AddedPaths)||!same(release129.changed,release129Delta)||!same(release129.added,release129Added)||release129.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.29 successor manifest delta');
  if(sha(readSuccessorSource(release129ManifestPath))!==release130BaselineDigest)throw Error('Historical release 1.29 manifest changed');
  const release130=JSON.parse(readSuccessorSource(release130ManifestPath));
  const release130Files=new Map(release130.files.map(f=>[f.path,f.sha256]));
  const release130Delta=[...release129Files.keys()].filter(p=>release130Files.has(p)&&release129Files.get(p)!==release130Files.get(p)).sort();
  if(release130.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release130.baselineManifest!==release129ManifestPath||release130.baselineSha256!==release130BaselineDigest||release130.fileCount!==release129.fileCount||release130.fileCount!==release130.files.length||release130Files.size!==release130.fileCount||[...release129Files.keys()].some(p=>!release130Files.has(p))||!same(release130Delta,release130ChangedPaths)||!same(release130.changed,release130Delta)||!same(release130.added,[])||release130.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.30 security candidate successor manifest delta');
  if(sha(readSuccessorSource(release130ManifestPath))!==release131BaselineDigest)throw Error('Historical release 1.30 manifest changed');
  const release131=JSON.parse(readSuccessorSource(release131ManifestPath));
  const release131Files=new Map(release131.files.map(f=>[f.path,f.sha256]));
  const release131Delta=[...release130Files.keys()].filter(p=>release131Files.has(p)&&release130Files.get(p)!==release131Files.get(p)).sort();
  const release131Added=[...release131Files.keys()].filter(p=>!release130Files.has(p)).sort();
  if(release131.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release131.baselineManifest!==release130ManifestPath||release131.baselineSha256!==release131BaselineDigest||release131.fileCount!==release130.fileCount+release131AddedPaths.length||release131.fileCount!==release131.files.length||release131Files.size!==release131.fileCount||[...release130Files.keys()].some(p=>!release131Files.has(p))||!same(release131Delta,release131ChangedPaths)||!same(release131Added,release131AddedPaths)||!same(release131.changed,release131Delta)||!same(release131.added,release131Added)||release131.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.31 security candidate successor manifest delta');
  if(sha(readSuccessorSource(release131ManifestPath))!==release132BaselineDigest)throw Error('Historical release 1.31 manifest changed');
  const release132=JSON.parse(readSuccessorSource(release132ManifestPath));
  const release132Files=new Map(release132.files.map(f=>[f.path,f.sha256]));
  const release132Delta=[...release131Files.keys()].filter(p=>release132Files.has(p)&&release131Files.get(p)!==release132Files.get(p)).sort();
  const release132Added=[...release132Files.keys()].filter(p=>!release131Files.has(p)).sort();
  if(release132.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release132.baselineManifest!==release131ManifestPath||release132.baselineSha256!==release132BaselineDigest||release132.fileCount!==release131.fileCount+release132AddedPaths.length||release132.fileCount!==release132.files.length||release132Files.size!==release132.fileCount||[...release131Files.keys()].some(p=>!release132Files.has(p))||!same(release132Delta,release132ChangedPaths)||!same(release132Added,release132AddedPaths)||!same(release132.changed,release132Delta)||!same(release132.added,release132Added)||release132.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.32 security candidate successor manifest delta');
  if(sha(readSuccessorSource(release132ManifestPath))!==release132FinalBaselineDigest)throw Error('Historical release 1.32 manifest changed');
  const release132Final=JSON.parse(readSuccessorSource(release132FinalManifestPath));
  const release132FinalFiles=new Map(release132Final.files.map(f=>[f.path,f.sha256]));
  const release132FinalDelta=[...release132Files.keys()].filter(p=>release132FinalFiles.has(p)&&release132Files.get(p)!==release132FinalFiles.get(p)).sort();
  if(release132Final.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release132Final.baselineManifest!==release132ManifestPath||release132Final.baselineSha256!==release132FinalBaselineDigest||release132Final.fileCount!==release132.fileCount||release132Final.fileCount!==release132Final.files.length||release132FinalFiles.size!==release132Final.fileCount||[...release132Files.keys()].some(p=>!release132FinalFiles.has(p))||!same(release132FinalDelta,release132FinalChangedPaths)||!same(release132Final.changed,release132FinalDelta)||!same(release132Final.added,[])||release132Final.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.32 final stabilization successor manifest delta');
  if(sha(readSuccessorSource(release132FinalManifestPath))!==release133BaselineDigest)throw Error('Historical release 1.32 final manifest changed');
  const release133=JSON.parse(readSuccessorSource(release133ManifestPath));
  const release133Files=new Map(release133.files.map(f=>[f.path,f.sha256]));
  const release133Delta=[...release132FinalFiles.keys()].filter(p=>release133Files.has(p)&&release132FinalFiles.get(p)!==release133Files.get(p)).sort();
  const release133Added=[...release133Files.keys()].filter(p=>!release132FinalFiles.has(p)).sort();
  if(release133.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release133.baselineManifest!==release132FinalManifestPath||release133.baselineSha256!==release133BaselineDigest||release133.fileCount!==release132Final.fileCount+release133AddedPaths.length||release133.fileCount!==release133.files.length||release133Files.size!==release133.fileCount||[...release132FinalFiles.keys()].some(p=>!release133Files.has(p))||!same(release133Delta,release133ChangedPaths)||!same(release133Added,release133AddedPaths)||!same(release133.changed,release133Delta)||!same(release133.added,release133Added)||release133.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.33 public self-service successor manifest delta');
  if(sha(readSuccessorSource(release133ManifestPath))!==release134BaselineDigest)throw Error('Historical release 1.33 manifest changed');
  const release134=JSON.parse(readSuccessorSource(release134ManifestPath));
  const release134Files=new Map(release134.files.map(f=>[f.path,f.sha256]));
  const release134Delta=[...release133Files.keys()].filter(p=>release134Files.has(p)&&release133Files.get(p)!==release134Files.get(p)).sort();
  const release134Added=[...release134Files.keys()].filter(p=>!release133Files.has(p)).sort();
  if(release134.clinicalReleaseAuthorization!=='NOT_ESTABLISHED'||release134.baselineManifest!==release133ManifestPath||release134.baselineSha256!==release134BaselineDigest||release134.fileCount!==release133.fileCount+release134AddedPaths.length||release134.fileCount!==release134.files.length||release134Files.size!==release134.fileCount||[...release133Files.keys()].some(p=>!release134Files.has(p))||!same(release134Delta,release134ChangedPaths)||!same(release134Added,release134AddedPaths)||!same(release134.changed,release134Delta)||!same(release134.added,release134Added)||release134.files.some(f=>! /^[a-f0-9]{64}$/.test(f.sha256)))throw Error('Invalid release 1.34 professional security successor manifest delta');
  return {predecessor,successor:release134};
}
