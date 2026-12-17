import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeNoacInteractions } from '../src/components/medicationInteractionChecker.js';
import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';

const oral = name => ({ name, route: 'Oral', routeConfirmed: true });
const profile = id => ({ profile: id, currentLabelAndAuthorizationConfirmed: true });
const fdaInhibitors = ['ketoconazole', 'itraconazole', 'ritonavir'];
const region = {
  USA: 'USA', EU: 'EU', INDIA: 'INDIA'
};
const clinicalInput = ({ drug, market, medications, indiaProduct, crcl = 64, indication = 'NVAF', phase, day, weight = 78, safety = {} }) => ({
  region: region[market], drug, apixabanProfile: indiaProduct?.profile, patient: { age: 65, sex: 'male', weight },
  clinicalInfo: {
    indication, activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No',
    treatmentPhase: phase, apixabanTreatmentDay: day, initialParenteralDays: 5, priorVteTreatmentCompleted: 'Yes'
  },
  laboratoryVitals: { crcl, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' },
  medications, medicationReconciliationStatus: 'COMPLETE',
  additionalSafety: {
    indiaProduct, severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
    ...safety
  }
});
const screen = (drug, market, medications, overrides = {}) => analyzeNoacInteractions({
  anticoagulant: drug, regulatoryRegion: region[market], medicationReconciliationStatus: 'COMPLETE', indication: 'NVAF',
  medications, crcl: 64, ...overrides
});

for (const [id, drug, product, medicines] of [
  ['DDI-001', 'apixaban', 'PFIZER_INDIA_PI', ['atenolol','famotidine']],
  ['DDI-002', 'rivaroxaban','RIVAXA',['digoxin','atorvastatin','omeprazole']]
]) {
  test(`${id} named label-studied co-medication is informational only with exact product and oral route`, () => {
    for (const medicine of medicines) {
      const details = { indiaProduct: profile(product) };
      const result = screen(drug, 'INDIA', [oral(medicine)], details);
      assert.equal(result.screeningCompleted, true);
      const alert = result.alerts.find(a => a.code === 'INDIA_LABEL_SCREENED_CO_MEDICINE');
      assert.equal(alert?.severity, 'info');
      assert.ok(alert.evidence.url.startsWith('https://'));
      assert.equal(screen(drug, 'INDIA', [{ name: medicine }], details).screeningCompleted, false);
      assert.ok(!screen(drug, 'INDIA', [oral(medicine)]).alerts.some(a => a.code === 'INDIA_LABEL_SCREENED_CO_MEDICINE'));
    }
  });
}

test('DDI-003 India local systemic dual inhibitor avoidance for both product scopes', () => {
  for (const [drug, product] of [['apixaban', 'PFIZER_INDIA_PI'], ['rivaroxaban', 'RIVAXA']]) {
    for (const name of [...fdaInhibitors, 'voriconazole', 'posaconazole']) {
      const result = screen(drug, 'INDIA', [oral(name)], { indiaProduct: profile(product) });
      assert.ok(result.alerts.some(a => a.code === 'INDIA_LABEL_SYSTEMIC_DUAL_INHIBITOR_AVOID' && a.severity === 'block'));
      const unknownRoute = screen(drug, 'INDIA', [{ name }], { indiaProduct: profile(product) });
      assert.equal(unknownRoute.screeningCompleted, false);
      assert.ok(unknownRoute.alerts.some(a => a.severity === 'high'));
    }
  }
});

test('DDI-004 Abbott Rivaxa erythromycin holds rather than selecting a renal adjustment', () => {
  for (const crcl of [35, 64, null]) {
    const input = clinicalInput({ drug: 'rivaroxaban', market: 'INDIA', medications: [oral('erythromycin')],
      indiaProduct: profile('RIVAXA'), crcl });
    const result = evaluateNoacDoseCandidate(input);
    assert.equal(result.candidate, null);
    assert.ok(result.ruleReview.ddiAlerts.some(a => a.code === 'INDIA_RIVAXA_ERYTHROMYCIN_RENAL_REVIEW'));
  }
});

test('DDI-005 unclassified ingredients and routes do not clear local candidates', () => {
  for (const [drug, id, studied] of [['apixaban','PFIZER_INDIA_PI','famotidine'], ['rivaroxaban','RIVAXA','omeprazole']]) {
    for (const medications of [[oral('unknown product')], [{ name: studied }], [oral(studied), oral('unknown product')]]) {
      const result = evaluateNoacDoseCandidate(clinicalInput({
        drug, market: 'INDIA', medications, indiaProduct: profile(id)
      }));
      assert.equal(result.candidate, null);
      assert.equal(result.ddiScreeningStatus, 'INCOMPLETE');
    }
  }
});

for (const [id, drug, products] of [
  ['DDI-006', 'dabigatran', ['PRADAXA','DABLEXA','AFOGATRAN']],
  ['DDI-007', 'edoxaban', ['SUPEXA_OD']]
]) {
  test(`${id} missing Indian authorization or reconciled label preserves candidate hold`, () => {
    for (const name of products) {
      const result = evaluateNoacDoseCandidate(clinicalInput({
        drug, market: 'INDIA', medications: [oral('dronedarone')], indiaProduct: profile(name),
        safety: { edoxabanPgpProductConfirmed: true, usPradaxaPgpProductConfirmed: true }
      }));
      assert.equal(result.candidate, null);
      assert.ok(result.ruleReview.ddiAlerts.some(a => a.code === 'INDIA_LABEL_CONFIRMATION_REQUIRED'));
    }
  });
}

test('DDI-008 EMA Pradaxa contraindicated strong agents and exact fixed-dose combination', () => {
  for (const medicine of ['ketoconazole','ciclosporin','cyclosporine','itraconazole','dronedarone']) {
    assert.ok(screen('dabigatran','EU',[oral(medicine)]).alerts.some(a => a.labelDisposition === 'CONTRAINDICATED'));
  }
  const combination = {
    name: 'Glecaprevir and pibrentasvir', source: 'RxNorm', ingredientResolutionStatus: 'resolved',
    ingredients: ['glecaprevir', 'pibrentasvir'], route: 'Oral', routeConfirmed: true
  };
  const result = screen('dabigatran','EU',[combination]);
  assert.equal(result.screeningCompleted, true);
  const alerts = result.alerts.filter(a => a.code === 'EU_PRADAXA_FIXED_DOSE_GLECAPREVIR_PIBRENTASVIR');
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].severity, 'block');
  assert.equal(evaluateNoacDoseCandidate(clinicalInput({
    drug: 'dabigatran', market: 'EU', medications: [combination]
  })).candidate, null);
  const incomplete = screen('dabigatran','EU',[{ ...combination, ingredients: ['glecaprevir'] }]);
  assert.equal(incomplete.screeningCompleted, false);
  assert.ok(!incomplete.alerts.some(a => a.labelDisposition === 'CONTRAINDICATED'));
});

