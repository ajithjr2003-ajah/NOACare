import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeNoacInteractions, mergeNoacAlerts } from '../src/components/medicationInteractionChecker.js';
import { getScreenedOralPair, eligibleInteractionModifier } from '../src/components/interactionAdjustmentPolicy.js';
import { isKnownYesNo, yes, no, resolveActiveBleeding } from '../src/components/noacClinicalRuleAdapter.js';
import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';

const oral = (name) => ({ name, route: 'Oral', routeConfirmed: true });
const screen = (drug = 'Apixaban', region = 'USA', medicines = [oral('famotidine')], other = {}) =>
  analyzeNoacInteractions({
    anticoagulant: drug, regulatoryRegion: region, medications: medicines,
    medicationReconciliationStatus: 'COMPLETE', indication: 'NVAF', crcl: 75, ...other
  });
const candidate = (medications, clinicalOverride = {}) => evaluateNoacDoseCandidate({
  region: 'USA', drug: 'Apixaban',
  patient: { age: 65, sex: 'male', weight: 78 },
  clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No', ...clinicalOverride },
  laboratoryVitals: { crcl: 64, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
  medications, medicationReconciliationStatus: 'COMPLETE',
  additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }
});

test('Update11: malformed yes/no safety confirmations never become explicit negative or positive', () => {
  assert.deepEqual(resolveActiveBleeding(['No', 'No']), { active: false, known: true });
  assert.deepEqual(resolveActiveBleeding([false, false]), { active: false, known: true });
  assert.deepEqual(resolveActiveBleeding([['No'], 'No']), { active: false, known: false });
  assert.deepEqual(resolveActiveBleeding([['Yes'], 'No']), { active: false, known: false });
  for (const value of [['No'], ['Yes'], { answer: 'No' }, 0, 1, new String('No'), { toString: () => 'No' }]) {
    assert.equal(isKnownYesNo(value), false);
    assert.equal(yes(value), false);
    assert.equal(no(value), false);
  }
  for (const value of ['No', 'no', false]) assert.equal(no(value), true);
  for (const value of ['Yes', 'yes', true]) assert.equal(yes(value), true);
});

test('Update11: malformed clinical safety data suppresses the final candidate', () => {
  assert.equal(candidate([oral('famotidine')]).candidate?.dose, '5 mg');
  for (const malformed of [['No'], { toString: () => 'No' }, 0]) {
    const result = candidate([oral('famotidine')], { mechanicalValve: malformed });
    assert.equal(result.candidate, null, `Safety status ${String(malformed)} must hold`);
  }
  assert.equal(candidate([oral('famotidine')], { mechanicalValve: 'Yes' }).candidate, null);
});

test('Update11: no array/object coercion in label-studied pair scope', () => {
  assert.ok(getScreenedOralPair('USA_ELIQUIS', 'famotidine', 'Oral', true));
  assert.equal(getScreenedOralPair('USA_ELIQUIS', 'famotidine', ['Oral'], true), null);
  assert.equal(getScreenedOralPair('USA_ELIQUIS', ['famotidine'], 'Oral', true), null);
  assert.equal(getScreenedOralPair('USA_ELIQUIS', 'famotidine', { toString: () => 'oral' }, true), null);
  assert.equal(getScreenedOralPair('USA_ELIQUIS', 'famotidine', 'Oral', 'true'), null);
  assert.equal(getScreenedOralPair('USA_ELIQUIS', 'famotidine', 'Oral', false), null);
});

test('Update11: oral modifier policy excludes malformed scalar and combination entries', () => {
  assert.equal(eligibleInteractionModifier('US_ELIQUIS', [{ ingredients: ['ritonavir'], route: 'Oral', routeConfirmed: true }]), 'ritonavir');
  for (const entry of [
    { ingredients: [['ritonavir']], route: 'Oral', routeConfirmed: true },
    { ingredients: ['ritonavir'], route: ['Oral'], routeConfirmed: true },
    { ingredients: ['ritonavir'], route: { toString: () => 'oral' }, routeConfirmed: true },
    { ingredients: [123], route: 'Oral', routeConfirmed: true },
    { ingredients: ['ritonavir'], route: 'Oral', routeConfirmed: 'true' }
  ]) assert.equal(eligibleInteractionModifier('US_ELIQUIS', [entry]), null);
});

test('Update11: route anomalies hold every NOAC/region pair and retain identifiable bleeding alerts', () => {
  for (const region of ['USA', 'EU', 'INDIA']) {
    for (const drug of ['Apixaban', 'Rivaroxaban', 'Dabigatran', 'Edoxaban']) {
      const result = screen(drug, region, [{ name: 'aspirin', route: ['Oral'], routeConfirmed: true }]);
      assert.equal(result.screeningCompleted, false, `${region} ${drug}`);
      assert.ok(result.coverageIssues.includes('MEDICATION_METADATA_INVALID_TYPE'), `${region} ${drug}`);
      assert.ok(result.alerts.some(a => a.code === 'ANTIPLATELET_BLEEDING_RISK'), `${region} ${drug}`);
    }
  }
});

