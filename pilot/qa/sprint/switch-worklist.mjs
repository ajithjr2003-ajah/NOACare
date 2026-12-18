import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { evaluateAnticoagulantSwitch } from '../../../frontend/src/components/anticoagulantSwitchRules.js';
import { evaluateNoacDoseCandidate } from '../../../frontend/src/components/noacDoseCandidateEngine.js';
import { resolveSwitchingSourceProfile } from '../../../frontend/src/components/switchingSourceProfileGate.js';
import { gateSwitchingDoseCandidate, integrateSwitchingReview } from '../../../frontend/src/components/integratedSwitchingReview.js';
import { analyzeNoacInteractions } from '../../../frontend/src/components/medicationInteractionChecker.js';

const file = name => new URL(name, import.meta.url);
const parse = line => Array.from(line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g),
  match => match[1]?.replaceAll('""', '"') ?? match[2]);
const [header, ...input] = readFileSync(file('../delta/worklist.csv'), 'utf8').trimEnd().split(/\r?\n/).map(parse);
const work = input.map(row => Object.fromEntries(header.map((name, index) => [name, row[index]])))
  .filter(row => row['Direction disposition'].startsWith('Complete'));
const matrix = JSON.parse(readFileSync(file('../../../frontend/src/clinicalRules/switching-label-evidence-matrix.json'), 'utf8'));
const realBrands = {
  Warfarin: 'Warfarin', UFH: 'UFH', LMWH: 'enoxaparin', Fondaparinux: 'Arixtra',
  Apixaban: 'Eliquis', Rivaroxaban: 'Xarelto', Dabigatran: 'Pradaxa', Edoxaban: 'Lixiana'
};
const brand = (region, drug) => region === 'USA' && drug === 'Edoxaban' ? 'Savaysa'
  : region === 'INDIA' && drug === 'Rivaroxaban' ? 'Rivaxa' : realBrands[drug];
const strengths = { Warfarin: '3 mg', UFH: '1200 units/hour', LMWH: '80 mg', Fondaparinux: '7.5 mg',
  Apixaban: '5 mg', Dabigatran: '150 mg', Edoxaban: '60 mg', Rivaroxaban: '20 mg' };