test('DDI-009 FDA Eliquis avoidance on an already reduced twice-daily dose', () => {
  for (const name of fdaInhibitors) {
    const context = { anticoagulantDose: '2.5 mg', anticoagulantFrequency: 'Twice daily' };
    const exact = screen('apixaban','USA',[oral(name)],context);
    assert.ok(exact.alerts.some(a => a.labelDisposition === 'AVOID_COMBINATION'));
    assert.ok(!screen('apixaban','USA',[{ name }],context).alerts.some(a => a.labelDisposition === 'AVOID_COMBINATION'));
    const higher = screen('apixaban','USA',[oral(name)],{ ...context, anticoagulantDose: '5 mg' });
    assert.ok(higher.alerts.some(a => a.labelDisposition === 'REVIEW_LABEL_DOSE_REDUCTION'));
  }
});

test('DDI-010 antiplatelet, NSAID and overlap alerts are all retained across the 12 drug-region pairs', () => {
  for (const drug of ['apixaban','rivaroxaban','dabigatran','edoxaban']) {
    for (const market of Object.keys(region)) {
      const indiaProductId = { apixaban: 'PFIZER_INDIA_PI', rivaroxaban: 'RIVAXA' }[drug];
      const result = screen(drug, market, ['aspirin','ibuprofen','warfarin'], {
        indiaProduct: market === 'INDIA' && indiaProductId ? profile(indiaProductId) : null
      });
      for (const code of ['ANTIPLATELET_BLEEDING_RISK','NSAID_BLEEDING_RISK','ANTICOAGULANT_OVERLAP']) {
        const alert = result.alerts.find(a => a.code === code);
        assert.ok(alert && alert.severity !== 'info', `${market} ${drug} ${code}`);
        assert.equal(alert.evidenceRefs.some(e => e.region === market && e.verificationStatus === 'primary_label_checked'),
          market !== 'INDIA' || Boolean(indiaProductId), `${market} ${drug} ${code} regional label provenance`);
      }
    }
  }
});

