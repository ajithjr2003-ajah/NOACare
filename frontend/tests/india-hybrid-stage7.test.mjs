import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HYBRID_ENGINE_VERSION,
  MISSING_EVIDENCE_REQUESTS,
  evaluateIncomingEvidenceDocument,
} from '../src/clinicalRules/indiaHybridEvidenceRegistry.mjs';
import {
  INDIA_BRAND_REGISTRY,
  INDIA_HISTORICAL_BRAND_DOCUMENT_REFERENCES,
  getSelectableIndiaBrandRegistry,
  findBrandEntryByAlias,
  findHistoricalBrandDocumentReference,
} from '../src/clinicalRules/indiaBrandRegistry.mjs';
import {
  indiaDocumentaryOptions,
  indiaDocumentaryProduct,
  indiaProductSelectionIssue,
} from '../src/components/indiaProductSelection.mjs';
import { evaluateAllIndiaHybridNoacs } from '../src/components/indiaHybridAdaptiveEngine.mjs';
import { normalizeIndiaHybridDdi, DDI_CLASSIFICATIONS, getIndiaDdiCatalogSummary } from '../src/components/indiaHybridDdiRegistry.mjs';
import { evaluateIndiaHybridSwitching } from '../src/components/indiaHybridSwitching.mjs';
import { validateSingleCardConsistency } from '../src/components/indiaClinicalConsistencyValidator.mjs';

function cleanBase(overrides = {}) {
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
    laboratoryVitals: { serumCreatinine: '1.0', crcl: 76.2, activeBleeding: 'No' },
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    additionalSafety: { severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' },
    ...overrides,
  };
}

test('Stage 7 Sanoxaban removal from selectable brands/UI while preserving historical records & references', () => {
  assert.ok(INDIA_BRAND_REGISTRY.length >= 16);
  assert.equal(INDIA_BRAND_REGISTRY.some((b) => /sanoxaban/i.test(b.brandName)), false);
  assert.equal(getSelectableIndiaBrandRegistry().some((b) => /sanoxaban/i.test(b.brandName)), false);
  assert.equal(findBrandEntryByAlias('Sanoxaban'), null);
  assert.equal(findBrandEntryByAlias('Abaxis')?.ingredientKey, 'apixaban');
  assert.equal(findBrandEntryByAlias('Dabigza')?.ingredientKey, 'dabigatran');

  // Selectable Apixaban documentary dropdown excludes Sanoxaban
  assert.equal(indiaDocumentaryOptions('Apixaban').some((o) => o.mode === 'sanoxaban'), false);

  // Historical assessment & documentary references remain intact and isolated
  assert.equal(INDIA_HISTORICAL_BRAND_DOCUMENT_REFERENCES.some((b) => b.brandName === 'Sanoxaban'), true);
  assert.equal(findHistoricalBrandDocumentReference('Sanoxaban')?.applicableProfile, 'SANOXABAN_DOCUMENT_ONLY');
  assert.equal(indiaDocumentaryProduct('sanoxaban', 'Apixaban')?.profile, 'SANOXABAN_DOCUMENT_ONLY');
  assert.equal(indiaProductSelectionIssue({ indiaPackMode: 'sanoxaban', noacUnderAssessment: 'Apixaban', confirmedIndiaProfile: null }), null);
});