const presentation = (drug, strength) => strength + (drug === 'Dabigatran' ? ' hard capsule' : ' film-coated tablet');
function frequency(region, drug, vte) {
  if (drug === 'UFH') return 'Continuous infusion';
  if (drug === 'Apixaban' || drug === 'Dabigatran') return 'Twice daily';
  if (drug === 'Rivaroxaban' && vte) return 'Twice daily for 21 days';
  if (drug === 'Rivaroxaban' && region === 'USA') return 'Once daily with the evening meal';
  return 'Once daily';
}
const complete = 'COMPLETE_SUBMITTED_PLAN_REVIEW';
function fixture(row, indication) {
  const { Region: region, Source: current, Target: target } = row;
  const vte = indication !== 'NVAF';
  const parenteralCourse = vte && ['Dabigatran','Edoxaban'].includes(target);
  const doseMg = vte && target === 'Apixaban' ? '10 mg'
    : vte && target === 'Rivaroxaban' ? '15 mg' : strengths[target];
  const targetStrength = vte && target === 'Apixaban' ? '5 mg' : doseMg;
  const targetFrequency = frequency(region, target, vte);
  const currentFrequency = frequency(region, current, false);
  const isEarlyWindow = (current === 'LMWH' && ['Dabigatran','Rivaroxaban'].includes(target)) ||
    (region === 'USA' && current === 'Dabigatran' && target === 'Rivaroxaban');
  const infusion = current === 'UFH';
  const isFourHour = infusion && target === 'Edoxaban';
  const sourceTime = infusion ? (isFourHour ? '08:00' : '12:00') : currentFrequency === 'Twice daily' ? '00:00' : '12:00';
  const inrSamples = target === 'Apixaban' || target === 'Dabigatran' ? [1.99,2]
    : target === 'Edoxaban' || (region !== 'USA' && vte) ? [2.5,2.51] : region === 'USA' ? [2.99,3] : [3,3.01];
  const facts = { region, currentAnticoagulant: current, newAnticoagulant: target, indication, age: 65,
    crcl: (140 - 65) * 80 / (72 * 1.2),
    productIdentityVerified: true, sourceRevisionVerified: true, indicationMappingVerified: true,
    confirmedSourceSchedule: true, ufhInfusionStopConfirmed: true,
    lastDoseDate: infusion || currentFrequency === 'Twice daily' ? '2026-07-07' : '2026-07-06',
    lastDoseTime: sourceTime, nextDoseDate: '2026-07-07', nextDoseTime: '12:00',
    switchDate: '2026-07-07', switchTime: isEarlyWindow ? '10:00' : '12:00',
    followUpDate: '2026-07-08', followUpTime: '09:00', now: '2026-07-07T09:30:00',
    inr: inrSamples[0], inrDate: '2026-07-07', inrTime: '08:00'
  };
  const plan = { confirmed: true, currentDose: strengths[current], currentBrand: brand(region,current), currentFrequency,
    targetBrand: brand(region,target), targetPresentation: presentation(target,targetStrength), targetDose: doseMg,
    targetFrequency, targetTreatmentPhase: current === 'Fondaparinux' ? 'After lead-in' : 'Initial',
    targetUnitsPerDose: vte && target === 'Apixaban' ? 2 : 1,
    fondaparinuxLeadInVerified: current === 'Fondaparinux' ? 'Yes' : undefined, withFoodConfirmed: 'Yes' };
  function execute(factChanges = {}, planChanges = {}, days = 5, reconciliation = 'EMPTY_CONFIRMED') {
    const input = { ...facts, ...factChanges };
    const productInputs = [
      { productName: plan.targetBrand, productPresentation: plan.targetPresentation },
      { productName: plan.currentBrand, productPresentation: presentation(current,plan.currentDose) }
    ];
    const profiles = productInputs.map(product => resolveSwitchingSourceProfile({ ...input, ...product }, matrix));
    const profile = profiles.find(candidate => candidate.evidenceReady) ?? profiles[0];
    const indiaProfile = target === 'Apixaban' ? 'PFIZER_INDIA_PI' : 'RIVAXA';
    const indiaProduct = { profile: indiaProfile, currentLabelAndAuthorizationConfirmed: true };
    const doseInput = { region, drug: target, patient: { age: 65, sex: 'male', weight: 80 },
      apixabanProfile: 'PFIZER_INDIA_PI',
      clinicalInfo: { indication, activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No',
        pregnancy: 'No', hemodynamicallyUnstablePE: 'No', treatmentPhase: 'TREATMENT', apixabanTreatmentDay: 1, rivaroxabanTreatmentDay: 1,
        initialParenteralDays: days },
      medications: [], medicationReconciliationStatus: reconciliation,
      laboratoryVitals: { crcl: input.crcl, serumCreatinine: 1.2, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
      additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
        euPradaxaClinicalReviewConfirmed: true, euPradaxaCapsuleStrength: '150 mg', indiaProduct }
    };
    const dose = evaluateNoacDoseCandidate(doseInput);
    const ddiInput = { anticoagulant: target, medications: [], medicationReconciliationStatus: reconciliation,
      crcl: input.crcl, indication, regulatoryRegion: region, anticoagulantDose: doseMg, anticoagulantFrequency: targetFrequency,
      indiaProduct };
    const ddi = analyzeNoacInteractions(ddiInput);
    const submittedPlan = { ...plan, ...planChanges };
    const result = integrateSwitchingReview({
      switching: evaluateAnticoagulantSwitch({ ...input, sourceProfile: profile }), dose, ddi, target, assessedDrug: target,
      region, sourceProfile: profile, currentAnticoagulant: current, indication, submittedPlan
    });
    const visible = gateSwitchingDoseCandidate(dose, result, 'Yes');
    return { dose: dose.candidate?.dose, frequency: dose.candidate?.frequency, visibleDose: visible?.candidate?.dose,
      recommendation: result, screening: ddi.screeningStatus,
      inputs: { switching: input, productProfileOptions: productInputs, dose: doseInput, ddi: ddiInput, submittedPlan } };
  }
  return { execute, doseMg, targetFrequency, parenteralCourse,
    negative: current === 'Warfarin' ? { inr: inrSamples[1] } : { switchTime: isEarlyWindow ? '09:59' : '11:59' } };
}

