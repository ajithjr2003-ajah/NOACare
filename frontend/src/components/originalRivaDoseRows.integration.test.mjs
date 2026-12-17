import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';

const namedRivaxa = { profile: 'RIVAXA', currentLabelAndAuthorizationConfirmed: true };
function assess(region, crcl, clinicalInfo, safety = {}, medications = [], renal = {}) {
  return evaluateNoacDoseCandidate({
    region, drug: 'Rivaroxaban',
    patient: { age: 76, sex: 'male', weight: 80 },
    clinicalInfo: { indication: 'DVT', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', ...clinicalInfo },
    laboratoryVitals: { crcl, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No',
      renalFunctionStability: 'STABLE', renalReplacementStatus: 'NONE', ...renal },
    medications, medicationReconciliationStatus: medications.length ? 'COMPLETE' : 'EMPTY_CONFIRMED',
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No',
      indiaProduct: namedRivaxa, ...safety }
  });
}

test('DOSE-INDIA-Rivaroxaban-1 uses an exact single confirmed Day-22-or-later course across the <50 renal bands', () => {
  const continuation = { treatmentPhase: 'CONTINUATION', rivaroxabanTreatmentDay: 22 };
  const standard = { rivaroxabanRenalStandardConfirmed: true };
  const reduced = { rivaroxabanRenalContinuationConfirmed: true };
  const severe = { rivaroxabanRegionalSevereContinuationConfirmed: true };
  for (const crcl of [15, 29.99, 30, 49.99]) {
    const verification = crcl < 30 ? severe : {};
    const expected = [
      [standard, '20 mg', `RIVAROXABAN_INDIA_VTE_CONTINUATION_${crcl < 30 ? 'SEVERE' : 'MODERATE'}_RENAL_STANDARD`],
      [reduced, '15 mg', `RIVAROXABAN_INDIA_VTE_CONTINUATION_${crcl < 30 ? 'SEVERE_RENAL_' : ''}PK_REDUCTION`]
    ];
    for (const [choice, dose, ruleId] of expected) {
      const result = assess('INDIA', crcl, continuation, { ...verification, ...choice });
      assert.equal(result.candidate?.dose, dose);
      assert.equal(result.candidate.ruleId, ruleId);
      assert.equal(result.candidate.requiresClinicianApproval, true);
    }
    assert.equal(assess('INDIA', crcl, continuation, verification).candidate, null);
    assert.equal(assess('INDIA', crcl, continuation, { ...verification, ...standard, ...reduced }).candidate, null);
    assert.equal(assess('INDIA', crcl, continuation, { ...verification, ...standard, indiaProduct: null }).candidate, null);
  }
  assert.equal(assess('INDIA', 15, continuation, standard).candidate, null);
  assert.equal(assess('INDIA', 14.99, continuation, { ...standard, ...severe }).candidate, null);
  assert.equal(assess('INDIA', 30, { ...continuation, rivaroxabanTreatmentDay: 21 }, standard).candidate, null);
});

const extended = { treatmentPhase: 'EXTENDED', completedTreatmentMonths: 6, extendedVteRecurrenceRisk: 'HIGH' };
const balanced = { rivaroxabanExtendedHighRiskSelected: true, rivaroxabanExtendedModerateRiskBalanced: true };

