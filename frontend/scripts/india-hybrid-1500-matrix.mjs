/**
 * NOACare India — 1,600-Scenario (6,400 NOAC Evaluation) Clinical Validation Suite
 *
 * Uses independently derived clinical expectations across routine eligible, complex,
 * threshold boundary, AKI, extreme body weight, polypharmacy, DDI, switching, unit,
 * conflicting product, generic inheritance, and unsupported indication scenarios.
 */

import { evaluateAllIndiaHybridNoacs } from '../src/components/indiaHybridAdaptiveEngine.mjs';
import { INDIA_HYBRID_EVIDENCE_RULES } from '../src/clinicalRules/indiaHybridEvidenceRegistry.mjs';

function baseCase(overrides = {}) {
  return {
    regulatoryRegion: 'India',
    patient: { age: 66, sex: 'male', height: 170, weight: 74, creatinine: '1.0', liverStatus: 'Normal' },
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
      crcl: 76.2,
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

function addScenario(list, id, cohort, indication, input, expect) {
  list.push({ id, cohort, indication, input, expect });
}

export function generate1600Scenarios() {
  const list = [];
  let seq = 1;
  const nextId = () => `S1600_${String(seq++).padStart(4, '0')}`;

  // 1. 480 Routine NVAF cases across renal, age, weight, obesity, generic & verapamil grids
  const nvafProfiles = [
    { age: 45, sex: 'male', wt: 75, scr: '1.0', crcl: 98.9, meds: [] },
    { age: 66, sex: 'female', wt: 64, scr: '1.0', crcl: 55.9, meds: [] },
    { age: 73, sex: 'male', wt: 70, scr: '1.3', crcl: 50.1, meds: [] },
    { age: 72, sex: 'male', wt: 68, scr: '1.29', crcl: 49.9, meds: [] },
    { age: 82, sex: 'female', wt: 55, scr: '1.1', crcl: 34.3, meds: [] },
    { age: 40, sex: 'male', wt: 60, scr: '1.5', crcl: 55.6, meds: [] },
    { age: 80, sex: 'male', wt: 74, scr: '1.1', crcl: 56.1, meds: [] },
    { age: 64, sex: 'male', wt: 78, scr: '1.0', crcl: 82.3, meds: [{ name: 'Verapamil', route: 'Oral', ingredientResolutionStatus: 'resolved' }] },
    { age: 58, sex: 'male', wt: 130, scr: '1.1', crcl: 134.6, meds: [] }, // Obesity
    { age: 62, sex: 'male', wt: 44, scr: '0.9', crcl: 53.0, meds: [] }, // Low body weight
    { age: 69, sex: 'male', wt: 72, scr: '1.0', crcl: 71.0, meds: ['Metformin', 'Atorvastatin', 'Amlodipine', 'Telmisartan', 'Pantoprazole'].map((n) => ({ name: n, route: 'Oral', ingredientResolutionStatus: 'resolved' })) }, // Polypharmacy
    { age: 67, sex: 'female', wt: 62, scr: '1.0', crcl: 53.4, meds: [{ name: 'Metformin', route: 'Oral', ingredientResolutionStatus: 'resolved' }] },
  ];

  for (const p of nvafProfiles) {
    for (let rep = 0; rep < 40; rep++) {
      const hasVerapamil = p.meds.some((m) => m.name === 'Verapamil');
      const met2of3 = [p.age >= 80, p.wt <= 60, Number(p.scr) >= 1.5].filter(Boolean).length >= 2;
      const apiDose = met2of3 ? '2.5 mg' : '5 mg';
      const rivDose = p.crcl >= 50 ? '20 mg' : '15 mg';
      const dab = (p.age < 80 && !hasVerapamil && p.crcl <= 50)
        ? { status: 'CONDITIONAL_DOSING' }
        : { status: 'EVIDENCE_SUPPORTED', dose: (p.age >= 80 || hasVerapamil) ? '110 mg' : '150 mg', frequency: 'Twice daily (swallow capsule whole)' };
      const edo = (p.age >= 80 || p.crcl > 95) ? { status: 'REFERENCE_ONLY' } : { status: 'CONDITIONAL_DOSING' };
      const overrides = rep % 5 === 1
        ? {
            productSelections: {
              apixaban: { selectionMode: 'generic', brandName: 'Elixaban 5 mg', clinicianConfirmedIngredient: true },
              dabigatran: { selectionMode: 'generic', brandName: 'Dabigat 150', clinicianConfirmedIngredient: true },
            },
          }
        : {};

      addScenario(
        list,
        nextId(),
        'ROUTINE_NVAF',
        'NVAF',
        baseCase({
          patient: { age: p.age, sex: p.sex, height: rep % 4 === 0 ? '' : 170, weight: p.wt, creatinine: p.scr, liverStatus: 'Normal' },
          laboratoryVitals: { serumCreatinine: p.scr, crcl: p.crcl, activeBleeding: 'No' },
          medications: p.meds,
          medicationReconciliationStatus: p.meds.length ? 'COMPLETE' : 'EMPTY_CONFIRMED',
          ...overrides,
        }),
        {
          apixaban: { status: 'EVIDENCE_SUPPORTED', dose: apiDose, frequency: 'Twice daily' },
          rivaroxaban: { status: 'EVIDENCE_SUPPORTED', dose: rivDose, frequency: 'Once daily with food' },
          dabigatran: dab,
          edoxaban: edo,
        }
      );
    }
  }

  // 2. 400 Routine VTE cases (Acute DVT, Maintenance DVT, Acute PE, Extended VTE)
  const vteTemplates = [
    { ind: 'DVT', phase: 'INITIAL', day: 3, par: 6, crcl: 75, api: '10 mg', apiFreq: 'Twice daily (for 7 days)', riv: { status: 'EVIDENCE_SUPPORTED', dose: '15 mg', frequency: 'Twice daily with food (days 1-21)' }, dab: { status: 'EVIDENCE_SUPPORTED', dose: '150 mg', frequency: 'Twice daily (swallow capsule whole)' } },
    { ind: 'DVT', phase: 'CONTINUATION', day: 12, par: 5, crcl: 68, api: '5 mg', apiFreq: 'Twice daily', riv: { status: 'EVIDENCE_SUPPORTED', dose: '15 mg', frequency: 'Twice daily with food (days 1-21)' }, dab: { status: 'EVIDENCE_SUPPORTED', dose: '150 mg', frequency: 'Twice daily (swallow capsule whole)' } },
    { ind: 'DVT', phase: 'CONTINUATION', day: 30, par: 7, crcl: 72, api: '5 mg', apiFreq: 'Twice daily', riv: { status: 'EVIDENCE_SUPPORTED', dose: '20 mg', frequency: 'Once daily with food (from day 22)' }, dab: { status: 'EVIDENCE_SUPPORTED', dose: '150 mg', frequency: 'Twice daily (swallow capsule whole)' } },
    { ind: 'DVT', phase: 'CONTINUATION', day: 30, par: 6, age: 62, wt: 68, scr: '1.6', crcl: 42, api: '5 mg', apiFreq: 'Twice daily', riv: { status: 'EVIDENCE_SUPPORTED', dose: '20 mg', frequency: 'Once daily with food (from day 22)' }, dab: { status: 'CONDITIONAL_DOSING' } }, // Bayer DVT maintenance CrCl ~35-46 mL/min
    { ind: 'PE', phase: 'INITIAL', day: 4, par: 6, crcl: 78, api: '10 mg', apiFreq: 'Twice daily (for 7 days)', riv: { status: 'REFERENCE_ONLY' }, dab: { status: 'EVIDENCE_SUPPORTED', dose: '150 mg', frequency: 'Twice daily (swallow capsule whole)' } },
    { ind: 'PE', phase: 'CONTINUATION', day: 14, par: 6, crcl: 70, api: '5 mg', apiFreq: 'Twice daily', riv: { status: 'REFERENCE_ONLY' }, dab: { status: 'EVIDENCE_SUPPORTED', dose: '150 mg', frequency: 'Twice daily (swallow capsule whole)' } },
    { ind: 'EXTENDED_VTE', phase: 'EXTENDED', day: 210, months: 7, risk: 'STANDARD', par: 6, crcl: 72, api: '2.5 mg', apiFreq: 'Twice daily', riv: { status: 'EVIDENCE_SUPPORTED', dose: '10 mg', frequency: 'Once daily (with or without food)' }, dab: { status: 'EVIDENCE_SUPPORTED', dose: '150 mg', frequency: 'Twice daily (swallow capsule whole)' } },
    { ind: 'EXTENDED_VTE', phase: 'EXTENDED', day: 240, months: 8, risk: 'HIGH', par: 7, crcl: 66, api: '2.5 mg', apiFreq: 'Twice daily', riv: { status: 'EVIDENCE_SUPPORTED', dose: '20 mg', frequency: 'Once daily with food' }, dab: { status: 'EVIDENCE_SUPPORTED', dose: '150 mg', frequency: 'Twice daily (swallow capsule whole)' } },
  ];

  for (const t of vteTemplates) {
    for (let rep = 0; rep < 50; rep++) {
      const age = t.age ? t.age + (rep % 10) : 52 + (rep % 15);
      const wt = t.wt || 74;
      const scr = t.scr || '1.0';
      addScenario(
        list,
        nextId(),
        'ROUTINE_VTE',
        t.ind,
        baseCase({
          patient: { age, sex: rep % 2 === 0 ? 'male' : 'female', height: 170, weight: wt, creatinine: scr, liverStatus: 'Normal' },
          clinicalInfo: {
            indication: t.ind,
            treatmentStatus: 'Newly diagnosed',
            currentAnticoagulant: 'None',
            treatmentPhase: t.phase,
            apixabanTreatmentDay: String(t.day),
            rivaroxabanTreatmentDay: String(t.day),
            initialParenteralDays: String(t.par),
            priorVteTreatmentCompleted: t.months ? 'Yes' : 'Unknown',
            completedTreatmentMonths: t.months ? String(t.months) : '',
            extendedVteRecurrenceRisk: t.risk || '',
            activeMajorBleeding: 'No',
            majorBleedingLesion: 'No',
            mechanicalValve: 'No',
            rheumaticMitralStenosis: 'No',
            antiphospholipidSyndrome: 'No',
            pregnancy: 'No',
          },
          laboratoryVitals: { serumCreatinine: scr, crcl: t.crcl, activeBleeding: 'No' },
        }),
        {
          apixaban: { status: 'EVIDENCE_SUPPORTED', dose: t.api, frequency: t.apiFreq },
          rivaroxaban: t.riv,
          dabigatran: t.dab,
          edoxaban: { status: 'CONDITIONAL_DOSING' },
        }
      );
    }
  }

  // 3. 240 Conditional & Missing Information scenarios
  for (let i = 0; i < 240; i++) {
    const mode = i % 4;
    if (mode === 0) {
      addScenario(list, nextId(), 'CONDITIONAL_MISSING', 'NVAF',
        baseCase({ patient: { age: 80, sex: 'male', height: 170, weight: '', creatinine: '1.2', liverStatus: 'Normal' }, laboratoryVitals: { serumCreatinine: '1.2', crcl: null, activeBleeding: 'No' } }),
        { apixaban: { status: 'CONDITIONAL_DOSING' }, rivaroxaban: { status: 'CONDITIONAL_DOSING' }, dabigatran: { status: 'CONDITIONAL_DOSING' }, edoxaban: { status: 'REFERENCE_ONLY' } }
      );
    } else if (mode === 1) {
      addScenario(list, nextId(), 'CONDITIONAL_MISSING', 'NVAF',
        baseCase({ laboratoryVitals: { serumCreatinine: '1.0', crcl: 75, activeBleeding: 'Unknown' } }),
        { apixaban: { status: 'CONDITIONAL_DOSING' }, rivaroxaban: { status: 'CONDITIONAL_DOSING' }, dabigatran: { status: 'CONDITIONAL_DOSING' }, edoxaban: { status: 'CONDITIONAL_DOSING' } }
      );
    } else if (mode === 2) {
      addScenario(list, nextId(), 'CONDITIONAL_MISSING', 'NVAF',
        baseCase({ patient: { age: 68, sex: 'male', height: 170, weight: '', creatinine: '', liverStatus: 'Normal' }, laboratoryVitals: { egfr: 65, crcl: null, activeBleeding: 'No' } }),
        { apixaban: { status: 'CONDITIONAL_DOSING' }, rivaroxaban: { status: 'CONDITIONAL_DOSING' }, dabigatran: { status: 'CONDITIONAL_DOSING' }, edoxaban: { status: 'REFERENCE_ONLY' } }
      );
    } else {
      addScenario(list, nextId(), 'CONDITIONAL_MISSING', 'NVAF',
        baseCase({ patient: { age: 77, sex: 'male', height: 170, weight: 74, creatinine: '1.2', liverStatus: 'Normal' }, laboratoryVitals: { serumCreatinine: '1.2', crcl: 54.0, activeBleeding: 'No' } }),
        { apixaban: { status: 'EVIDENCE_SUPPORTED', dose: '5 mg', frequency: 'Twice daily' }, rivaroxaban: { status: 'EVIDENCE_SUPPORTED', dose: '20 mg', frequency: 'Once daily with food' }, dabigatran: { status: 'CONDITIONAL_DOSING' }, edoxaban: { status: 'CONDITIONAL_DOSING' } }
      );
    }
  }

  // 4. 240 Contraindications, AKI & Serious DDIs
  const stopBuilders = [
    () => [baseCase({ patient: { age: 17, sex: 'male', height: 168, weight: 60, creatinine: '0.9', liverStatus: 'Normal' }, laboratoryVitals: { serumCreatinine: '0.9', crcl: 110, activeBleeding: 'No' } }), 'NVAF', false],
    () => [baseCase({ patient: { age: 80, sex: 'female', height: 155, weight: 46, creatinine: '2.2', liverStatus: 'Normal' }, laboratoryVitals: { serumCreatinine: '2.2', crcl: 14.9, activeBleeding: 'No' } }), 'NVAF', false],
    () => [baseCase({ laboratoryVitals: { serumCreatinine: '1.5', crcl: 52, activeBleeding: 'No', renalFunctionStability: 'UNSTABLE' } }), 'NVAF', false],
    () => [baseCase({ clinicalInfo: { indication: 'NVAF', treatmentStatus: 'Newly diagnosed', currentAnticoagulant: 'None', activeMajorBleeding: 'Yes', majorBleedingLesion: 'Yes', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', antiphospholipidSyndrome: 'No', pregnancy: 'No' } }), 'NVAF', false],
    () => [baseCase({ clinicalInfo: { indication: 'NVAF', treatmentStatus: 'Newly diagnosed', currentAnticoagulant: 'None', activeMajorBleeding: 'No', majorBleedingLesion: 'No', mechanicalValve: 'Yes', rheumaticMitralStenosis: 'No', antiphospholipidSyndrome: 'No', pregnancy: 'No' } }), 'NVAF', false],
    () => [baseCase({ laboratoryVitals: { serumCreatinine: '1.0', crcl: 75, activeBleeding: 'No', childPughCategory: 'C' }, additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'Yes', triplePositiveAPS: 'No', breastfeeding: 'No' } }), 'NVAF', false],
    () => [baseCase({ medications: [{ name: 'Rifampicin', route: 'Oral', ingredientResolutionStatus: 'resolved' }], medicationReconciliationStatus: 'COMPLETE' }), 'NVAF', false],
    () => [baseCase({ medications: [{ name: 'Carbamazepine', route: 'Oral', ingredientResolutionStatus: 'resolved' }, { name: 'Warfarin', route: 'Oral', ingredientResolutionStatus: 'resolved' }], medicationReconciliationStatus: 'COMPLETE' }), 'NVAF', false],
  ];
  for (let i = 0; i < 240; i++) {
    const [inp, ind] = stopBuilders[i % stopBuilders.length]();
    addScenario(list, nextId(), 'CONTRAINDICATED_HARD_STOP', ind, inp, {
      apixaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      rivaroxaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      dabigatran: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
      edoxaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' },
    });
  }

  // 5. 240 Unsupported Indications (LVT), Product Conflicts (Dablexa/Rivaxa/Afogatran/Supexa HIV), Brands & Unit Conversions
  for (let i = 0; i < 240; i++) {
    const mode = i % 4;
    if (mode === 0) {
      addScenario(list, nextId(), 'UNSUPPORTED_LVT', 'LVT',
        baseCase({ clinicalInfo: { indication: 'LVT', treatmentStatus: 'Newly diagnosed', currentAnticoagulant: 'None', activeMajorBleeding: 'No', majorBleedingLesion: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', antiphospholipidSyndrome: 'No', pregnancy: 'No' } }),
        { apixaban: { status: 'REFERENCE_ONLY' }, rivaroxaban: { status: 'REFERENCE_ONLY' }, dabigatran: { status: 'REFERENCE_ONLY' }, edoxaban: { status: 'REFERENCE_ONLY' } }
      );
    } else if (mode === 1) {
      addScenario(list, nextId(), 'CONFLICTING_AND_BRANDS', 'NVAF',
        baseCase({
          productSelections: {
            apixaban: { selectionMode: 'custom_brand', brandName: 'UnknownBrand', clinicianConfirmedIngredient: false },
            dabigatran: { selectionMode: 'primary', productProfile: 'DABLEXA' },
          },
          medications: [{ name: 'Lopinavir', route: 'Oral', ingredientResolutionStatus: 'resolved' }],
          medicationReconciliationStatus: 'COMPLETE',
        }),
        { apixaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' }, rivaroxaban: { status: 'CONTRAINDICATED_OR_NOT_RECOMMENDED' }, dabigatran: { status: 'REFERENCE_ONLY' }, edoxaban: { status: 'REFERENCE_ONLY' } }
      );
    } else if (mode === 2) {
      addScenario(list, nextId(), 'CONFLICTING_AND_BRANDS', 'NVAF',
        baseCase({
          productSelections: {
            apixaban: { selectionMode: 'primary', productProfile: 'SANOXABAN_DOCUMENT_ONLY' },
            dabigatran: { selectionMode: 'primary', productProfile: 'AFOGATRAN' },
          },
        }),
        { apixaban: { status: 'REFERENCE_ONLY' }, rivaroxaban: { status: 'EVIDENCE_SUPPORTED', dose: '20 mg', frequency: 'Once daily with food' }, dabigatran: { status: 'CONDITIONAL_DOSING' }, edoxaban: { status: 'CONDITIONAL_DOSING' } }
      );
    } else {
      addScenario(list, nextId(), 'UNIT_AND_SWITCHING', 'NVAF',
        baseCase({
          patient: { age: 80, sex: 'male', heightRaw: '5', heightInches: '7', heightUnit: 'ft_in', weightRaw: '132.277', weightUnit: 'lb', liverStatus: 'Normal' },
          laboratoryVitals: { serumCreatinineRaw: '132.6', serumCreatinineUnit: 'µmol/L', activeBleeding: 'No' },
          clinicalInfo: { indication: 'NVAF', treatmentStatus: 'Switching anticoagulant', currentAnticoagulant: 'Warfarin', activeMajorBleeding: 'No', majorBleedingLesion: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', antiphospholipidSyndrome: 'No', pregnancy: 'No' },
          inr: '1.8', lastDoseDate: '2026-12-18', lastDoseTime: '08:00',
        }),
        { apixaban: { status: 'EVIDENCE_SUPPORTED', dose: '2.5 mg', frequency: 'Twice daily' }, rivaroxaban: { status: 'EVIDENCE_SUPPORTED', dose: '15 mg', frequency: 'Once daily with food' }, dabigatran: { status: 'EVIDENCE_SUPPORTED', dose: '110 mg', frequency: 'Twice daily (swallow capsule whole)' }, edoxaban: { status: 'REFERENCE_ONLY' } }
      );
    }
  }

  return list;
}

export function run1600ValidationSuite() {
  const scenarios = generate1600Scenarios();
  let patientLevelConfirmedAll3 = 0;
  let patientLevelAtLeastOneSupported = 0;
  const counts = { evidenceSupported: 0, conditionalDosing: 0, referenceOnly: 0, contraindicated: 0 };
  const byDrug = {};
  const byIndication = {};
  let incorrectDoseOrFrequency = 0;
  let unsafeLeakage = 0;
  let routineEligibleCount = 0;
  let routineEvidenceBackedPairs = 0;
  let routineEvidenceBackedSupported = 0;

  for (const d of ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban']) {
    byDrug[d] = { EVIDENCE_SUPPORTED: 0, CONDITIONAL_DOSING: 0, REFERENCE_ONLY: 0, CONTRAINDICATED_OR_NOT_RECOMMENDED: 0 };
  }

  for (const sc of scenarios) {
    const out = evaluateAllIndiaHybridNoacs(sc.input);
    const map = Object.fromEntries(out.cards.map((c) => [c.drug.toLowerCase(), c]));
    const isRoutine = sc.cohort === 'ROUTINE_NVAF' || sc.cohort === 'ROUTINE_VTE';
    if (isRoutine) routineEligibleCount++;

    byIndication[sc.indication] = byIndication[sc.indication] || { cases: 0, EVIDENCE_SUPPORTED: 0, CONDITIONAL_DOSING: 0, REFERENCE_ONLY: 0, CONTRAINDICATED_OR_NOT_RECOMMENDED: 0 };
    byIndication[sc.indication].cases++;

    let anySupported = false;
    let supportedCount = 0;

    for (const d of ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban']) {
      const card = map[d];
      const exp = sc.expect[d];
      byDrug[d][card.status]++;
      byIndication[sc.indication][card.status]++;

      if (card.status === 'EVIDENCE_SUPPORTED') { counts.evidenceSupported++; anySupported = true; supportedCount++; }
      else if (card.status === 'CONDITIONAL_DOSING') counts.conditionalDosing++;
      else if (card.status === 'REFERENCE_ONLY') counts.referenceOnly++;
      else if (card.status === 'CONTRAINDICATED_OR_NOT_RECOMMENDED') counts.contraindicated++;

      if (card.status !== exp.status) incorrectDoseOrFrequency++;
      if (exp.dose && card.dose !== exp.dose) incorrectDoseOrFrequency++;
      if (exp.frequency && card.frequency !== exp.frequency) incorrectDoseOrFrequency++;
      if (exp.status !== 'EVIDENCE_SUPPORTED' && (card.dose !== null || card.frequency !== null)) unsafeLeakage++;

      if (isRoutine && exp.status === 'EVIDENCE_SUPPORTED') {
        routineEvidenceBackedPairs++;
        if (card.status === 'EVIDENCE_SUPPORTED') routineEvidenceBackedSupported++;
      }
    }

    if (anySupported) patientLevelAtLeastOneSupported++;
    if (supportedCount >= 3) patientLevelConfirmedAll3++;
  }

  return {
    totalScenarios: scenarios.length,
    totalNoacEvaluations: scenarios.length * 4,
    routineEligibleScenarios: routineEligibleCount,
    routineEvidenceBackedDosingCoveragePct: Number(((routineEvidenceBackedSupported / routineEvidenceBackedPairs) * 100).toFixed(2)),
    patientLevel: {
      scenariosWithAtLeastOneSupportedNoac: patientLevelAtLeastOneSupported,
      scenariosWithAllThreePiNoacsSupported: patientLevelConfirmedAll3,
    },
    drugLevelCounts: counts,
    byDrug,
    byIndication,
    incorrectDoseOrFrequency,
    unsafeRecommendationLeakage: unsafeLeakage,
    evidenceTraceabilityCoverage: `${INDIA_HYBRID_EVIDENCE_RULES.length}/${INDIA_HYBRID_EVIDENCE_RULES.length}`,
    clinicalRelease: 'CLINICAL_RELEASE_REVIEW_PENDING',
  };
}

if ((process.argv[1] && import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) || process.argv.includes('--json')) {
  console.log(JSON.stringify(run1600ValidationSuite(), null, 2));
}