test('Stage 7 Discrepancy Fixes: premature Extended VTE (<6m) blocked, missing hepatic status flagged, Indian antiplatelet brands caught', () => {
  // 1. Premature EXTENDED VTE (<6 months) must NOT emit autonomous 2.5 mg BID Apixaban or 10 mg OD Rivaroxaban
  const prematureExt = evaluateAllIndiaHybridNoacs(cleanBase({
    clinicalInfo: {
      indication: 'EXTENDED_VTE',
      treatmentStatus: 'On treatment',
      treatmentPhase: 'EXTENDED',
      priorVteTreatmentCompleted: 'No',
      completedTreatmentMonths: '4',
      extendedVteRecurrenceRisk: 'STANDARD',
      currentAnticoagulant: 'None',
      activeMajorBleeding: 'No',
      majorBleedingLesion: 'No',
      mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No',
      antiphospholipidSyndrome: 'No',
      pregnancy: 'No',
    },
  }));
  const apiPrem = prematureExt.cards.find((c) => c.drug === 'Apixaban');
  const rivPrem = prematureExt.cards.find((c) => c.drug === 'Rivaroxaban');
  assert.equal(apiPrem.status, 'CONDITIONAL_DOSING');
  assert.equal(apiPrem.dose, null);
  assert.equal(rivPrem.status, 'CONDITIONAL_DOSING');
  assert.equal(rivPrem.dose, null);

  // 2. Completely omitted liverStatus / hepaticCoagulopathy must NEVER be assumed normal
  const missingHep = evaluateAllIndiaHybridNoacs(cleanBase({
    patient: { age: 66, sex: 'male', height: 170, weight: 74, creatinine: '1.0' },
    additionalSafety: { severeHypersensitivity: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' },
  }));
  assert.ok(missingHep.safetyMissing.some((m) => m.includes('Hepatic status')));
  assert.ok(missingHep.adaptiveQuestionnaire.questions.some((q) => q.id === 'Q_HEPATIC_CHILDPUGH'));
  assert.equal(missingHep.cards.find((c) => c.drug === 'Apixaban').status, 'CONDITIONAL_DOSING');

  // 3. Brand antiplatelet Ecosprin (Aspirin) triggers CONCOMITANT_ANTIPLATELET population flag
  const ecoOut = evaluateAllIndiaHybridNoacs(cleanBase({
    medications: [{ name: 'Ecosprin', route: 'Oral', ingredientResolutionStatus: 'resolved' }],
    medicationReconciliationStatus: 'COMPLETE',
  }));
  assert.ok(ecoOut.specialPopulations.activeFlags.some((f) => f.population === 'CONCOMITANT_ANTIPLATELET_THERAPY' || f.population === 'CONCOMITANT_ANTIPLATELET'));
});

test('Stage 7 Multidrug DDI Intelligence: concurrent DOAC duplication, duplicate NSAIDs, DAPT+NSAID & scoped safe wording', () => {
  const summary = getIndiaDdiCatalogSummary();
  assert.ok(summary.curatedInteractingCount >= 72);
  assert.equal(summary.scopedNoKnownInteractionCount, 24);
  assert.equal(summary.compoundAnalysisSupported, true);

  // Scoped "no known significant interaction" omits blanket safe claim
  const metOut = normalizeIndiaHybridDdi({
    ingredient: 'Apixaban',
    medications: [{ name: 'Metformin', route: 'Oral', ingredientResolutionStatus: 'resolved' }],
    medicationReconciliationStatus: 'COMPLETE',
  });
  assert.equal(metOut.entries[0].classification, DDI_CLASSIFICATIONS.NO_SIGNIFICANT_INTERACTION_IDENTIFIED);
  assert.match(metOut.entries[0].reason, /absence of interaction does not imply blanket safety/i);

  // Duplicate NSAIDs escalate to AVOID_OR_NOT_RECOMMENDED
  const dupNsaid = normalizeIndiaHybridDdi({
    ingredient: 'Rivaroxaban',
    medications: [
      { name: 'Brufen', route: 'Oral', ingredientResolutionStatus: 'resolved' },
      { name: 'Voveran', route: 'Oral', ingredientResolutionStatus: 'resolved' },
    ],
    medicationReconciliationStatus: 'COMPLETE',
  });
  assert.equal(dupNsaid.highestSeverity, DDI_CLASSIFICATIONS.AVOID_OR_NOT_RECOMMENDED);
  assert.ok(dupNsaid.compoundAnalysis.duplications.length >= 1);

  // Concurrent DOAC (Eliquis entered while evaluating Rivaroxaban) is CONTRAINDICATED
  const doacDup = normalizeIndiaHybridDdi({
    ingredient: 'Rivaroxaban',
    medications: [{ name: 'Eliquis', route: 'Oral', ingredientResolutionStatus: 'resolved' }],
    medicationReconciliationStatus: 'COMPLETE',
  });
  assert.equal(doacDup.highestSeverity, DDI_CLASSIFICATIONS.CONTRAINDICATED);

  // Multiple PK inhibitors (diltiazem + erythromycin) generate pkStacks alert without guessing fractional dose math
  const multiPk = normalizeIndiaHybridDdi({
    ingredient: 'Apixaban',
    medications: [
      { name: 'Diltiazem', route: 'Oral', ingredientResolutionStatus: 'resolved' },
      { name: 'Erythromycin', route: 'Oral', ingredientResolutionStatus: 'resolved' },
    ],
    medicationReconciliationStatus: 'COMPLETE',
  });
  assert.equal(multiPk.highestSeverity, DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
  assert.ok(multiPk.compoundAnalysis.pkStacks.length >= 1);
});

test('Stage 7 Renal Lab Conflict, IBW/AdjBW Methodology, Validator Guard & Switching INR Gates', () => {
  // Conflicting calculated CG CrCl (38.6) vs reported CrCl (72) crosses dosing threshold -> held safely
  const conflictOut = evaluateAllIndiaHybridNoacs(cleanBase({
    patient: { age: 78, sex: 'female', height: 158, weight: 58, creatinine: '1.1', liverStatus: 'Normal' },
    laboratoryVitals: { serumCreatinine: '1.1', crcl: 72, activeBleeding: 'No' },
  }));
  assert.equal(conflictOut.normalizedUnits.crclLabConflict.conflictDetected, true);
  assert.ok(conflictOut.adaptiveQuestionnaire.questions.some((q) => q.id === 'Q_RENAL_LAB_CONFLICT'));
  assert.equal(conflictOut.cards.find((c) => c.drug === 'Apixaban').status, 'CONDITIONAL_DOSING');
  assert.equal(conflictOut.cards.find((c) => c.drug === 'Apixaban').dose, null);

  // Renal AdjBW metrics reported cleanly for obesity >120 kg
  const obeseOut = evaluateAllIndiaHybridNoacs(cleanBase({
    patient: { age: 60, sex: 'male', height: 170, weight: 135, creatinine: '1.1', liverStatus: 'Normal' },
    laboratoryVitals: { serumCreatinine: '1.1', activeBleeding: 'No' },
  }));
  assert.ok(obeseOut.normalizedUnits.renalWeightMetrics.idealBodyWeightKg > 60);
  assert.ok(obeseOut.normalizedUnits.renalWeightMetrics.adjustedBodyWeightKg < 135);
  assert.ok(obeseOut.specialPopulations.evaluatedCount >= 15);

  // Switching INR threshold evaluation & Dabigatran VTE lead-in check
  const highInrSwitch = evaluateIndiaHybridSwitching({
    ingredient: 'apixaban',
    currentAnticoagulant: 'Warfarin',
    isSwitching: 'Yes',
    crcl: 70,
    indication: 'NVAF',
    inr: '2.7',
    lastDoseDate: '2026-12-18',
    lastDoseTime: '08:00',
  });
  assert.equal(highInrSwitch.inrCheckStatus, 'HOLD_WAIT_INR_ABOVE_THRESHOLD');
  assert.equal(highInrSwitch.status, 'HOLD_WAIT_INR_ABOVE_THRESHOLD');

  const dabSwitchNoLead = evaluateIndiaHybridSwitching({
    ingredient: 'dabigatran',
    currentAnticoagulant: 'Warfarin',
    isSwitching: 'Yes',
    crcl: 42,
    indication: 'DVT',
    inr: '1.7',
    initialParenteralDays: 2,
    lastDoseDate: '2026-12-18',
    lastDoseTime: '08:00',
  });
  assert.ok(dabSwitchNoLead.requiredChecks.some((c) => c.includes('>=5 days')));

  // Validator rejects renalCautionConfirmed override below CrCl 15
  const validApi = evaluateAllIndiaHybridNoacs(cleanBase()).cards.find((c) => c.drug === 'Apixaban');
  const illegalRenalOverride = validateSingleCardConsistency(validApi, {
    indication: 'NVAF',
    activeBleeding: false,
    crcl: 14.5,
    renalCautionConfirmed: true,
  });
  assert.ok(illegalRenalOverride.violations.includes('RENAL_CAUTION_CANNOT_OVERRIDE_CONTRAINDICATION'));
});

test('Stage 7 Evidence Maintenance Workflow keeps new manufacturer documents unactivated until clinical review', () => {
  assert.equal(HYBRID_ENGINE_VERSION, '2.4.0-india-hybrid-stage7');
  assert.equal(MISSING_EVIDENCE_REQUESTS.length, 3);

  const impact = evaluateIncomingEvidenceDocument({
    documentId: 'SUPEXA_OD_CONTROLLED_PI_2027',
    ingredient: 'Edoxaban',
    region: 'INDIA',
    applicableProductProfile: 'SUPEXA_OD_INDIA_PI',
    sha256: 'a'.repeat(64),
    previousSha256: 'b'.repeat(64),
    previousRevision: '2025-02-20',
    newRevision: '2026-12-20',
    provenanceVerified: true,
    newContraindications: ['Clarified 15 mg monotherapy limit'],
    changedThresholds: ['Age >=80 yr reconciliation'],
  });
  assert.equal(impact.checksumValid, true);
  assert.equal(impact.shaChanged, true);
  assert.equal(impact.autoActivated, false);
  assert.equal(impact.requiresClinicalApprovalBeforeActivation, true);
  assert.ok(impact.affectedRuleIds.includes('IN_HYB_EDO_CD_15A'));
});

test('switching refuses malformed INR, renal values, lead-in and last-dose timestamps',()=>{
 const base={ingredient:'apixaban',currentAnticoagulant:'Warfarin',isSwitching:'Yes',indication:'NVAF',crcl:70,inr:'1.8',lastDoseDate:'2026-12-18',lastDoseTime:'08:00'};
 assert.equal(evaluateIndiaHybridSwitching(base).inrCheckStatus,'INR_ELIGIBLE');
 for(const inr of [0,-1,false,true,[],[1.8],' ','0x1',NaN,Infinity]){
  const r=evaluateIndiaHybridSwitching({...base,inr});assert.equal(r.inrCheckStatus,'INR_MISSING');assert.equal(r.status,'INPUT_REVIEW_REQUIRED');
 }
 for(const crcl of [null,0,-10,false,true,[],[70],' ','0x46',NaN,Infinity]){
  const r=evaluateIndiaHybridSwitching({...base,ingredient:'dabigatran',crcl});assert.equal(r.renalTierApplied,'UNKNOWN_CRCL_REVIEW');assert.ok(r.requiredChecks.some(c=>c.includes('CrCl')));
 }
 for(const initialParenteralDays of [[5],true,'0x5',5.5,-5,' ',NaN,Infinity]){
  const r=evaluateIndiaHybridSwitching({...base,ingredient:'dabigatran',indication:'DVT',initialParenteralDays});assert.ok(r.requiredChecks.some(c=>c.includes('>=5 days')));
 }
 for(const [lastDoseDate,lastDoseTime] of [['2026-02-30','08:00'],['2026-12-18','24:00'],['2026-12-18',''],['invalid','08:00']]){
  const r=evaluateIndiaHybridSwitching({...base,lastDoseDate,lastDoseTime});assert.equal(r.lastDoseRecorded,false);
 }
 const r=evaluateIndiaHybridSwitching({...base,ingredient:'warfarin',currentAnticoagulant:'dabigatran',crcl:50});
 assert.equal(r.renalTierApplied,'CRCL_50_SOURCE_CONFLICT');assert.ok(r.requiredChecks.some(c=>c.includes('bands')));
});

test('hybrid cards cannot release a numerical dose from a stale structured Child–Pugh record',()=>{
 const b=cleanBase(),laboratoryVitals={...b.laboratoryVitals,liverDisease:'No',cirrhosis:'No',bilirubin:2.5,albumin:2.5,inr:2.5,ascites:'No',encephalopathy:'No',childPugh:{complete:true,total:5,category:'A'}};
 const r=evaluateAllIndiaHybridNoacs({...b,laboratoryVitals});
 assert.equal(r.cards.length,4);
 assert.ok(r.universalBlocks.some(b=>b.code==='CHILD_PUGH_RECORD_CONFLICT'&&b.reviewOnly===true));
 for(const c of r.cards){assert.equal(c.dose,null);assert.equal(c.frequency,null);assert.equal(c.status,'CONDITIONAL_DOSING');assert.deepEqual(c.conditionalRegimens,[]);}
});

test('hybrid: full UI dialysis modalities, unknown context and versioned clearance conflicts cannot release a dose or conditional numerical option',()=>{
 const b=cleanBase(),l={...b.laboratoryVitals,renalReplacementStatus:'NONE',renalFunctionStability:'STABLE'};
 for(const patch of [
  {renalReplacementStatus:'INTERMITTENT_HEMODIALYSIS'},{renalReplacementStatus:'PERITONEAL_DIALYSIS'},{renalReplacementStatus:'CONTINUOUS_RENAL_REPLACEMENT'},
  {onDialysis:'Yes'},{renalReplacementStatus:'UNKNOWN'},{renalFunctionStability:'UNKNOWN'},
  {serumCreatinineRaw:'1.0',serumCreatinineUnit:'invalid'},{serumCreatinineRaw:'1.0',serumCreatinineUnit:'mg/dL',crcl:76.21}
 ]){
  const r=evaluateAllIndiaHybridNoacs({...b,laboratoryVitals:{...l,...patch}});
  for(const c of r.cards){assert.equal(c.dose,null,JSON.stringify([patch,c.drug,c.status]));assert.equal(c.frequency,null);assert.deepEqual(c.conditionalRegimens,[]);}
 }
});

test('four-drug DDI reconciles combination constituents, malformed lists and unverifiable local exposure',()=>{
 for(const ingredient of ['Apixaban','Rivaroxaban','Dabigatran','Edoxaban']){
  const ddi=(medications,medicationReconciliationStatus='COMPLETE')=>normalizeIndiaHybridDdi({ingredient,medications,medicationReconciliationStatus,crcl:65});
  for(const [meds,status] of [[[],'COMPLETE'],[['metformin'],'EMPTY_CONFIRMED'],[null,'EMPTY_CONFIRMED'],[[''],'COMPLETE'],[[{name:'Metformin',source:'RxNorm',rxnormId:'1',ingredientResolutionStatus:'resolved'}],'COMPLETE']]){
   const r=ddi(meds,status);assert.ok(r.recordIntegrityIssues.length);assert.notEqual(r.highestSeverity,'NO_SIGNIFICANT_INTERACTION_IDENTIFIED');
  }
  const combination=ddi([{name:'Combination',source:'RxNorm',rxnormId:'2',ingredientResolutionStatus:'resolved',ingredients:[{name:'Metformin'},{name:'Rifampicin'}],route:'Oral',routeConfirmed:true}]);
  assert.equal(combination.entries.length,2);assert.ok(combination.entries.some(e=>e.normalizedIngredient==='rifampicin'));assert.equal(combination.highestSeverity,'AVOID_OR_NOT_RECOMMENDED');
  const ambiguous=ddi([{name:'Ketoconazole',route:'Topical',routeConfirmed:false}]);
  assert.ok(ambiguous.recordIntegrityIssues.length);assert.notEqual(ambiguous.entries[0].classification,'MONITORING_REQUIRED');
  const confirmed=ddi([{name:'Ketoconazole',route:'Topical',routeConfirmed:true}]);assert.equal(confirmed.entries[0].localExposureConfirmed,true);
  assert.equal(ddi(['valproate']).highestSeverity,'CLINICAL_REVIEW_REQUIRED');
 }
});
test('hybrid dose/frequency remains unset for every unresolved medication or switch record',()=>{
 const b=cleanBase();
 for(const patch of [
  {medications:[],medicationReconciliationStatus:'COMPLETE'},
  {medications:['metformin'],medicationReconciliationStatus:'EMPTY_CONFIRMED'},
  {medications:null,medicationReconciliationStatus:'EMPTY_CONFIRMED'},
  {medications:['unlisted herbal product'],medicationReconciliationStatus:'COMPLETE'},
  {medications:[{name:'Ketoconazole',route:'Topical'}],medicationReconciliationStatus:'COMPLETE'},
  {isSwitching:'Yes',clinicalInfo:{...b.clinicalInfo,currentAnticoagulant:'None'}},
  {isSwitching:'Yes',clinicalInfo:{...b.clinicalInfo,currentAnticoagulant:'Unknown'}}
 ]){
  const r=evaluateAllIndiaHybridNoacs({...b,...patch});
  for(const c of r.cards){assert.equal(c.dose,null,JSON.stringify([patch,c.drug]));assert.equal(c.frequency,null);assert.deepEqual(c.conditionalRegimens,[]);if(patch.isSwitching)assert.equal(c.switchingSummary.status,'SWITCH_SOURCE_REVIEW_REQUIRED');}
 }
});

test('hybrid rejects discordant recorded anticoagulant source or switch intent across all four cards',()=>{
 const b=cleanBase(),clinicalInfo={...b.clinicalInfo,currentAnticoagulant:'Warfarin',treatmentStatus:'Switching anticoagulant'};
 for(const patch of [{isSwitching:'Yes',currentAnticoagulant:'Apixaban'},{isSwitching:'Yes',currentAnticoagulant:'None'},{isSwitching:'No',currentAnticoagulant:'Warfarin'}]){
  const r=evaluateAllIndiaHybridNoacs({...b,clinicalInfo,...patch});
  for(const card of r.cards){assert.equal(card.switchingSummary.status,'SWITCH_SOURCE_REVIEW_REQUIRED');assert.equal(card.dose,null);assert.equal(card.frequency,null);assert.deepEqual(card.conditionalRegimens,[]);}
 }
 const same=evaluateIndiaHybridSwitching({ingredient:'Apixaban',currentAnticoagulant:'Coumadin',recordedSourceAnticoagulant:'Warfarin',isSwitching:'Yes',switchRequestedByHistory:true});
 assert.notEqual(same.status,'SWITCH_SOURCE_REVIEW_REQUIRED');
});