for (const [id, indication, phase, day, dose] of [
  ['DDI-011', 'NVAF', undefined, undefined, '2.5 mg'],
  ['DDI-016', 'DVT', 'TREATMENT', 7, '5 mg'],
  ['DDI-017', 'DVT', 'TREATMENT', 8, '2.5 mg']
]) {
  test(`${id} FDA Eliquis named inhibitors produce only one adjustment in the exact phase`, () => {
    for (const name of fdaInhibitors) {
      const medications = [oral(name)];
      const input = clinicalInput({ drug: 'apixaban', market: 'USA', medications, indication, phase, day,
        safety: { usApixabanUnadjustedRegimenConfirmed: true, usApixabanContinuationFiveConfirmed: id === 'DDI-017' } });
      const result = evaluateNoacDoseCandidate(input);
      assert.equal(result.candidate?.dose, dose, JSON.stringify(result.flags));
      assert.equal(result.candidate?.frequency, 'Twice daily');
      assert.equal(evaluateNoacDoseCandidate({
        ...input, laboratoryVitals: { ...input.laboratoryVitals, crcl: 30 }
      }).candidate?.dose, dose);
      assert.equal(evaluateNoacDoseCandidate({
        ...input, laboratoryVitals: { ...input.laboratoryVitals, crcl: 29.99 }
      }).candidate, null);
      assert.equal(evaluateNoacDoseCandidate({ ...input, medications: [...medications, oral('aspirin')] }).candidate, null);
      assert.equal(evaluateNoacDoseCandidate({ ...input, medications: [{ name }] }).candidate, null);
      assert.equal(evaluateNoacDoseCandidate({ ...input, additionalSafety: { ...input.additionalSafety, usApixabanUnadjustedRegimenConfirmed: false } }).candidate, null);
      if (id === 'DDI-011') {
        assert.equal(evaluateNoacDoseCandidate({
          ...input, patient: { ...input.patient, age: 80, weight: 60 }
        }).candidate, null);
      }
    }
  });
}

for (const [id, market, indications, medicines] of [
  ['DDI-012', 'EU', ['NVAF','DVT'], ['ciclosporin','cyclosporine','dronedarone','erythromycin','ketoconazole']],
  ['DDI-013', 'USA', ['DVT'], ['verapamil','quinidine']]
]) {
  test(`${id} exact edoxaban inhibitors and renal or weight factors do not stack`, () => {
    for (const indication of indications) for (const name of medicines) {
      const medications = [oral(name)];
      const input = clinicalInput({ drug: 'edoxaban', market, medications, indication, crcl: 50, weight: 60,
        safety: { edoxabanPgpProductConfirmed: true } });
      const result = evaluateNoacDoseCandidate(input);
      assert.equal(result.candidate?.dose, '30 mg', JSON.stringify(result.flags));
      assert.equal(result.candidate?.frequency, 'Once daily');
      assert.equal(evaluateNoacDoseCandidate({ ...input, medications: [{ name }] }).candidate, null);
      assert.equal(evaluateNoacDoseCandidate({ ...input, medications: [...medications, oral('aspirin')] }).candidate, null);
      if (market === 'USA') {
        for (const [days, expected] of [[4, undefined], [10, '30 mg'], [11, undefined]]) {
          assert.equal(evaluateNoacDoseCandidate({
            ...input, clinicalInfo: { ...input.clinicalInfo, initialParenteralDays: days }
          }).candidate?.dose, expected);
        }
      }
    }
  });
}

