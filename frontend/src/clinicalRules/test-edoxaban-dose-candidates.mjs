import assert from 'node:assert/strict';
import { generateEdoxabanDoseCandidate as generate } from './edoxabanDoseCandidateEngine.js';

const safe = {
  age: 68, region: 'USA', indication: 'NVAF', crcl: 75, weight: 78,
  concomitantMedications: ['metformin'],
  medicationReconciliationStatus: 'COMPLETE', ddiScreeningCompleted: true,
  activeBleeding: false, mechanicalHeartValve: false,
  moderateSevereMitralStenosis: false, triplePositiveAPS: false,
  pregnant: false, breastfeeding: false, hepaticCoagulopathy: false,
  severeHypersensitivity: false, liverDisease: false, cirrhosis: false
};
const dose = r => r.candidate?.doseMg ?? null;
const codes = r => r.flags.map(f => f.code);
let count = 0;
const check = (name, fn) => { fn(); count++; console.log(`PASS ${name}`); };

check('US NVAF CrCl 51-95 produces 60 mg once daily', () => {
  const r = generate(safe);
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 60);
  assert.equal(r.candidate.frequency, 'Once daily');
  assert.equal(r.actionable, false); assert.equal(r.requiresClinicianReview, true);
});
check('US NVAF CrCl 15-50 produces 30 mg', () => {
  const r = generate({ ...safe, crcl: 45 });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 30);
  assert.ok(r.candidate.reductionReasons.includes('CRCL_15_TO_50'));
});
check('US NVAF CrCl above 95 is blocked', () => {
  const r = generate({ ...safe, crcl: 96 });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('US_NVAF_CRCL_ABOVE_95'));
});
check('US NVAF P-gp inhibitor does not trigger VTE dose reduction', () => {
  const r = generate({ ...safe, concomitantMedications: ['verapamil'] });
  assert.equal(dose(r), 60);
  assert.ok(codes(r).includes('US_NVAF_PGP_NO_LABEL_DOSE_REDUCTION'));
});
check('US VTE requires completed parenteral lead-in', () => {
  const r = generate({ ...safe, indication: 'DVT', parenteralLeadInCompleted: false, parenteralLeadInDays: 6 });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('PARENTERAL_LEAD_IN_NOT_CONFIRMED'));
});
check('US VTE accepts 5-10 day lead-in and produces 60 mg when no reduction applies', () => {
  const r = generate({ ...safe, indication: 'PE', parenteralLeadInCompleted: true, parenteralLeadInDays: 7 });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 60);
});
check('US VTE CrCl 15-50 reduces to 30 mg', () => {
  const r = generate({ ...safe, indication: 'DVT', crcl: 40, parenteralLeadInCompleted: true, parenteralLeadInDays: 6 });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 30);
});
check('US VTE weight <=60 kg reduces to 30 mg', () => {
  const r = generate({ ...safe, indication: 'PE', weight: 58, parenteralLeadInCompleted: true, parenteralLeadInDays: 6 });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 30);
});
check('US VTE supplied label-study P-gp agent reduces to 30 mg', () => {
  const r = generate({ ...safe, indication: 'DVT', concomitantMedications: ['verapamil'], parenteralLeadInCompleted: true, parenteralLeadInDays: 6 });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 30);
});
check('US VTE lead-in below 5 days is held for review', () => {
  const r = generate({ ...safe, indication: 'DVT', parenteralLeadInCompleted: true, parenteralLeadInDays: 4 });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('US_PARENTERAL_LEAD_IN_OUTSIDE_LABEL_WINDOW'));
});
check('EU NVAF standard dose is 60 mg', () => {
  const r = generate({ ...safe, region: 'EU' });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 60);
});
check('EU renal criterion reduces to 30 mg', () => {
  const r = generate({ ...safe, region: 'EU', crcl: 50 });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 30);
});
check('EU weight criterion reduces to 30 mg', () => {
  const r = generate({ ...safe, region: 'EU', weight: 60 });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 30);
});
check('EU listed P-gp inhibitor reduces to 30 mg', () => {
  const r = generate({ ...safe, region: 'EU', concomitantMedications: ['dronedarone'] });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 30);
});
check('EU DVT requires at least 5 days parenteral lead-in', () => {
  const r = generate({ ...safe, region: 'EU', indication: 'DVT', parenteralLeadInCompleted: true, parenteralLeadInDays: 4 });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('EU_PARENTERAL_LEAD_IN_BELOW_5_DAYS'));
});
check('EU DVT after 5 days lead-in can generate candidate', () => {
  const r = generate({ ...safe, region: 'EU', indication: 'DVT', parenteralLeadInCompleted: true, parenteralLeadInDays: 5 });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 60);
});
check('India remains manual review', () => {
  const r = generate({ ...safe, region: 'India' });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('INDIA_EDOXABAN_PI_NOT_VERIFIED'));
});
check('LVT remains specialist review', () => {
  const r = generate({ ...safe, indication: 'LVT' });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('LVT_SPECIALIST_REVIEW'));
});
check('CrCl below 15 blocks candidate', () => {
  const r = generate({ ...safe, crcl: 14 });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('CRCL_BELOW_15'));
});
check('Missing explicit safety answer suppresses candidate', () => {
  const { activeBleeding, ...missing } = safe;
  const r = generate(missing);
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).some(c => c.startsWith('SAFETY_STATUS_UNKNOWN_')));
});
check('Unknown P-gp inhibitor status suppresses candidate', () => {
  const r = generate({ ...safe, indication: 'DVT', parenteralLeadInCompleted: true, parenteralLeadInDays: 6, unclassifiedPgpInhibitorPresent: true });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('UNCLASSIFIED_PGP_INHIBITOR'));
});
check('US candidate carries exact uploaded source revision metadata', () => {
  const r = generate(safe);
  assert.equal(r.candidate.source.document, 'Uploaded SAVAYSA US Prescribing Information');
  assert.equal(r.candidate.source.revision, 'Revised 10/2023 (uploaded copy)');
  assert.equal(r.sourceSet.version, 'Revised 10/2023 (uploaded copy)');
});
check('EU candidate carries current SmPC verification warning', () => {
  const r = generate({ ...safe, region: 'EU' });
  assert.equal(r.candidate.source.currencyStatus, 'CURRENT_EMA_REVISION_CHECK_REQUIRED');
});
check('Rifampin/rifampicin suppresses routine candidate', () => {
  const r = generate({ ...safe, concomitantMedications: ['rifampicin'] });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('RIFAMPIN_CONCOMITANT_USE'));
});
check('High bleeding-risk co-medication requires interaction review', () => {
  const r = generate({ ...safe, concomitantMedications: ['aspirin'] });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('BLEEDING_RISK_CONCOMITANT_MEDICATION'));
});
check('Candidate is suppressed when DDI screen is incomplete', () => {
  const r = generate({ ...safe, ddiScreeningCompleted: false });
  assert.equal(r.candidateGenerated, false); assert.ok(codes(r).includes('DDI_SCREENING_NOT_CONFIRMED'));
});
check('Explicit EMPTY_CONFIRMED medication reconciliation is accepted', () => {
  const r = generate({ ...safe, concomitantMedications: [], medicationReconciliationStatus: 'EMPTY_CONFIRMED' });
  assert.equal(r.candidateGenerated, true); assert.equal(dose(r), 60);
});
console.log(`PASS Phase 9I edoxaban candidate tests: ${count} scenarios`);

