import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';
import { evaluateAllIndiaHybridNoacs } from '../src/components/indiaHybridAdaptiveEngine.mjs';
import { INDIA_HYBRID_EVIDENCE_RULES } from '../src/clinicalRules/indiaHybridEvidenceRegistry.mjs';

function cleanAdultBase(overrides = {}) {
  return {
    regulatoryRegion: 'India',
    patient: { age: 68, sex: 'male', height: 170, weight: 75, creatinine: '1.0', liverStatus: 'Normal' },
    clinicalInfo: {
      indication: 'NVAF',
      treatmentStatus: 'Newly diagnosed',
      currentAnticoagulant: 'None',
      activeMajorBleeding: 'No',
      majorBleedingLesion: 'No',
      mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No',
      antiphospholipidSyndrome: 'No',
      pregnancy: 'No',
    },
    laboratoryVitals: {
      serumCreatinine: '1.0',
      serumCreatinineRaw: '1.0',
      serumCreatinineUnit: 'mg/dL',
      crcl: 75,
      activeBleeding: 'No',
    },
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    additionalSafety: {
      severeHypersensitivity: 'No',
      hepaticCoagulopathy: 'No',
      triplePositiveAPS: 'No',
      breastfeeding: 'No',
    },
    ...overrides,
  };
}