for (const region of ['EU', 'INDIA']) test(`${region} confirmed 20 mg extended option covers CrCl 30 to below 50 without overriding missing risk or DDI`, () => {
  for (const crcl of [30, 49.99]) {
    const candidate = assess(region, crcl, extended, balanced).candidate;
    assert.equal(candidate?.dose, '20 mg');
    assert.equal(candidate.ruleId, `RIVAROXABAN_${region}_VTE_EXTENDED_HIGH_RISK_MODERATE_RENAL_STANDARD`);
    assert.equal(candidate.requiresClinicianApproval, true);
    assert.match(candidate.instructions.join(' '), /bleeding risk does not outweigh recurrence risk/);

    for (const oversight of [{ rivaroxabanExtendedModerateRiskBalanced: false }, { rivaroxabanExtendedHighRiskSelected: false }]) {
      assert.equal(assess(region, crcl, extended, { ...balanced, ...oversight }).candidate, null);
    }
    assert.equal(assess(region, crcl, { ...extended, completedTreatmentMonths: 5.99 }, balanced).candidate, null);
    assert.equal(assess(region, crcl, { ...extended, extendedVteRecurrenceRisk: 'Unknown' }, balanced).candidate, null);
    assert.equal(assess(region, crcl, { ...extended, activeMajorBleeding: 'Yes' }, balanced).candidate, null);
    assert.equal(assess(region, crcl, extended, balanced, ['ketoconazole']).candidate, null);
    for (const renal of [{ renalFunctionStability: undefined }, { renalFunctionStability: 'UNSTABLE' },
      { renalReplacementStatus: 'INTERMITTENT_HEMODIALYSIS' }]) {
      assert.equal(assess(region, crcl, extended, balanced, [], renal).candidate, null);
    }
  }
  assert.equal(assess(region, 29.99, extended, balanced).candidate, null);
  assert.equal(assess(region, 50, extended, { ...balanced, rivaroxabanExtendedModerateRiskBalanced: false }).candidate?.dose, '20 mg');
  assert.equal(assess(region, 30, { ...extended, extendedVteRecurrenceRisk: 'NOT_HIGH' }).candidate?.dose, '10 mg');
  if (region === 'INDIA') assert.equal(assess(region, 30, extended, { ...balanced, indiaProduct: null }).candidate, null);
});

test('US recurrence prevention does not import the EMA/Rivaxa high-risk option', () => {
  const candidate = assess('USA', 30, extended, balanced).candidate;
  assert.equal(candidate?.dose, '10 mg');
});

for (const region of ['USA', 'EU']) test(`${region} 15 to <30 NVAF label candidate requires verified renal surveillance and regional eligibility`, () => {
  const nvaf = { indication: 'NVAF' };
  const verified = { rivaroxabanNvafSevereRenalConfirmed: true };
  const frequency = region === 'USA' ? 'Once daily with the evening meal' : 'Once daily';
  for (const crcl of [15, 29.99]) {
    const candidate = assess(region, crcl, nvaf, verified).candidate;
    assert.equal(candidate?.dose, '15 mg');
    assert.equal(candidate.frequency, frequency);
    assert.equal(candidate.ruleId, `RIVAROXABAN_${region}_NVAF_SEVERE_RENAL`);
    assert.equal(candidate.requiresClinicianApproval, true);
    assert.match(candidate.instructions.join(' '), region === 'USA' ? /pharmacokinetic extrapolation/ : /clinical data.*limited/);
    assert.equal(assess(region, crcl, nvaf).candidate, null);
    assert.equal(assess(region, crcl, { ...nvaf, activeMajorBleeding: 'Yes' }, verified).candidate, null);
    assert.equal(assess(region, crcl, nvaf, verified, ['ketoconazole']).candidate, null);
    for (const renal of [{ renalFunctionStability: undefined }, { renalFunctionStability: 'UNSTABLE' },
      { renalReplacementStatus: 'INTERMITTENT_HEMODIALYSIS' }]) {
      assert.equal(assess(region, crcl, nvaf, verified, [], renal).candidate, null);
    }
  }
  assert.equal(assess(region, 14.99, nvaf, verified).candidate, null);
  assert.equal(assess(region, 30, nvaf).candidate?.dose, '15 mg');
});

test('Abbott Rivaxa NVAF does not import USA or EU severe renal candidate', () => {
  assert.equal(assess('INDIA', 25, { indication: 'NVAF' }, {
    rivaroxabanNvafSevereRenalConfirmed: true
  }).candidate, null);
});

const usAdditionalSevereRenal = { usRivaroxabanVascularOrOrthoSevereRenalConfirmed: true };
const aspirin = { name: 'aspirin', route: 'Oral', routeConfirmed: true, dose: '81 mg', frequency: 'Once daily' };