const quote = field => '"' + String(field ?? '').replaceAll('"','""') + '"';
const results = [];
const caseInputs = [];
assert.equal(work.length, 60);
assert.equal(new Set(work.map(row => row['Original backlog ID'])).size, 46);
const executions = work.flatMap(row => (row['Reviewer indication scope'] === 'NVAF' ? ['NVAF'] : ['DVT','PE'])
  .map(indication => ({ row, indication })));
for (const { row, indication } of executions) {
  const { execute, doseMg, targetFrequency, parenteralCourse, negative } = fixture(row, indication);
  const passed = execute();
  const boundary = execute(negative);
  const wrongRegimen = execute({}, { targetDose: '999 mg' });
  const unreconciled = execute({}, {}, 5, 'INCOMPLETE');
  const shortLeadIn = parenteralCourse ? execute({}, {}, 4) : null;
  caseInputs.push({ backlogId: row['Original backlog ID'], indication, positive: passed.inputs,
    boundary: boundary.inputs, wrongRegimen: wrongRegimen.inputs, unreconciled: unreconciled.inputs,
    ...(shortLeadIn ? { shortLeadIn: shortLeadIn.inputs } : {}) });
  const actual = item => item?.recommendation?.assessmentCompleteness;
  let discrepancy = '';
  try {
    assert.equal(passed.dose, doseMg);
    assert.equal(passed.frequency, targetFrequency);
    assert.equal(passed.visibleDose, doseMg);
    assert.equal(passed.screening, 'COMPLETED');
    assert.equal(actual(passed), complete, passed.recommendation?.message);
    assert.equal(passed.recommendation.actionable, false);
    assert.equal(passed.recommendation.requiresClinicianApproval, true);
    for (const mutation of [boundary, wrongRegimen, unreconciled, shortLeadIn].filter(Boolean)) {
      assert.equal(actual(mutation), 'PARTIAL_OR_HELD');
      assert.equal(mutation.recommendation.actionable, false);
      assert.equal(mutation.visibleDose, undefined);
    }
  } catch (error) {
    discrepancy = error.message;
  }
  results.push([row['Original backlog ID'], row['Reviewer indication scope'], indication, doseMg, targetFrequency, passed.dose, passed.frequency,
    passed.recommendation?.status, actual(passed), passed.recommendation?.ruleCode, passed.screening,
    boundary.recommendation?.status, actual(boundary), actual(wrongRegimen), actual(unreconciled), actual(shortLeadIn),
    passed.recommendation?.requiresClinicianApproval, passed.recommendation?.actionable, passed.visibleDose,
    boundary.visibleDose ?? 'SUPPRESSED', wrongRegimen.visibleDose ?? 'SUPPRESSED', unreconciled.visibleDose ?? 'SUPPRESSED',
    discrepancy ? 'FAIL' : 'PASS', discrepancy]);
  console.log(row['Original backlog ID'], indication, discrepancy ? `FAIL ${discrepancy}` : 'PASS');
}
const outputHeader = ['Backlog ID','Worklist indication scope','Executed indication','Expected dose','Expected frequency','Observed dose','Observed frequency',
  'Observed status','Observed positive assessment','Observed rule code','Observed DDI status','Boundary observed status','Boundary observed assessment',
  'Wrong regimen observed assessment','Unreconciled medicines observed assessment','Four-day lead-in observed assessment',
  'Clinician approval required','Actionable','Visible positive candidate','Boundary visible candidate',
  'Wrong regimen visible candidate','Unreconciled medicines visible candidate','Outcome','Discrepancy'];
writeFileSync(file('./switch-worklist-results.csv'), [outputHeader, ...results].map(row => row.map(quote).join(',')).join('\n') + '\n');
writeFileSync(file('../pre/inputs.json'), JSON.stringify(caseInputs, null, 2) + '\n');
const failures = results.filter(row => row.at(-2) === 'FAIL').length;
console.log(`${results.length - failures}/${results.length} indication-specific executions passed for all 60 worklist rows over 46 distinct directions.`);
if (failures) process.exitCode = 1;