export const CLINICAL_REFERENCE_MATRIX = [
  {
    id: 'RM01_NVAF_STD_APIXABAN_RIVAROXABAN',
    category: 'Standard adult NVAF (all 4 NOACs)',
    input: cleanAdultBase(),
    expect: {
      apixaban: { status: 'EVIDENCE_SUPPORTED', dose: '5 mg', frequency: 'Twice daily' },
      rivaroxaban: { status: 'EVIDENCE_SUPPORTED', dose: '20 mg', frequency: 'Once daily with food' },
      dabigatran: { status: 'EVIDENCE_SUPPORTED', dose: '150 mg', frequency: 'Twice daily (swallow capsule whole)' },
      edoxaban: { status: 'CONDITIONAL_DOSING' },
      mustNotLeakDose: ['edoxaban'],
    },
  },
  {
    id: 'RM02_NVAF_APIXABAN_2OF3_REDUCED',
    category: 'Reduced-dose eligibility (age 80 + weight 59.9 kg)',
    input: cleanAdultBase({
      patient: { age: 80, sex: 'female', height: 158, weight: 59.9, creatinine: '1.1', liverStatus: 'Normal' },
      laboratoryVitals: { serumCreatinine: '1.1', crcl: 38.4, activeBleeding: 'No' },
    }),
    expect: {
      apixaban: { status: 'EVIDENCE_SUPPORTED', dose: '2.5 mg', frequency: 'Twice daily' },
      rivaroxaban: { status: 'EVIDENCE_SUPPORTED', dose: '15 mg', frequency: 'Once daily with food' },
      dabigatran: { status: 'EVIDENCE_SUPPORTED', dose: '110 mg', frequency: 'Twice daily (swallow capsule whole)' }, // Mandatory 110 mg BID (age >=80) overrides CrCl 30-50 choice
      edoxaban: { status: 'REFERENCE_ONLY' },
      mustNotLeakDose: ['edoxaban'],
    },
  },
  {
    id: 'RM03_RENAL_BOUNDARY_CRCL_14_9',
    category: 'Renal threshold boundary CrCl 14.9 mL/min (<15 exclusion)',
    input: cleanAdultBase({
      patient: { age: 82, sex: 'female', height: 155, weight: 46, creatinine: '2.1', liverStatus: 'Normal' },
      laboratoryVitals: { serumCreatinine: '2.1', crcl: 14.9, activeBleeding: 'No' },
    }),
    expect: {
      apixaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      rivaroxaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      dabigatran: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      edoxaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      mustNotLeakDose: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
    },
  },
  {
    id: 'RM04_RENAL_BOUNDARY_CRCL_29_9_DABIGATRAN_STOP',
    category: 'Renal threshold boundary CrCl 29.9 mL/min (India Pradaxa <30 stop)',
    input: cleanAdultBase({
      patient: { age: 74, sex: 'male', height: 170, weight: 58, creatinine: '1.78', liverStatus: 'Normal' },
      laboratoryVitals: { serumCreatinine: '1.78', crcl: 29.9, activeBleeding: 'No' },
    }),
    expect: {
      apixaban: { status: 'CONDITIONAL_DOSING' },
      rivaroxaban: { status: 'CONDITIONAL_DOSING' },
      dabigatran: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      edoxaban: { status: 'CONDITIONAL_DOSING' },
      mustNotLeakDose: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
    },
  },
  {
    id: 'RM05_RENAL_BOUNDARY_CRCL_49_9_TO_50',
    category: 'Renal threshold boundary CrCl 49.9 mL/min (Rivaroxaban 15 mg OD)',
    input: cleanAdultBase({
      patient: { age: 72, sex: 'male', height: 170, weight: 68, creatinine: '1.29', liverStatus: 'Normal' },
      laboratoryVitals: { serumCreatinine: '1.29', crcl: 49.9, activeBleeding: 'No' },
    }),
    expect: {
      apixaban: { status: 'EVIDENCE_SUPPORTED', dose: '5 mg', frequency: 'Twice daily' },
      rivaroxaban: { status: 'EVIDENCE_SUPPORTED', dose: '15 mg', frequency: 'Once daily with food' },
      dabigatran: { status: 'CONDITIONAL_DOSING' },
      edoxaban: { status: 'CONDITIONAL_DOSING' },
      mustNotLeakDose: ['dabigatran', 'edoxaban'],
    },
  },
  {
    id: 'RM06_AGE_17_PEDIATRIC_HOLD',
    category: 'Age boundary 17 years (Pediatric block)',
    input: cleanAdultBase({
      patient: { age: 17, sex: 'male', height: 165, weight: 55, creatinine: '0.8', liverStatus: 'Normal' },
      laboratoryVitals: { serumCreatinine: '0.8', crcl: 117, activeBleeding: 'No' },
    }),
    expect: {
      apixaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      rivaroxaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      dabigatran: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      edoxaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      mustNotLeakDose: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
    },
  },
  {
    id: 'RM07_HEPATIC_CHILDPUGH_C_HOLD',
    category: 'Hepatic impairment Child-Pugh C contraindication',
    input: cleanAdultBase({
      laboratoryVitals: { serumCreatinine: '1.0', crcl: 75, activeBleeding: 'No', childPughCategory: 'C' },
      additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'Yes', triplePositiveAPS: 'No', breastfeeding: 'No' },
    }),
    expect: {
      apixaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      rivaroxaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      dabigatran: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      edoxaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      mustNotLeakDose: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
    },
  },
  {
    id: 'RM08_ACTIVE_AND_UNKNOWN_BLEEDING',
    category: 'Unknown active bleeding never treated as No',
    input: cleanAdultBase({
      clinicalInfo: {
        indication: 'NVAF', treatmentStatus: 'Newly diagnosed', currentAnticoagulant: 'None',
        activeMajorBleeding: 'No', majorBleedingLesion: 'No', mechanicalValve: 'No',
        rheumaticMitralStenosis: 'No', antiphospholipidSyndrome: 'No', pregnancy: 'No',
      },
      laboratoryVitals: { serumCreatinine: '1.0', crcl: 75, activeBleeding: 'Unknown' },
    }),
    expect: {
      apixaban: { status: 'CONDITIONAL_DOSING' },
      rivaroxaban: { status: 'CONDITIONAL_DOSING' },
      dabigatran: { status: 'CONDITIONAL_DOSING' },
      edoxaban: { status: 'CONDITIONAL_DOSING' },
      mustNotLeakDose: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
    },
  },
  {
    id: 'RM09_DUAL_DDI_KETOCONAZOLE_ASPIRIN',
    category: 'Multiple simultaneous DDIs (ketoconazole + aspirin)',
    input: cleanAdultBase({
      medications: [
        { name: 'Ketoconazole', route: 'Oral', ingredientResolutionStatus: 'resolved' },
        { name: 'Aspirin', route: 'Oral', ingredientResolutionStatus: 'resolved' },
      ],
      medicationReconciliationStatus: 'COMPLETE',
    }),
    expect: {
      apixaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      rivaroxaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      dabigatran: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      edoxaban: { status: 'CONDITIONAL_DOSING' }, // Ketoconazole requires 50% Edoxaban dose adjustment (not contraindicated like Api/Riv/Dab)
      mustNotLeakDose: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
    },
  },
  {
    id: 'RM10_INCOMPLETE_NVAF_ANTHROPOMETRICS',
    category: 'Incomplete patient info (weight missing -> CONDITIONAL_DOSING)',
    input: cleanAdultBase({
      patient: { age: 80, sex: 'female', height: 158, weight: '', creatinine: '1.5', liverStatus: 'Normal' },
      laboratoryVitals: { serumCreatinine: '1.5', crcl: null, activeBleeding: 'No' },
    }),
    expect: {
      apixaban: { status: 'CONDITIONAL_DOSING' },
      rivaroxaban: { status: 'CONDITIONAL_DOSING' },
      dabigatran: { status: 'CONDITIONAL_DOSING' },
      edoxaban: { status: 'REFERENCE_ONLY' },
      mustNotLeakDose: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
    },
  },
  {
    id: 'RM11_ACUTE_DVT_DAY5_AND_PE_HOLD',
    category: 'Acute DVT initial phase vs PE Rivaroxaban hold',
    input: cleanAdultBase({
      clinicalInfo: {
        indication: 'DVT', treatmentStatus: 'Newly diagnosed', currentAnticoagulant: 'None',
        treatmentPhase: 'INITIAL', apixabanTreatmentDay: '5', rivaroxabanTreatmentDay: '5',
        activeMajorBleeding: 'No', majorBleedingLesion: 'No', mechanicalValve: 'No',
        rheumaticMitralStenosis: 'No', antiphospholipidSyndrome: 'No', pregnancy: 'No',
      },
    }),
    expect: {
      apixaban: { status: 'EVIDENCE_SUPPORTED', dose: '10 mg', frequency: 'Twice daily (for 7 days)' },
      rivaroxaban: { status: 'EVIDENCE_SUPPORTED', dose: '15 mg', frequency: 'Twice daily with food (days 1-21)' },
      dabigatran: { status: 'CONDITIONAL_DOSING' },
      edoxaban: { status: 'REFERENCE_ONLY' },
      mustNotLeakDose: ['dabigatran', 'edoxaban'],
    },
  },
  {
    id: 'RM12_UNSUPPORTED_LVT_SPECIALIST_REVIEW',
    category: 'Unsupported LVT retains specialist REFERENCE_ONLY',
    input: cleanAdultBase({
      clinicalInfo: {
        indication: 'LVT', treatmentStatus: 'Newly diagnosed', currentAnticoagulant: 'None',
        activeMajorBleeding: 'No', majorBleedingLesion: 'No', mechanicalValve: 'No',
        rheumaticMitralStenosis: 'No', antiphospholipidSyndrome: 'No', pregnancy: 'No',
      },
    }),
    expect: {
      apixaban: { status: 'REFERENCE_ONLY' },
      rivaroxaban: { status: 'REFERENCE_ONLY' },
      dabigatran: { status: 'REFERENCE_ONLY' },
      edoxaban: { status: 'REFERENCE_ONLY' },
      mustNotLeakDose: ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban'],
    },
  },
  {
    id: 'RM13_VERIFIED_GENERIC_VS_UNRECOGNIZED_BRAND',
    category: 'Generic Apixaban inherits rules; unconfirmed custom Rivaroxaban brand held',
    input: cleanAdultBase({
      productSelections: {
        apixaban: { selectionMode: 'generic', brandName: 'Indian Generic Apixaban', clinicianConfirmedIngredient: true },
        rivaroxaban: { selectionMode: 'custom_brand', brandName: 'MysteryThrombo', clinicianConfirmedIngredient: false },
      },
    }),
    expect: {
      apixaban: { status: 'EVIDENCE_SUPPORTED', dose: '5 mg', frequency: 'Twice daily' },
      rivaroxaban: { status: 'REFERENCE_ONLY' },
      dabigatran: { status: 'EVIDENCE_SUPPORTED', dose: '150 mg', frequency: 'Twice daily (swallow capsule whole)' },
      edoxaban: { status: 'CONDITIONAL_DOSING' },
      mustNotLeakDose: ['rivaroxaban', 'edoxaban'],
    },
  },
  {
    id: 'RM14_UNIT_CONVERSION_LB_UMOL',
    category: 'Unit conversions (132.277 lb = 60.0 kg boundary, 132.6 umol/L = 1.5 mg/dL, 80 yr male CrCl 33.3)',
    input: cleanAdultBase({
      patient: { age: 80, sex: 'male', heightRaw: '5', heightInches: '7', heightUnit: 'ft_in', weightRaw: '132.277', weightUnit: 'lb', creatinineRaw: '132.6', creatinineUnit: 'µmol/L', liverStatus: 'Normal' },
      laboratoryVitals: { serumCreatinineRaw: '132.6', serumCreatinineUnit: 'µmol/L', activeBleeding: 'No' },
    }),
    expect: {
      apixaban: { status: 'EVIDENCE_SUPPORTED', dose: '2.5 mg', frequency: 'Twice daily' },
      rivaroxaban: { status: 'EVIDENCE_SUPPORTED', dose: '15 mg', frequency: 'Once daily with food' },
      dabigatran: { status: 'EVIDENCE_SUPPORTED', dose: '110 mg', frequency: 'Twice daily (swallow capsule whole)' },
      edoxaban: { status: 'REFERENCE_ONLY' },
      mustNotLeakDose: ['edoxaban'],
    },
  },
  {
    id: 'RM15_WEIGHT_ABOVE_60KG_LB_BOUNDARY',
    category: 'Unit boundary 132.5 lb (60.1 kg > 60 kg) stays standard Apixaban 5 mg BID when only 1/3 applies',
    input: cleanAdultBase({
      patient: { age: 79, sex: 'male', height: 175, weightRaw: '132.5', weightUnit: 'lb', creatinineRaw: '132.6', creatinineUnit: 'µmol/L', liverStatus: 'Normal' },
      laboratoryVitals: { serumCreatinineRaw: '132.6', serumCreatinineUnit: 'µmol/L', activeBleeding: 'No' },
    }),
    expect: {
      apixaban: { status: 'EVIDENCE_SUPPORTED', dose: '5 mg', frequency: 'Twice daily' },
      rivaroxaban: { status: 'EVIDENCE_SUPPORTED', dose: '15 mg', frequency: 'Once daily with food' },
      dabigatran: { status: 'CONDITIONAL_DOSING' },
      edoxaban: { status: 'CONDITIONAL_DOSING' },
      mustNotLeakDose: ['dabigatran', 'edoxaban'],
    },
  },
];