check('Contradictory empty list status, blank entries and unidentified objects suppress edoxaban', () => {
  for (const [concomitantMedications, medicationReconciliationStatus, code] of [
    [['verapamil'], 'EMPTY_CONFIRMED', 'MEDICATION_RECONCILIATION_UNCONFIRMED'],
    [['metformin', ' '], 'COMPLETE', 'MEDICATION_INGREDIENT_UNRESOLVED'],
    [[{}], 'COMPLETE', 'MEDICATION_INGREDIENT_UNRESOLVED']
  ]) {
    const result = generate({ ...safe, concomitantMedications, medicationReconciliationStatus });
    assert.equal(result.candidate, null);
    assert.ok(codes(result).includes(code));
  }
});

check('Regional edoxaban candidate carries label food and administration review', () => {
  for (const region of ['USA', 'EU']) {
    const result = generate({ ...safe, region });
    assert.match(result.candidate.instructions.join(' '), /with or without food/);
    assert.equal(result.candidate.doseMg, 60);
    assert.equal(result.actionable, false);
  }
});

check('US acute VTE temporary label-study inhibitor requires exact, verified short-term oral exposure', () => {
  const input = { ...safe, indication: 'DVT', parenteralLeadInCompleted: true, parenteralLeadInDays: 5,
    concomitantMedications: ['clarithromycin'] };
  const verified = { ingredient: 'clarithromycin', route: 'oral', confirmed: true, shortTerm: true };
  assert.equal(generate(input).candidate, null);
  for (const override of [{ shortTerm: false }, { route: 'intravenous' }, { ingredient: 'erythromycin' }]) {
    assert.equal(generate({ ...input, usVteShortTermPgpExposure: { ...verified, ...override } }).candidate, null);
  }
  const scoped = generate({ ...input, usVteShortTermPgpExposure: verified });
  assert.equal(scoped.candidate?.doseMg, 30);
  assert.match(scoped.candidate.instructions.join(' '), /only when no other reduction criterion remained/);
  assert.equal(scoped.actionable, false);
  assert.equal(generate({ ...input, crcl: 29.99, usVteShortTermPgpExposure: verified }).candidate, null);
  assert.equal(generate({ ...input, crcl: 30, usVteShortTermPgpExposure: verified }).candidate?.doseMg, 30);
  assert.equal(generate({ ...input, concomitantMedications: ['clarithromycin', 'aspirin'],
    usVteShortTermPgpExposure: verified }).candidate, null);
  assert.equal(generate({ ...input, region: 'INDIA', usVteShortTermPgpExposure: verified }).candidate, null);
});