test('Update11: invalid oral route cannot access FDA or EMA studied drug pair', () => {
  for (const [drug, region, med] of [
    ['Apixaban', 'USA', 'famotidine'],
    ['Rivaroxaban', 'USA', 'ranitidine'],
    ['Rivaroxaban', 'EU', 'omeprazole'],
    ['Dabigatran', 'USA', 'digoxin'],
    ['Dabigatran', 'EU', 'pantoprazole'],
    ['Edoxaban', 'EU', 'digoxin']
  ]) {
    const valid = screen(drug, region, [oral(med)]);
    assert.ok(valid.alerts.some(a => a.code.endsWith('LABEL_STUDIED_CO_MEDICINE')), `${region} ${drug} valid`);
    const bad = screen(drug, region, [{ name: med, route: ['Oral'], routeConfirmed: true }]);
    assert.equal(bad.screeningCompleted, false);
    assert.ok(!bad.alerts.some(a => a.code.endsWith('LABEL_STUDIED_CO_MEDICINE')), `${region} ${drug} malformed`);
  }
});

test('Update11: malformed medication names never establish completed reconciliation', () => {
  for (const record of [
    { name: ['famotidine'], route: 'Oral', routeConfirmed: true },
    { name: { toString: () => 'famotidine' }, route: 'Oral', routeConfirmed: true },
    { genericName: 'aspirin', name: ['aspirin'], route: 'Oral', routeConfirmed: true }
  ]) {
    const result = screen('Apixaban', 'USA', [record]);
    assert.equal(result.screeningCompleted, false);
    assert.ok(result.coverageIssues.includes('MEDICATION_METADATA_INVALID_TYPE'));
  }
  const identified = screen('Apixaban', 'USA', [{ genericName: 'aspirin', name: ['aspirin'], route: 'Oral', routeConfirmed: true }]);
  assert.ok(identified.alerts.some(a => a.code === 'ANTIPLATELET_BLEEDING_RISK'));
});

test('Update11: DDI coverage cannot complete with malformed region or renal values', () => {
  const valid = screen();
  assert.equal(valid.screeningStatus, 'COMPLETED');
  for (const crcl of [['75'], { valueOf: () => 75 }, '0x4b', '7.5e1', false, '', 0, -1, Number.POSITIVE_INFINITY]) {
    const result = screen('Apixaban', 'USA', [oral('famotidine')], { crcl });
    assert.equal(result.screeningStatus, 'INCOMPLETE', `CrCl ${String(crcl)}`);
    assert.ok(result.coverageIssues.includes('CRCL_MISSING_OR_INVALID'));
  }
  for (const region of [['USA'], { toString: () => 'USA' }, null, 'UNKNOWN']) {
    const result = screen('Apixaban', region);
    assert.equal(result.screeningStatus, 'INCOMPLETE');
    assert.equal(result.regulatoryRegion, 'UNSPECIFIED');
    assert.ok(result.coverageIssues.includes('REGION_NOT_SELECTED'));
  }
  assert.equal(screen(['Apixaban']).screeningStatus, 'NOT_RUN');
});

test('Update11: malformed entered Eliquis dose/frequency never personalises FDA inhibitor instructions', () => {
  const exposure = [{ name: 'ketoconazole', route: 'Oral', routeConfirmed: true }];
  const context = { anticoagulantDose: '5 mg', anticoagulantFrequency: 'Twice daily' };
  const valid = screen('Apixaban', 'USA', exposure, context);
  assert.ok(valid.alerts.some(a => a.labelDisposition === 'REVIEW_LABEL_DOSE_REDUCTION'));
  for (const changed of [
    { anticoagulantDose: ['5 mg'] }, { anticoagulantFrequency: ['BID'] },
    { anticoagulantDose: { toString: () => '5 mg' } },
    { anticoagulantFrequency: { toString: () => 'BID' } }
  ]) {
    const result = screen('Apixaban', 'USA', exposure, { ...context, ...changed });
    assert.ok(!result.alerts.some(a => a.labelDisposition === 'REVIEW_LABEL_DOSE_REDUCTION'));
    assert.ok(result.alerts.some(a => ['high', 'block', 'warning'].includes(a.severity)));
  }
});

test('Update11: merged DDI display retains conservative review for informational input', () => {
  const result = mergeNoacAlerts([{ severity: 'info', title: 'Studied pair', medicine: 'famotidine', code: 'LABEL' }]);
  assert.equal(result[0].severity, 'review');
  assert.equal(result[0].clinicalSeverity, 'INFO');
});

test('Update11: final dose engine rejects coerced oral route on otherwise valid US NVAF inputs', () => {
  const valid = candidate([oral('famotidine')]);
  assert.equal(valid.candidate?.dose, '5 mg');
  for (const route of [['Oral'], { toString: () => 'Oral' }, 123]) {
    const result = candidate([{ name: 'famotidine', route, routeConfirmed: true }]);
    assert.equal(result.candidate, null);
    assert.equal(result.ruleReview.ddiScreeningStatus, 'INCOMPLETE');
    assert.ok(result.ruleReview.ddiAlerts.some(alert => alert.code === 'MEDICATION_METADATA_INVALID_TYPE'));
  }
});

test('Update11: malformed prescribing region cannot produce a dose in integrated candidate engine', () => {
  const base = {
    region: ['USA'], drug: 'Apixaban',
    patient: { age: 65, sex: 'male', weight: 78 },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' },
    laboratoryVitals: { crcl: 64, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
    medications: [oral('famotidine')], medicationReconciliationStatus: 'COMPLETE',
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }
  };
  for (const region of [['USA'], { toString: () => 'USA' }]) {
    const result = evaluateNoacDoseCandidate({ ...base, region });
    assert.equal(result.candidate, null);
    assert.ok(result.ruleReview.flags.some(flag => flag.code === 'REGION_NOT_CONFIGURED' || flag.code === 'DDI_SCREENING_INCOMPLETE'));
  }
});