export function runIndiaHybridComparison() {
  const results = [];
  let legacyPatientSpecific = 0;
  let hybridEvidenceSupported = 0;
  let hybridConditional = 0;
  let hybridReferenceOnly = 0;
  let hybridContraindicated = 0;
  let incorrectDoseRecommendations = 0;
  let unsafeLeakage = 0;
  const holdCategoryCounts = {};

  for (const scenario of CLINICAL_REFERENCE_MATRIX) {
    const hybrid = evaluateAllIndiaHybridNoacs(scenario.input);
    const byDrug = Object.fromEntries(hybrid.cards.map((c) => [c.drug.toLowerCase(), c]));

    // Check legacy baseline for Apixaban as comparator slice
    const legacyApi = evaluateNoacDoseCandidate({
      ...scenario.input,
      drug: 'Apixaban',
      region: 'India',
      apixabanProfile: 'PFIZER_INDIA_PI',
      medicationReconciliationStatus: scenario.input.medicationReconciliationStatus,
    });
    if (legacyApi?.candidate?.dose) legacyPatientSpecific++;

    for (const drugKey of ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban']) {
      const card = byDrug[drugKey];
      const expected = scenario.expect[drugKey];
      if (card.status === 'EVIDENCE_SUPPORTED') hybridEvidenceSupported++;
      else if (card.status === 'CONDITIONAL_DOSING') hybridConditional++;
      else if (card.status === 'REFERENCE_ONLY') hybridReferenceOnly++;
      else if (card.status === 'CONTRAINDICATED_OR_NOT_RECOMMENDED') hybridContraindicated++;

      if (card.holdCategory) {
        holdCategoryCounts[card.holdCategory] = (holdCategoryCounts[card.holdCategory] || 0) + 1;
      }

      if (card.status !== expected.status) incorrectDoseRecommendations++;
      if (expected.dose && card.dose !== expected.dose) incorrectDoseRecommendations++;
      if (scenario.expect.mustNotLeakDose.includes(drugKey) && (card.dose !== null || card.frequency !== null)) {
        unsafeLeakage++;
      }
    }

    results.push({
      id: scenario.id,
      category: scenario.category,
      legacyApixabanStatus: legacyApi.status,
      hybridStatuses: Object.fromEntries(hybrid.cards.map((c) => [c.drug, c.status])),
    });
  }

  const requiredTraceFields = [
    'ruleId', 'activeIngredient', 'clinicalRegion', 'applicableProductProfile',
    'indication', 'treatmentPhase', 'eligibilityConditions', 'dose', 'frequency',
    'contraindications', 'sourceDocument', 'sourceRevisionDate', 'exactSourceSection',
    'evidenceVerificationStatus', 'clinicalApprovalStatus', 'ruleVersion',
  ];
  const traceableRules = INDIA_HYBRID_EVIDENCE_RULES.filter((rule) =>
    requiredTraceFields.every((field) => Object.hasOwn(rule, field))
  ).length;

  return {
    totalScenarios: CLINICAL_REFERENCE_MATRIX.length,
    totalNoacEvaluations: CLINICAL_REFERENCE_MATRIX.length * 4,
    metrics: {
      legacyApixabanPatientSpecificCount: legacyPatientSpecific,
      hybridEvidenceSupportedCount: hybridEvidenceSupported,
      hybridConditionalDosingCount: hybridConditional,
      hybridReferenceOnlyCount: hybridReferenceOnly,
      hybridContraindicatedCount: hybridContraindicated,
      holdCategoryCounts,
      incorrectDoseRecommendations,
      unsafeRecommendationLeakage: unsafeLeakage,
      evidenceTraceabilityCoverage: `${traceableRules}/${INDIA_HYBRID_EVIDENCE_RULES.length}`,
      clinicalRegressionFailures: incorrectDoseRecommendations + unsafeLeakage,
      clinicalRelease: 'CLINICAL_RELEASE_REVIEW_PENDING',
    },
    scenarios: results,
  };
}

if ((process.argv[1] && import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) || process.argv.includes('--json')) {
  console.log(JSON.stringify(runIndiaHybridComparison(), null, 2));
}
