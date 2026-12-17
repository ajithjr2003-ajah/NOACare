import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeNoacInteractions } from '../src/components/medicationInteractionChecker.js';
import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';

const structured = (name, ingredients, source = 'RxNorm') => ({
  name, source, ingredients, ingredientResolutionStatus: 'resolved'
});

const screen = (medications, anticoagulant = 'apixaban', regulatoryRegion = 'USA') =>
  analyzeNoacInteractions({
    medications, anticoagulant, regulatoryRegion,
    medicationReconciliationStatus: 'COMPLETE', indication: 'NVAF', crcl: 64
  });

for (const region of ['USA', 'EU', 'INDIA']) {
  for (const drug of ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban']) {
    test(`${region} ${drug} holds a duplicate ingredient in a resolved combination product`, () => {
      const result = screen([structured('Verified combination', ['aspirin', 'dipyridamole']), 'Acetylsalicylic acid'], drug, region);
      assert.equal(result.screeningCompleted, false);
      assert.ok(result.coverageIssues.includes('DUPLICATE_MEDICATION_INGREDIENT'));
      assert.equal(result.alerts.find(alert => alert.code === 'DUPLICATE_MEDICATION_INGREDIENT').evidence.url,
        'https://psnet.ahrq.gov/primer/medication-reconciliation');
      assert.ok(result.alerts.some(alert => alert.code === 'ANTIPLATELET_BLEEDING_RISK'));
    });
  }
}

test('partially malformed structured resolution retains alerts and holds coverage', () => {
  const result = screen([structured('Verified label with incomplete ingredients', ['aspirin', { name: ' ' }])]);
  assert.equal(result.screeningCompleted, false);
  assert.ok(result.coverageIssues.includes('RXNORM_INGREDIENT_UNRESOLVED'));
  assert.ok(result.alerts.some(alert => alert.code === 'ANTIPLATELET_BLEEDING_RISK'));
});

test('non-RxNorm structured entry screens named active ingredients, never the product name alone', () => {
  const result = screen([structured('Manually verified combination', ['aspirin', 'dipyridamole'], 'Manual')]);
  assert.equal(result.screeningCompleted, true);
  assert.deepEqual(result.alerts.filter(alert => alert.code === 'ANTIPLATELET_BLEEDING_RISK').map(alert => alert.medicine),
    ['aspirin', 'dipyridamole']);
  const unresolved = screen([{ name: 'aspirin', ingredients: ['aspirin', 'dipyridamole'], ingredientResolutionStatus: 'pending' }]);
  assert.equal(unresolved.screeningCompleted, false);
  assert.ok(unresolved.coverageIssues.includes('STRUCTURED_INGREDIENT_UNRESOLVED'));
});

test('duplicate informational medicines suppress actual dose candidate', () => {
  const medication = { name: 'famotidine', route: 'Oral', routeConfirmed: true, dose: '20 mg' };
  const review = medications => evaluateNoacDoseCandidate({
    region: 'USA', drug: 'Apixaban', patient: { age: 65, sex: 'male', weight: 78 },
    clinicalInfo: { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' },
    laboratoryVitals: { crcl: 64, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
    medications, medicationReconciliationStatus: 'COMPLETE',
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }
  });
  assert.equal(review([medication]).candidate?.dose, '5 mg');
  const result = review([medication, { ...medication, name: 'FAMOTIDINE' }]);
  assert.equal(result.candidate, null);
  assert.equal(result.ruleReview.ddiScreeningStatus, 'INCOMPLETE');
  assert.ok(result.ruleReview.ddiAlerts.some(alert => alert.code === 'DUPLICATE_MEDICATION_INGREDIENT'));

  const malformed = review([{ ...medication, ingredients: 'famotidine' }]);
  assert.equal(malformed.candidate, null);
  assert.equal(malformed.ruleReview.ddiScreeningStatus, 'INCOMPLETE');
  assert.ok(malformed.ruleReview.ddiAlerts.some(alert => alert.code === 'STRUCTURED_INGREDIENT_UNRESOLVED'));
});

test('repeated canonical ingredient in a single combination record holds screening', () => {
  const result = screen([structured('Duplicated ingredient record', ['aspirin', 'acetylsalicylic acid'])]);
  assert.equal(result.screeningCompleted, false);
  assert.ok(result.coverageIssues.includes('DUPLICATE_MEDICATION_INGREDIENT'));
  assert.ok(result.alerts.some(alert => alert.code === 'ANTIPLATELET_BLEEDING_RISK'));
});

test('malformed ingredient metadata does not fall back to a label-screened display name', () => {
  const manual = { name: 'famotidine', source: 'Manual', route: 'Oral', routeConfirmed: true };
  for (const record of [
    { ...manual, ingredients: 'famotidine' },
    { ...manual, ingredients: {}, ingredientResolutionStatus: 'resolved' },
    { ...manual, ingredients: [], ingredientResolutionStatus: 'unresolved' }
  ]) {
    const result = screen([record]);
    assert.equal(result.screeningCompleted, false);
    assert.ok(result.coverageIssues.includes('STRUCTURED_INGREDIENT_UNRESOLVED'));
  }
  assert.equal(screen([{ ...manual, ingredients: [], ingredientResolutionStatus: '' }]).screeningCompleted, true);
});
