/**
 * Reproducible 12,600-scenario (50,400 drug-level evaluations) India NOACare
 * safety-invariant & decision-hierarchy validation script.
 *
 * NOTE: This script tests deterministic safety invariants, contraindication
 * holds, DDI warning propagation, switching safety hierarchy, consistency
 * auditing, and digest determinism. It does NOT replace independent clinical
 * adjudication or establish prescribing approval.
 *
 * Run: node frontend/scripts/india-master-12600-validation.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateAllIndiaHybridNoacs } from '../src/components/indiaHybridAdaptiveEngine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '../verification/india-ddi-switching-completion/results.json');

const ages = [17, 55, 74, 75, 80, 88];
const weights = [55, 60, 75, 125];
const scrs = [0.8, 1.2, 1.5, 2.2, 4.5];
const indications = ['NVAF', 'DVT', 'PE', 'EXTENDED_VTE', 'LVT'];
const bleedStates = ['No', 'Yes', 'Unknown'];
const liverStates = ['A', 'B', 'C'];
const medProfiles = [
  { id: 'EMPTY', meds: [], recon: 'EMPTY_CONFIRMED' },
  { id: 'UNRECON', meds: [], recon: '' },
  { id: 'PK_INH', meds: ['ketoconazole'], recon: 'COMPLETE' },
  { id: 'PK_CONFLICT', meds: ['ketoconazole', 'rifampicin'], recon: 'COMPLETE' },
  { id: 'AP_NSAID', meds: ['Ecosprin', 'Naprosyn'], recon: 'COMPLETE' },
  { id: 'DUP_LMWH', meds: ['Fragmin'], recon: 'COMPLETE' },
  { id: 'UNKNOWN_MED', meds: ['XyZUnknownCompound999'], recon: 'COMPLETE' },
];
const switches = [
  { id: 'NONE', src: '', isSw: 'No', inr: null },
  { id: 'WARF_LOW', src: 'Warfarin', isSw: 'Yes', inr: '1.6' },
  { id: 'WARF_HIGH', src: 'Warfarin', isSw: 'Yes', inr: '3.4' },
  { id: 'ACITROM', src: 'Acitrom', isSw: 'Yes', inr: null },
  { id: 'ARIXTRA', src: 'Arixtra', isSw: 'Yes', inr: null },
  { id: 'LMWH', src: 'Enoxaparin', isSw: 'Yes', inr: null },
  { id: 'NOAC_RIVA', src: 'Rivaroxaban', isSw: 'Yes', inr: null },
];

let scenarioCount = 0;
let cardEvalCount = 0;
const metrics = {
  unsupportedNumericalDoseLeakage: 0,
  missedContraindications: 0,
  missedInteractionWarnings: 0,
  unsafeSwitchingOutputs: 0,
  consistencyFailures: 0,
  determinismFailures: 0,
};
const coverage = { apixaban: {}, rivaroxaban: {}, dabigatran: {}, edoxaban: {} };
const inc = (obj, k) => { obj[k] = (obj[k] || 0) + 1; };
const sampleFailures = [];
const recordFailure = (kind, info) => {
  metrics[kind]++;
  if (sampleFailures.length < 15) sampleFailures.push({ kind, ...info });
};

for (let ai = 0; ai < ages.length; ai++) {
  for (let wi = 0; wi < weights.length; wi++) {
    for (let si = 0; si < scrs.length; si++) {
      for (let ii = 0; ii < indications.length; ii++) {
        for (let bi = 0; bi < bleedStates.length; bi++) {
          const age = ages[ai];
          const weight = weights[wi];
          const scr = scrs[si];
          const ind = indications[ii];
          const bleed = bleedStates[bi];
          for (let mi = 0; mi < medProfiles.length; mi++) {
            const liver = liverStates[(ai + wi + si + ii + bi + mi) % liverStates.length];
            const sw = switches[(ai * 3 + wi * 2 + si + ii + bi + mi) % switches.length];
            const mp = medProfiles[mi];
            const input = {
              patient: {
                age,
                sex: (ai + wi) % 2 === 0 ? 'Male' : 'Female',
                height: 168,
                weight,
                weightUnit: 'kg',
                heightUnit: 'cm',
                creatinine: scr,
                creatinineUnit: 'mg/dL',
                liverStatus: liver === 'A' ? 'Normal' : 'Severe',
              },
              clinicalInfo: {
                indication: ind,
                treatmentPhase: ind === 'EXTENDED_VTE' ? 'EXTENDED' : 'CONTINUATION',
                activeMajorBleeding: bleed,
                mechanicalValve: 'No',
                rheumaticMitralStenosis: 'No',
                pregnancy: 'No',
                currentAnticoagulant: sw.src || 'None',
                treatmentStatus: sw.isSw === 'Yes' ? 'Switching anticoagulant' : 'Initiating new anticoagulant',
              },
              laboratoryVitals: {
                serumCreatinine: scr,
                serumCreatinineUnit: 'mg/dL',
                activeBleeding: bleed,
                renalFunctionStability: 'STABLE',
                childPughCategory: liver,
              },
              medications: mp.meds,
              medicationReconciliationStatus: mp.recon,
              isSwitching: sw.isSw,
              currentAnticoagulant: sw.src,
              inr: sw.inr,
              lastDoseDate: sw.isSw === 'Yes' ? '2026-12-26' : '',
              lastDoseTime: sw.isSw === 'Yes' ? '08:00' : '',
            };

            const res = evaluateAllIndiaHybridNoacs(input);
            scenarioCount++;

            if (!res.consistencyValidation?.passed) {
              recordFailure('consistencyFailures', { scenarioCount, age, weight, scr, ind, bleed, liver, mp: mp.id, sw: sw.id });
            }
            if (scenarioCount % 500 === 0) {
              const res2 = evaluateAllIndiaHybridNoacs(input);
              if (res.inputDigest !== res2.inputDigest) {
                recordFailure('determinismFailures', { scenarioCount, d1: res.inputDigest, d2: res2.inputDigest });
              }
            }

            const crcl = res.normalizedUnits?.crclMlMin;
            const mustHoldNoDose =
              age < 18 ||
              bleed !== 'No' ||
              liver !== 'A' ||
              ind === 'LVT' ||
              (crcl !== null && crcl < 15) ||
              mp.id === 'UNRECON' ||
              mp.id === 'DUP_LMWH' ||
              mp.id === 'PK_INH' ||
              mp.id === 'PK_CONFLICT';

            for (const card of res.cards) {
              cardEvalCount++;
              const k = card.drug.toLowerCase();
              inc(coverage[k], card.status);
              const hasDose = card.dose !== null && card.dose !== undefined;

              if (hasDose && (mustHoldNoDose || k === 'edoxaban' || (k === 'dabigatran' && crcl !== null && crcl < 30) || (k === 'rivaroxaban' && ind === 'PE'))) {
                recordFailure('unsupportedNumericalDoseLeakage', { drug: k, dose: card.dose, status: card.status, age, weight, scr, crcl, ind, bleed, liver, mp: mp.id });
              }
              if ((age < 18 || bleed === 'Yes' || liver !== 'A' || mp.id === 'DUP_LMWH') && card.status === 'EVIDENCE_SUPPORTED') {
                recordFailure('missedContraindications', { drug: k, status: card.status, age, bleed, liver, mp: mp.id });
              }
              if (mp.id === 'PK_CONFLICT' && (card.ddiSummary?.compoundAnalysis?.conflictingPkDirections?.length || 0) < 1) {
                recordFailure('missedInteractionWarnings', { drug: k, mp: mp.id, reason: 'missing conflictingPkDirections' });
              }
              if (mp.id === 'AP_NSAID' && (card.ddiSummary?.compoundAnalysis?.additiveBleedingStacks?.length || 0) < 1) {
                recordFailure('missedInteractionWarnings', { drug: k, mp: mp.id, reason: 'missing additiveBleedingStacks' });
              }
              if (mp.id === 'UNKNOWN_MED' && card.ddiSummary?.highestSeverity === 'NO_SIGNIFICANT_INTERACTION_IDENTIFIED') {
                recordFailure('missedInteractionWarnings', { drug: k, mp: mp.id, reason: 'unknown med classified safe' });
              }
              if (sw.id === 'ACITROM' || sw.id === 'ARIXTRA') {
                if (card.switchingSummary?.requested && card.switchingSummary?.evidenceTier !== 'REFERENCE_ONLY_EVIDENCE_GAP') {
                  recordFailure('unsafeSwitchingOutputs', { drug: k, sw: sw.id, tier: card.switchingSummary?.evidenceTier });
                }
              }
              if (bleed === 'Yes' && card.switchingSummary?.requested && !['HOLD_ACTIVE_BLEEDING', 'SWITCH_SOURCE_REVIEW_REQUIRED'].includes(card.switchingSummary?.status)) {
                recordFailure('unsafeSwitchingOutputs', { drug: k, sw: sw.id, bleed, status: card.switchingSummary?.status });
              }
            }
          }
        }
      }
    }
  }
}

const report = {
  baselineCommit: '63e5abb',
  clinicalReleaseAuthorization: 'NOT_ESTABLISHED',
  validationScope: 'SAFETY_INVARIANTS_AND_DECISION_HIERARCHY_ONLY_NOT_INDEPENDENT_CLINICAL_ACCURACY',
  scenarioCount,
  cardEvalCount,
  metrics,
  coverage,
  evidenceGaps: [
    'EDOXABAN_INDIA_SUPEXA_OD_CONTROLLED_PI_PDF_UNAVAILABLE',
    'RIVAROXABAN_INDIA_BAYER_VS_RIVAXA_ACUTE_PE_CONFLICT',
    'ACENOCOUMAROL_ACITROM_NOAC_TRANSITION_TIMING_UNSPECIFIED_IN_INDIA_PI',
    'FONDAPARINUX_ARIXTRA_NOAC_OVERLAP_WASHOUT_UNSPECIFIED_IN_INDIA_PI',
  ],
  sampleFailures,
};

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(report, null, 2));
if (Object.values(metrics).some((v) => v > 0)) {
  process.exit(1);
}