for (const procedure of ['HIP', 'KNEE']) test(`FDA Xarelto severe renal ${procedure} requires a verified postoperative initiation plan`, () => {
  const plan = { indication: 'ORTHO_VTEP', orthopaedicProcedure: procedure, orthopaedicFirstDose: 'Yes',
    orthopaedicHaemostasis: 'Yes', orthopaedicNeuraxialSafety: 'Yes', orthopaedicHours: 6 };
  for (const crcl of [15, 29.99]) {
    for (const hours of [6, 10]) {
      const candidate = assess('USA', crcl, { ...plan, orthopaedicHours: hours }, usAdditionalSevereRenal).candidate;
      assert.equal(candidate?.ruleId, `RIVAROXABAN_USA_ORTHO_${procedure}_SEVERE_RENAL`);
      assert.equal(candidate.dose, '10 mg');
      assert.equal(candidate.frequency, 'Once daily');
      assert.match(candidate.instructions.join(' '), procedure === 'HIP' ? /35 days/ : /12 days/);
      assert.match(candidate.instructions.join(' '), /renal and bleeding surveillance/);
    }
    for (const change of [{ orthopaedicHaemostasis: 'Unknown' }, { orthopaedicFirstDose: 'No' },
      { orthopaedicNeuraxialSafety: 'No' }, { orthopaedicHours: 5.99 }, { orthopaedicHours: 10.01 }]) {
      assert.equal(assess('USA', crcl, { ...plan, ...change }, usAdditionalSevereRenal).candidate, null);
    }
    assert.equal(assess('USA', crcl, plan).candidate, null);
    assert.equal(assess('EU', crcl, plan, usAdditionalSevereRenal).candidate, null);
  }
  assert.equal(assess('USA', 14.99, plan, usAdditionalSevereRenal).candidate, null);
});

for (const [indication, revascularized] of [['CAD', 'No'], ['PAD', 'No'], ['PAD', 'Yes']]) {
  test(`FDA Xarelto severe renal ${indication} (revascularization ${revascularized}) verifies exact aspirin and vascular safeguards`, () => {
    const plan = { indication, vascularDiagnosisVerified: 'Yes', vascularBenefitConfirmed: 'Yes',
      vascularNeurologicExclusions: 'Yes', vascularRecentRevascularization: revascularized, vascularHaemostasis: 'Yes' };
    for (const crcl of [15, 29.99]) {
      const candidate = assess('USA', crcl, plan, usAdditionalSevereRenal, [aspirin]).candidate;
      assert.equal(candidate?.ruleId, `RIVAROXABAN_USA_${indication}_ASA_SEVERE_RENAL`);
      assert.equal(candidate.dose, '2.5 mg');
      assert.equal(candidate.frequency, 'Twice daily');
      assert.equal(candidate.requiresClinicianApproval, true);
      for (const medicines of [[], [{ ...aspirin, dose: '101 mg' }], [aspirin, { name: 'clopidogrel' }]]) {
        assert.equal(assess('USA', crcl, plan, usAdditionalSevereRenal, medicines).candidate, null);
      }
      assert.equal(assess('USA', crcl, plan, {}, [aspirin]).candidate, null);
      for (const renal of [{ renalFunctionStability: 'UNSTABLE' }, { renalReplacementStatus: undefined },
        { renalReplacementStatus: 'INTERMITTENT_HEMODIALYSIS' }]) {
        assert.equal(assess('USA', crcl, plan, usAdditionalSevereRenal, [aspirin], renal).candidate, null);
      }
      if (revascularized === 'Yes') {
        assert.equal(assess('USA', crcl, { ...plan, vascularHaemostasis: 'No' }, usAdditionalSevereRenal, [aspirin]).candidate, null);
      }
      assert.equal(assess('EU', crcl, plan, usAdditionalSevereRenal, [aspirin]).candidate, null);
    }
    assert.equal(assess('USA', 14.99, plan, usAdditionalSevereRenal, [aspirin]).candidate, null);
  });
}