test('DDI-014 FDA Pradaxa scope preserves unresolved exact 30 boundary', () => {
  for (const name of ['dronedarone','ketoconazole']) {
    for (const [crcl, expected] of [[30, undefined], [30.01, '75 mg'], [50, '75 mg'], [50.01, undefined]]) {
      const result = evaluateNoacDoseCandidate(clinicalInput({
        drug: 'dabigatran', market: 'USA', medications: [oral(name)], crcl,
        safety: { usPradaxaPgpProductConfirmed: true }
      }));
      assert.equal(result.candidate?.dose, expected);
    }
    for (const [medications, safety] of [
      [[{ name }], { usPradaxaPgpProductConfirmed: true }],
      [[oral(name), oral('aspirin')], { usPradaxaPgpProductConfirmed: true }],
      [[oral(name)], { usPradaxaPgpProductConfirmed: false }]
    ]) {
      assert.equal(evaluateNoacDoseCandidate(clinicalInput({
        drug: 'dabigatran', market: 'USA', medications, crcl: 45, safety
      })).candidate, null);
    }
  }
});

test('DDI-015 EMA Pradaxa NVAF verapamil exact adult candidate and renal hold', () => {
  const input = clinicalInput({ drug: 'dabigatran', market: 'EU', medications: [oral('verapamil')], crcl: 50.01,
    safety: { euPradaxaClinicalReviewConfirmed: true, euPradaxaCapsuleStrength: '110 mg' } });
  const result = evaluateNoacDoseCandidate(input);
  assert.equal(result.candidate?.dose, '110 mg', JSON.stringify(result.flags));
  assert.equal(result.candidate?.frequency, 'Twice daily');
  assert.equal(evaluateNoacDoseCandidate({ ...input, patient: { ...input.patient, age: 80 } }).candidate?.dose, '110 mg');
  assert.equal(evaluateNoacDoseCandidate({ ...input, laboratoryVitals: { ...input.laboratoryVitals, crcl: 50 } }).candidate, null);
  assert.equal(evaluateNoacDoseCandidate({ ...input, medications: [{ name: 'verapamil' }] }).candidate, null);
});

// Independent expectations from Lixiana 4.2/4.5 and Savaysa 2.1/7.3.
// All rows require a verified oral exposure and clinician review.
for (const market of ['EU','USA']) for (const indication of market==='EU' ? ['NVAF','DVT','PE'] : ['NVAF']) {
  for (const name of ['verapamil','quinidine','amiodarone']) {
    test('Edoxaban no extra reduction '+[market,indication,name].join(' '),()=>{
      const input = clinicalInput({drug:'edoxaban',market,indication,medications:[oral(name)],
        safety:{edoxabanPgpProductConfirmed:true}});
      if (indication==='PE') Object.assign(input.clinicalInfo,{hestiaInstability:'No',hestiaThrombolysis:'No'});
      for (const [crcl,weight,expected] of [[50.01,60.01,'60 mg'],[50,75,'30 mg'],[50,60,'30 mg'],
        [65,60,market==='EU'?'30 mg':'60 mg'],[14.99,65,null],[null,80,null]]) {
        const result=evaluateNoacDoseCandidate({...input,patient:{...input.patient,weight},laboratoryVitals:{...input.laboratoryVitals,crcl}});
        assert.equal(result.candidate?.dose??null,expected,JSON.stringify(result.flags));
        if (expected) {
          assert.equal(result.candidate.frequency,'Once daily');
          assert.equal(result.candidate.ruleId,'EDOXABAN_'+market+'_PGP_NO_EXTRA_REDUCTION');
        }
      }
      for (const change of [{medications:[{name}]},{medications:[oral(name),oral('aspirin')]},
        {medications:[oral(name),oral('quinidine')]},{medicationReconciliationStatus:'NOT_PERFORMED'},
        {additionalSafety:{...input.additionalSafety,edoxabanPgpProductConfirmed:false}},
        {laboratoryVitals:{...input.laboratoryVitals,activeBleeding:'Yes'}},
        {region:'INDIA'}]) assert.equal(evaluateNoacDoseCandidate({...input,...change}).candidate,null);
    });
  }
}

