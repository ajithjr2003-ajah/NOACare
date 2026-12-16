import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { evaluateNoacDoseCandidate } from './noacDoseCandidateEngine.js';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';
import { resolveSwitchingSourceProfile } from './switchingSourceProfileGate.js';
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';
import { integrateSwitchingReview } from './integratedSwitchingReview.js';

const leaflet = JSON.parse(readFileSync(new URL('../clinicalRules/switching-label-evidence-matrix.json', import.meta.url)));
const oral = name => ({ name, route: 'Oral', routeConfirmed: true });
const clinical = { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' };
const labs = { crcl: 70, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' };
const additionalSafety = { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' };
const patient = { age: 69, sex: 'male', weight: 75 };
const fixture = { patient, clinicalInfo: clinical, laboratoryVitals: labs, additionalSafety };

const india = (drug, names, options = {}) => evaluateNoacDoseCandidate({
  ...fixture, drug, region: 'INDIA', apixabanProfile: 'PFIZER_INDIA_PI',
  medications: names, medicationReconciliationStatus: 'COMPLETE',
  ...options,
  additionalSafety: { ...additionalSafety, indiaProduct: {
    profile: drug === 'Apixaban' ? 'PFIZER_INDIA_PI' : 'RIVAXA',
    currentLabelAndAuthorizationConfirmed: true
  }, ...options.additionalSafety }
});

test('IND-E02 India Eliquis label lists atenolol and famotidine: candidate survives both oral entries', () => {
  const result = india('Apixaban', [oral('atenolol'), oral('famotidine')]);
  assert.equal(result.candidate?.dose, '5 mg', JSON.stringify(result.flags));
  assert.equal(result.candidate.frequency, 'Twice daily');
  assert.equal(result.ddiScreeningStatus, 'COMPLETED');
  assert.equal(result.actionable, false);
  assert.equal(result.ruleReview.ddiAlerts.filter(x => x.code === 'INDIA_LABEL_SCREENED_CO_MEDICINE').length, 2);
});

test('IND-R03 India Rivaxa section 4.5 named medicines and NVAF renal boundary', () => {
  for (const [crcl, dose] of [[29.99, undefined], [30, '15 mg'], [49.99, '15 mg'], [50, '20 mg']]) {
    const result = india('Rivaroxaban', [oral('omeprazole'), oral('digoxin'), oral('atorvastatin')], {
      laboratoryVitals: { ...labs, crcl }
    });
    assert.equal(result.candidate?.dose, dose, JSON.stringify(result.flags));
  }
});

test('IND-E03 Product, route, reconciliation and additional interacting medicines independently gate dosing', () => {
  const entries = [oral('atenolol')];
  for (const options of [
    { additionalSafety: { indiaProduct: null } },
    { additionalSafety: { indiaProduct: { profile: 'RIVAXA', currentLabelAndAuthorizationConfirmed: true } } },
    { medicationReconciliationStatus: 'NOT_PERFORMED' },
    { medications: [{ name: 'atenolol', route: 'Oral' }] },
    { medications: [{ name: 'atenolol', route: 'Oral', routeConfirmed: true, source: 'RxNorm', rxnormId: '1' }] },
    { medications: [...entries, oral('ibuprofen'), oral('ketoconazole')] },
    { medications: [...entries, oral('unidentified compound')] },
    { clinicalInfo: { ...clinical, activeMajorBleeding: 'Yes' } }
  ]) assert.equal(india('Apixaban', entries, options).candidate, null, JSON.stringify(options));
  const mixed = india('Apixaban', [...entries, oral('ibuprofen'), oral('ketoconazole')]).ruleReview.ddiAlerts;
  assert.ok(mixed.some(a => a.code === 'INDIA_LABEL_SYSTEMIC_DUAL_INHIBITOR_AVOID' && a.severity === 'block'));
  assert.ok(mixed.some(a => a.code === 'NSAID_BLEEDING_RISK'));
  assert.ok(mixed.some(a => a.code === 'INDIA_LABEL_SCREENED_CO_MEDICINE'));
});

const ufh = {
  currentAnticoagulant: 'UFH', newAnticoagulant: 'Edoxaban', region: 'EU', indication: 'NVAF',
  productName: 'Lixiana', productPresentation: '60 mg film-coated tablets',
  productIdentityVerified: true, sourceRevisionVerified: true, indicationMappingVerified: true
};
const timing = {
  age: 69, ufhInfusionStopConfirmed: true, lastDoseDate: '2026-10-28', lastDoseTime: '08:00',
  switchDate: '2026-10-28', switchTime: '12:00', now: new Date(2026, 9, 28, 10)
};
const confirmed = resolveSwitchingSourceProfile(ufh, leaflet);
const assess = override => evaluateAnticoagulantSwitch({ ...ufh, ...timing, sourceProfile: confirmed, ...override });

test('EU-L04 Table 2 states four hours after continuous UFH cessation, not a minimum to round up', () => {
  assert.equal(confirmed.intervalMinutes, 240);
  for (const [switchTime, expected] of [['11:59', 'BLOCK_AND_CLINICIAN_REVIEW'],
    ['12:00', 'REVIEW_REQUIRED'], ['12:01', 'BLOCK_AND_CLINICIAN_REVIEW']]) {
    const result = assess({ switchTime });
    assert.equal(result.status, expected);
    assert.equal(result.startTime, undefined);
    assert.equal(result.actionable, false);
  }
});

test('EU-L05 Unsupported source, wrong indication or unconfirmed infusion chronology remains held', () => {
  for (const fields of [
    { sourceProfile: null }, { indication: 'DVT' }, { ufhInfusionStopConfirmed: false },
    { lastDoseDate: '2026-10-29' }, { lastDoseTime: '' }, { switchTime: '07:59' }
  ]) assert.equal(assess(fields).status, 'MANUAL_REVIEW_REQUIRED');
  for (const fields of [{ productName: 'Savaysa' }, { productPresentation: '15 mg film-coated tablets' }, { sourceRevisionVerified: false }]) {
    assert.equal(resolveSwitchingSourceProfile({ ...ufh, ...fields }, leaflet).evidenceReady, false);
  }
});

test('EU-L06 Matching interval does not override dose, interaction, or historical VTE lead-in restrictions', () => {
  const ddi = analyzeNoacInteractions({ anticoagulant: 'Edoxaban', regulatoryRegion: 'EU', crcl: 70,
    medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED' });
  const dose = evaluateNoacDoseCandidate({ ...fixture, drug: 'Edoxaban', region: 'EU',
    medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED' });
  const input = { switching: assess(), dose, ddi, target: 'Edoxaban', assessedDrug: 'Edoxaban',
    region: 'EU', sourceProfile: confirmed, currentAnticoagulant: 'UFH', indication: 'NVAF' };
  assert.equal(integrateSwitchingReview(input).status, 'MANUAL_REVIEW_REQUIRED');
  for (const override of [{ ddi: null }, { dose: null }, { dose: { ...dose, candidate: { ...dose.candidate, dose: '30 mg' } } }]) {
    assert.equal(integrateSwitchingReview({ ...input, ...override }).status, 'MANUAL_REVIEW_REQUIRED');
  }
  const overlap = analyzeNoacInteractions({ anticoagulant: 'Edoxaban', regulatoryRegion: 'EU', crcl: 70,
    medications: [oral('heparin')], medicationReconciliationStatus: 'COMPLETE' });
  assert.equal(integrateSwitchingReview({ ...input, ddi: overlap }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
  const vteProfile = resolveSwitchingSourceProfile({ ...ufh, indication: 'DVT' }, leaflet);
  const shortLeadIn = evaluateNoacDoseCandidate({ ...fixture, drug: 'Edoxaban', region: 'EU',
    clinicalInfo: { ...clinical, indication: 'DVT', initialParenteralDays: 4 },
    medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED' });
  assert.equal(shortLeadIn.candidate, null);
  assert.equal(integrateSwitchingReview({ ...input, indication: 'DVT', sourceProfile: vteProfile, dose: shortLeadIn,
    switching: assess({ indication: 'DVT', sourceProfile: vteProfile }) }).status, 'MANUAL_REVIEW_REQUIRED');
});

test('EU-L07 The entered plan is compared with the documented next scheduled dose for four directions', () => {
  for (const currentAnticoagulant of ['Apixaban', 'Dabigatran', 'Rivaroxaban', 'LMWH']) {
    const sourceProfile = resolveSwitchingSourceProfile({ ...ufh, currentAnticoagulant }, leaflet);
    const plan = {
      ...ufh, ...timing, currentAnticoagulant, sourceProfile, confirmedSourceSchedule: true,
      nextDoseDate: timing.switchDate, nextDoseTime: timing.switchTime
    };
    assert.equal(evaluateAnticoagulantSwitch(plan).ruleCode, 'EU_LIXIANA_NEXT_DOSE_MET');
    assert.equal(evaluateAnticoagulantSwitch({ ...plan, switchTime: '12:01' }).status, 'BLOCK_AND_CLINICIAN_REVIEW');
    assert.equal(evaluateAnticoagulantSwitch({ ...plan, confirmedSourceSchedule: false }).status, 'MANUAL_REVIEW_REQUIRED');
  }
});

test('RV-C04 Moderate renal VTE continuation reduction requires a documented prescriber choice in EU or India', () => {
  for (const region of ['EU', 'INDIA', 'USA']) {
    const base = {
      ...fixture, drug: 'Rivaroxaban', region, medications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED',
      clinicalInfo: { ...clinical, indication: 'DVT', treatmentPhase: 'TREATMENT', rivaroxabanTreatmentDay: 22 },
      laboratoryVitals: { ...labs, crcl: 49 },
      additionalSafety: { ...additionalSafety, indiaProduct: { profile: 'RIVAXA', currentLabelAndAuthorizationConfirmed: true } }
    };
    const selected = { ...base, additionalSafety: { ...base.additionalSafety, rivaroxabanRenalContinuationConfirmed: true } };
    assert.equal(evaluateNoacDoseCandidate(base).candidate?.dose, region === 'USA' ? '20 mg' : undefined);
    const candidate = evaluateNoacDoseCandidate(selected).candidate;
    assert.equal(candidate?.dose, region === 'USA' ? '20 mg' : '15 mg');
    if (region !== 'USA') {
      assert.match(candidate.instructions.join(' '), /PK modelling/);
      assert.equal(candidate.frequency, 'Once daily');
    }
    assert.equal(evaluateNoacDoseCandidate({ ...selected, laboratoryVitals: { ...labs, crcl: 29 } }).candidate, null);
  }
});