for (const region of ['EU', 'INDIA']) test(`${region} severe renal initial and standard extended VTE remain phase- and product-specific`, () => {
  const verified = { rivaroxabanRegionalSevereInitialOrStandardExtended: true };
  const initial = { treatmentPhase: 'TREATMENT', rivaroxabanTreatmentDay: 1 };
  const standardExtended = { treatmentPhase: 'EXTENDED', completedTreatmentMonths: 6, extendedVteRecurrenceRisk: 'NOT_HIGH' };
  for (const crcl of [15, 29.99]) {
    for (const day of [1, 21]) {
      const clinical = { ...initial, rivaroxabanTreatmentDay: day };
      const candidate = assess(region, crcl, clinical, verified).candidate;
      assert.equal(candidate?.ruleId, `RIVAROXABAN_${region}_VTE_INITIAL_SEVERE_RENAL`);
      assert.equal(candidate.dose, '15 mg');
      assert.equal(candidate.frequency, 'Twice daily for 21 days');
      assert.equal(assess(region, crcl, clinical).candidate, null);
      assert.match(candidate.instructions.join(' '), /bleeding|blood loss/);
    }
    const extendedCandidate = assess(region, crcl, standardExtended, verified).candidate;
    assert.equal(extendedCandidate?.ruleId, `RIVAROXABAN_${region}_VTE_EXTENDED_SEVERE_RENAL`);
    assert.equal(extendedCandidate.dose, '10 mg');
    assert.equal(extendedCandidate.frequency, 'Once daily');
    assert.equal(extendedCandidate.requiresClinicianApproval, true);
    assert.equal(assess(region, crcl, standardExtended).candidate, null);
    assert.equal(assess(region, crcl, { ...standardExtended, completedTreatmentMonths: 5.99 }, verified).candidate, null);
    for (const risk of ['HIGH', 'Unknown']) {
      assert.equal(assess(region, crcl, { ...standardExtended, extendedVteRecurrenceRisk: risk }, verified).candidate, null);
    }
    assert.equal(assess(region, crcl, { ...initial, rivaroxabanTreatmentDay: 22 }, verified).candidate, null);
    assert.equal(assess(region, crcl, { ...initial, activeMajorBleeding: 'Yes' }, verified).candidate, null);
    assert.equal(assess(region, crcl, initial, verified, ['ketoconazole']).candidate, null);
    assert.equal(assess(region, crcl, { ...initial, indication: 'PE' }, verified).candidate, null);
    assert.equal(assess(region, crcl, initial, verified, [], { renalFunctionStability: 'UNSTABLE' }).candidate, null);
    if (region === 'INDIA') assert.equal(assess(region, crcl, initial, { ...verified, indiaProduct: null }).candidate, null);
  }
  assert.equal(assess(region, 14.99, initial, verified).candidate, null);
  assert.equal(assess('USA', 25, initial, verified).candidate, null);
});

for (const region of ['EU', 'INDIA']) for (const procedure of ['HIP', 'KNEE']) {
  test(`${region} ${procedure} initial prophylaxis in severe renal impairment requires separate verified surveillance`, () => {
    const verification = { rivaroxabanRegionalOrthoSevereRenalConfirmed: true };
    const plan = { indication: 'ORTHO_VTEP', orthopaedicProcedure: procedure, orthopaedicFirstDose: 'Yes',
      orthopaedicHaemostasis: 'Yes', orthopaedicNeuraxialSafety: 'Yes', orthopaedicHours: 6 };
    for (const crcl of [15, 29.99]) {
      for (const hours of [6, 10]) {
        const candidate = assess(region, crcl, { ...plan, orthopaedicHours: hours }, verification).candidate;
        assert.equal(candidate?.ruleId, `RIVAROXABAN_${region}_ORTHO_${procedure}_SEVERE_RENAL`);
        assert.equal(candidate.dose, '10 mg');
        assert.equal(candidate.frequency, 'Once daily');
        assert.equal(candidate.requiresClinicianApproval, true);
        assert.match(candidate.instructions.join(' '), procedure === 'HIP' ? /5 weeks/ : /2 weeks/);
        assert.match(candidate.instructions.join(' '), /renal and bleeding surveillance/);
      }
      for (const change of [{ orthopaedicHours: 5.99 }, { orthopaedicHours: 10.01 },
        { orthopaedicHaemostasis: 'Unknown' }, { orthopaedicNeuraxialSafety: 'No' }, { orthopaedicFirstDose: 'No' }]) {
        assert.equal(assess(region, crcl, { ...plan, ...change }, verification).candidate, null);
      }
      for (const renal of [{ renalFunctionStability: 'UNSTABLE' }, { renalReplacementStatus: 'INTERMITTENT_HEMODIALYSIS' }]) {
        assert.equal(assess(region, crcl, plan, verification, [], renal).candidate, null);
      }
      assert.equal(assess(region, crcl, plan).candidate, null);
      assert.equal(assess(region, crcl, plan, verification, ['ketoconazole']).candidate, null);
      if (region === 'INDIA') assert.equal(assess(region, crcl, plan, { ...verification, indiaProduct: null }).candidate, null);
    }
    assert.equal(assess(region, 14.99, plan, verification).candidate, null);
    assert.equal(assess(region, 30, plan).candidate?.dose, '10 mg');
    assert.equal(assess('USA', 25, plan, verification).candidate, null);
  });
}