test('unit-bearing measurements must reproduce the exact unrounded renal estimate before DDI-adjusted dosing',()=>{
  const input=clinicalInput({drug:'edoxaban',market:'EU',indication:'NVAF',medications:[oral('verapamil')],
    safety:{edoxabanPgpProductConfirmed:true}});
  input.patient={age:68,sex:'male',weight:75};
  Object.assign(input.laboratoryVitals,{serumCreatinine:'1.5',serumCreatinineUnit:'µmol/L',serumCreatinineRaw:'132.6',crcl:50});
  assert.equal(evaluateNoacDoseCandidate(input).candidate?.dose,'30 mg');
  for(const fields of [{crcl:50.00001},{crcl:[50]},{serumCreatinineRaw:'88.4'},{serumCreatinineUnit:'mg/L'},{serumCreatinineRaw:undefined}]) {
    const result=evaluateNoacDoseCandidate({...input,laboratoryVitals:{...input.laboratoryVitals,...fields}});
    assert.equal(result.candidate,null);
    assert.ok(result.flags.some(f=>f.code==='RENAL_MEASUREMENT_CONFLICT'));
  }
});

test('EMA Lixiana with verified oral digoxin alone retains standard renal and weight dosing', () => {
  const input = clinicalInput({drug:'edoxaban',market:'EU',indication:'NVAF',medications:[oral('digoxin')],
    safety:{edoxabanPgpProductConfirmed:true}});
  for (const [crcl, weight, expected] of [[64, 78, '60 mg'], [50, 78, '30 mg'], [64, 60, '30 mg']]) {
    const result = evaluateNoacDoseCandidate({...input, patient:{...input.patient, weight},
      laboratoryVitals:{...input.laboratoryVitals, crcl}});
    assert.equal(result.candidate?.dose, expected, JSON.stringify(result.flags));
    assert.equal(result.candidate?.frequency, 'Once daily');
    assert.ok(result.ruleReview.ddiAlerts.some(alert => alert.code === 'LIXIANA_LABEL_STUDIED_CO_MEDICINE' &&
      alert.evidence.verificationStatus === 'primary_label_checked'));
  }
  for (const medications of [[{ name: 'digoxin' }], [oral('digoxin'), oral('dronedarone')], [oral('digoxin'), oral('unknown medicine')]]) {
    assert.equal(evaluateNoacDoseCandidate({...input, medications}).candidate, null);
  }
  assert.ok(!screen('edoxaban','USA',[oral('digoxin')]).alerts.some(alert => alert.code === 'LIXIANA_LABEL_STUDIED_CO_MEDICINE'));
});

test('Pfizer India Eliquis label supports its otherwise eligible dose with verified oral clarithromycin alone', () => {
  const indiaProduct = profile('PFIZER_INDIA_PI');
  const input = clinicalInput({drug: 'apixaban', market: 'INDIA', indication: 'NVAF',
    indiaProduct, medications: [oral('clarithromycin')]});
  const result = evaluateNoacDoseCandidate(input);
  assert.equal(result.candidate?.dose, '5 mg', JSON.stringify(result.flags));
  assert.equal(result.candidate?.frequency, 'Twice daily');
  assert.ok(result.ruleReview.ddiAlerts.some(alert => alert.code === 'APIXABAN_INDIA_CLARITHROMYCIN_LABEL_INSTRUCTION' &&
    alert.evidence.verificationStatus === 'primary_label_checked'));
  for (const medications of [[{ name: 'clarithromycin' }], [oral('clarithromycin'), oral('atenolol')],
    [oral('clarithromycin'), oral('aspirin')]]) {
    assert.equal(evaluateNoacDoseCandidate({ ...input, medications }).candidate, null);
  }
  assert.ok(!screen('apixaban', 'INDIA', [oral('clarithromycin')]).alerts.some(alert =>
    alert.code === 'APIXABAN_INDIA_CLARITHROMYCIN_LABEL_INSTRUCTION'));
});

test('FDA Savaysa DVT/PE description does not list dronedarone as a named Hokusai VTE study modifier', () => {
  const result = screen('edoxaban', 'USA', [oral('dronedarone')], { indication: 'DVT' });
  assert.ok(result.alerts.some(alert => alert.medicine === 'dronedarone'));
  for (const alert of result.alerts) assert.doesNotMatch(alert.explanation, /included verapamil, quinidine, dronedarone/);
});
