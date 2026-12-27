import { getMedicationNames, countUnresolvedMedicationEntries } from './noacClinicalRuleAdapter.js';

/**
 * NOACare India — Hybrid Drug-Drug Interaction Evidence Classification
 *
 * Retains existing `analyzeNoacInteractions` findings and classifies all evaluated
 * concomitant medications into the 6 standardized evidence categories:
 *   CONTRAINDICATED
 *   AVOID_OR_NOT_RECOMMENDED
 *   DOSE_ADJUSTMENT_REQUIRED
 *   CLINICAL_REVIEW_REQUIRED
 *   MONITORING_REQUIRED
 *   NO_SIGNIFICANT_INTERACTION_IDENTIFIED
 *
 * Missing interaction evidence or unresolved drug names are NEVER classified as safe.
 */

export const DDI_CLASSIFICATIONS = Object.freeze({
  CONTRAINDICATED: 'CONTRAINDICATED',
  AVOID_OR_NOT_RECOMMENDED: 'AVOID_OR_NOT_RECOMMENDED',
  DOSE_ADJUSTMENT_REQUIRED: 'DOSE_ADJUSTMENT_REQUIRED',
  CLINICAL_REVIEW_REQUIRED: 'CLINICAL_REVIEW_REQUIRED',
  MONITORING_REQUIRED: 'MONITORING_REQUIRED',
  NO_SIGNIFICANT_INTERACTION_IDENTIFIED: 'NO_SIGNIFICANT_INTERACTION_IDENTIFIED',
});

const SEVERITY_ORDER = Object.freeze({
  NO_SIGNIFICANT_INTERACTION_IDENTIFIED: 0,
  MONITORING_REQUIRED: 1,
  CLINICAL_REVIEW_REQUIRED: 2,
  DOSE_ADJUSTMENT_REQUIRED: 3,
  AVOID_OR_NOT_RECOMMENDED: 4,
  CONTRAINDICATED: 5,
});

const LOCAL_ROUTES = new Set(['topical', 'ophthalmic', 'otic', 'dermal', 'inhaled', 'nasal']);

// Scoped list: evaluated adult NOAC evidence shows no clinically significant direct PK/PD interaction.
// Absence of documented interaction never implies blanket safety across all clinical contexts.
const SCOPED_NO_KNOWN_SIGNIFICANT_INTERACTION_MEDS = new Set([
  'metformin', 'glimepiride', 'sitagliptin', 'empagliflozin', 'dapagliflozin',
  'levothyroxine', 'atorvastatin', 'rosuvastatin', 'amlodipine', 'telmisartan',
  'losartan', 'ramipril', 'enalapril', 'metoprolol', 'bisoprolol',
  'pantoprazole', 'omeprazole', 'rabeprazole', 'furosemide', 'torsemide',
  'paracetamol', 'acetaminophen', 'amoxicillin', 'ceftriaxone',
]);
const RENAL_HEMODYNAMIC_CAVEAT_MEDS = new Set(['furosemide', 'torsemide', 'ramipril', 'enalapril', 'losartan', 'telmisartan']);
const NSAID_INGREDIENTS = new Set(['ibuprofen', 'naproxen', 'diclofenac', 'ketorolac', 'celecoxib', 'aceclofenac', 'piroxicam']);
const ANTIPLATELET_INGREDIENTS = new Set(['aspirin', 'clopidogrel', 'prasugrel', 'ticagrelor', 'aspirin_clopidogrel_combo']);
const SSRI_SNRI_INGREDIENTS = new Set(['venlafaxine', 'duloxetine', 'citalopram', 'paroxetine', 'sertraline', 'fluoxetine', 'escitalopram']);
const ANTICOAGULANT_INGREDIENTS = new Set(['warfarin', 'acenocoumarol', 'enoxaparin', 'dalteparin', 'tinzaparin', 'lmwh', 'ufh', 'heparin', 'fondaparinux', 'apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban']);
const PK_INHIBITOR_INGREDIENTS = new Set([
  'ketoconazole', 'itraconazole', 'voriconazole', 'posaconazole', 'ritonavir', 'cobicistat',
  'lopinavir', 'atazanavir', 'dronedarone', 'ciclosporin', 'cyclosporine', 'tacrolimus',
  'verapamil', 'amiodarone', 'quinidine', 'clarithromycin', 'erythromycin', 'fluconazole',
  'diltiazem', 'isavuconazole',
]);
const PK_INDUCER_INGREDIENTS = new Set([
  'rifampicin', 'rifampin', 'rifabutin', 'carbamazepine',
  'phenytoin', 'phenobarbital', 'phenobarbitone', "st. john's wort", 'efavirenz', 'nevirapine',
  'oxcarbazepine', 'levetiracetam',
]);
const PK_MODIFIER_INGREDIENTS = new Set([...PK_INHIBITOR_INGREDIENTS, ...PK_INDUCER_INGREDIENTS]);

export const MEDICATION_BRAND_SYNONYMS = Object.freeze({
  ecosprin: 'aspirin',
  'ecosprin gold': 'aspirin_clopidogrel_combo',
  'ecosprin av': 'aspirin',
  'clopitab a': 'aspirin_clopidogrel_combo',
  'clopilet a': 'aspirin_clopidogrel_combo',
  'deplatt a': 'aspirin_clopidogrel_combo',
  'clopivas ap': 'aspirin_clopidogrel_combo',
  loprin: 'aspirin',
  plavix: 'clopidogrel',
  plagril: 'clopidogrel',
  clopilet: 'clopidogrel',
  deplatt: 'clopidogrel',
  brilinta: 'ticagrelor',
  axcer: 'ticagrelor',
  effient: 'prasugrel',
  cordarone: 'amiodarone',
  calaptin: 'verapamil',
  lanoxin: 'digoxin',
  brufen: 'ibuprofen',
  voveran: 'diclofenac',
  diclomol: 'diclofenac',
  combiflam: 'ibuprofen',
  zerodol: 'aceclofenac',
  'zerodol sp': 'aceclofenac',
  hifenac: 'aceclofenac',
  dolo: 'paracetamol',
  crocin: 'paracetamol',
  lasix: 'furosemide',
  pantocid: 'pantoprazole',
  pan: 'pantoprazole',
  glycomet: 'metformin',
  atorva: 'atorvastatin',
  tonact: 'atorvastatin',
  rosuvas: 'rosuvastatin',
  telma: 'telmisartan',
  telmikind: 'telmisartan',
  concor: 'bisoprolol',
  thyronorm: 'levothyroxine',
  cardace: 'ramipril',
  acitrom: 'acenocoumarol',
  coumadin: 'warfarin',
  warfin: 'warfarin',
  uniwarfin: 'warfarin',
  clexane: 'enoxaparin',
  fragmin: 'dalteparin',
  arixtra: 'fondaparinux',
  eliquis: 'apixaban',
  apigat: 'apixaban',
  abaxis: 'apixaban',
  xarelto: 'rivaroxaban',
  rivaxa: 'rivaroxaban',
  pradaxa: 'dabigatran',
  dablexa: 'dabigatran',
  dabigza: 'dabigatran',
  afogatran: 'dabigatran',
  'supexa od': 'edoxaban',
  multaq: 'dronedarone',
  claribid: 'clarithromycin',
  nizral: 'ketoconazole',
  ketocip: 'ketoconazole',
  sporanox: 'itraconazole',
  canditral: 'itraconazole',
  forcan: 'fluconazole',
  vorier: 'voriconazole',
  noxafil: 'posaconazole',
  akurit: 'rifampicin',
  'r-cinex': 'rifampicin',
  rifater: 'rifampicin',
  tegretol: 'carbamazepine',
  eptoin: 'phenytoin',
  dilantin: 'phenytoin',
  gardenal: 'phenobarbital',
  'st johns wort': "st. john's wort",
  naprosyn: 'naproxen',
  azithral: 'azithromycin',
  azee: 'azithromycin',
  ciplox: 'ciprofloxacin',
  monocef: 'ceftriaxone',
});

const DDI_EVIDENCE_DB = Object.freeze({
  ketoconazole: { mechanism: 'Strong combined P-gp & CYP3A4 inhibitor', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'CONTRAINDICATED', edoxaban: 'DOSE_ADJUSTMENT_REQUIRED' } },
  itraconazole: { mechanism: 'Strong combined P-gp & CYP3A4 inhibitor', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  voriconazole: { mechanism: 'Strong CYP3A4 inhibitor (dual exposure concern with systemic/IV use)', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  posaconazole: { mechanism: 'Strong CYP3A4 & P-gp inhibitor', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  ritonavir: { mechanism: 'Strong CYP3A4 & P-gp inhibitor', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  cobicistat: { mechanism: 'Strong CYP3A4 & P-gp inhibitor', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  lopinavir: { mechanism: 'HIV protease inhibitor (strong CYP3A4/P-gp inhibitor; Edoxaban HIV PI wording conflict)', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  atazanavir: { mechanism: 'HIV protease inhibitor (strong CYP3A4/P-gp inhibitor; Edoxaban HIV PI wording conflict)', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  efavirenz: { mechanism: 'CYP3A4/P-gp inducer (NNRTI antiretroviral — potential exposure reduction)', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  nevirapine: { mechanism: 'CYP3A4 inducer (NNRTI antiretroviral — potential exposure reduction)', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  isavuconazole: { mechanism: 'Moderate CYP3A4 / mild P-gp inhibitor (azole antifungal)', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  levofloxacin: { mechanism: 'Fluoroquinolone antibiotic (monitor renal stability/bleeding during acute illness)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  moxifloxacin: { mechanism: 'Fluoroquinolone antibiotic (monitor bleeding/acute infection renal shift)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  metronidazole: { mechanism: 'Antibiotic/antiprotozoal (monitor closely if acute infection alters GI/renal status)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  topiramate: { mechanism: 'Antiepileptic (mild CYP3A4/P-gp uncertainty at high doses)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  venlafaxine: { mechanism: 'SNRI antidepressant (additive serotonin-mediated GI/platelet bleeding risk)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  duloxetine: { mechanism: 'SNRI antidepressant (additive GI/platelet bleeding risk)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  citalopram: { mechanism: 'SSRI antidepressant (additive GI/platelet bleeding risk)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  paroxetine: { mechanism: 'SSRI antidepressant (additive bleeding monitoring)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  'garlic extract': { mechanism: 'Herbal supplement with potential antiplatelet activity', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  ginseng: { mechanism: 'Herbal supplement with reported anticoagulant/platelet modulation uncertainty', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  diltiazem: { mechanism: 'Moderate CYP3A4 / P-gp inhibitor (PK AUC ~1.4x apixaban)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  digoxin: { mechanism: 'P-gp substrate (narrow therapeutic index cardiac glycoside)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  azithromycin: { mechanism: 'Weak/short-term macrolide P-gp modulator', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  ciprofloxacin: { mechanism: 'CYP/renal fluoroquinolone antibiotic (check renal function in infection)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  oxcarbazepine: { mechanism: 'Antiepileptic CYP3A4/P-gp modulator (uncertain reduction)', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  levetiracetam: { mechanism: 'Antiepileptic with theoretical/EHRA-flagged P-gp induction uncertainty', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  valproate: { mechanism: 'Possible reduced DOAC exposure and abnormal haemostasis; evidence uncertain (NHS SPS interaction guidance, contextual only)', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  rifabutin: { mechanism: 'Rifamycin CYP3A4/P-gp inducer (monitor/avoid combination)', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  aceclofenac: { mechanism: 'NSAID (additive GI/systemic bleeding risk)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  piroxicam: { mechanism: 'NSAID (long half-life GI bleeding risk)', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  sertraline: { mechanism: 'SSRI (additive antiplatelet/GI bleeding risk)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  fluoxetine: { mechanism: 'SSRI (additive antiplatelet/CYP2D6/3A4 bleeding monitoring)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  escitalopram: { mechanism: 'SSRI (additive bleeding monitoring)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  'ginkgo biloba': { mechanism: 'Herbal antiplatelet/bleeding modifier', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  curcumin: { mechanism: 'Herbal/supplement high-dose anticoagulant potentiation concern', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  dronedarone: { mechanism: 'P-gp / CYP3A4 inhibitor', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CONTRAINDICATED', edoxaban: 'DOSE_ADJUSTMENT_REQUIRED' } },
  ciclosporin: { mechanism: 'Strong P-gp & CYP3A4 inhibitor', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CONTRAINDICATED', edoxaban: 'DOSE_ADJUSTMENT_REQUIRED' } },
  cyclosporine: { mechanism: 'Strong P-gp & CYP3A4 inhibitor', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CONTRAINDICATED', edoxaban: 'DOSE_ADJUSTMENT_REQUIRED' } },
  tacrolimus: { mechanism: 'P-gp inhibitor', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  verapamil: { mechanism: 'Moderate P-gp & CYP3A4 inhibitor (timing/dose-reduction effect)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'DOSE_ADJUSTMENT_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  amiodarone: { mechanism: 'Moderate P-gp / CYP3A4 inhibitor', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  quinidine: { mechanism: 'Strong P-gp inhibitor', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  clarithromycin: { mechanism: 'Strong CYP3A4 & P-gp inhibitor', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  erythromycin: { mechanism: 'Moderate CYP3A4 & P-gp inhibitor', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'DOSE_ADJUSTMENT_REQUIRED' } },
  fluconazole: { mechanism: 'Moderate CYP3A4 inhibitor (renal-dependent exposure)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  rifampicin: { mechanism: 'Strong CYP3A4 & P-gp inducer (markedly lowers DOAC exposure)', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'AVOID_OR_NOT_RECOMMENDED' } },
  rifampin: { mechanism: 'Strong CYP3A4 & P-gp inducer', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'AVOID_OR_NOT_RECOMMENDED' } },
  carbamazepine: { mechanism: 'Strong CYP3A4 & P-gp inducer', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'AVOID_OR_NOT_RECOMMENDED' } },
  phenytoin: { mechanism: 'Strong CYP3A4 & P-gp inducer', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'AVOID_OR_NOT_RECOMMENDED' } },
  phenobarbital: { mechanism: 'Strong CYP3A4 & P-gp inducer', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'AVOID_OR_NOT_RECOMMENDED' } },
  phenobarbitone: { mechanism: 'Strong CYP3A4 & P-gp inducer', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'AVOID_OR_NOT_RECOMMENDED' } },
  "st. john's wort": { mechanism: 'Strong CYP3A4 & P-gp inducer', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'AVOID_OR_NOT_RECOMMENDED' } },
  aspirin: { mechanism: 'Antiplatelet agent (additive bleeding risk)', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  aspirin_clopidogrel_combo: { mechanism: 'Fixed-dose dual antiplatelet combination (aspirin + clopidogrel — major additive bleeding hazard)', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  clopidogrel: { mechanism: 'P2Y12 antiplatelet agent (additive bleeding risk)', affects: { apixaban: 'CLINICAL_REVIEW_REQUIRED', rivaroxaban: 'CLINICAL_REVIEW_REQUIRED', dabigatran: 'CLINICAL_REVIEW_REQUIRED', edoxaban: 'CLINICAL_REVIEW_REQUIRED' } },
  prasugrel: { mechanism: 'Potent P2Y12 antiplatelet (high bleeding risk)', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'AVOID_OR_NOT_RECOMMENDED' } },
  ticagrelor: { mechanism: 'Potent P2Y12 antiplatelet (high bleeding risk)', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'AVOID_OR_NOT_RECOMMENDED' } },
  ibuprofen: { mechanism: 'NSAID (additive GI/systemic bleeding risk)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  naproxen: { mechanism: 'NSAID (additive bleeding risk)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  diclofenac: { mechanism: 'NSAID (additive bleeding risk)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  ketorolac: { mechanism: 'Parenteral/potent NSAID (high GI/hemorrhagic risk)', affects: { apixaban: 'AVOID_OR_NOT_RECOMMENDED', rivaroxaban: 'AVOID_OR_NOT_RECOMMENDED', dabigatran: 'AVOID_OR_NOT_RECOMMENDED', edoxaban: 'AVOID_OR_NOT_RECOMMENDED' } },
  celecoxib: { mechanism: 'COX-2 NSAID (additive bleeding risk)', affects: { apixaban: 'MONITORING_REQUIRED', rivaroxaban: 'MONITORING_REQUIRED', dabigatran: 'MONITORING_REQUIRED', edoxaban: 'MONITORING_REQUIRED' } },
  warfarin: { mechanism: 'Concomitant anticoagulant (contraindicated outside controlled VKA transition)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  acenocoumarol: { mechanism: 'Concomitant VKA anticoagulant (contraindicated outside controlled VKA transition)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  enoxaparin: { mechanism: 'Concomitant LMWH (contraindicated outside controlled switching)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  dalteparin: { mechanism: 'Concomitant LMWH (contraindicated outside controlled switching)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  tinzaparin: { mechanism: 'Concomitant LMWH (contraindicated outside controlled switching)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  lmwh: { mechanism: 'Concomitant LMWH (contraindicated outside controlled switching)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  ufh: { mechanism: 'Concomitant UFH (contraindicated outside controlled switching)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  heparin: { mechanism: 'Concomitant UFH (contraindicated outside controlled switching)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  fondaparinux: { mechanism: 'Concomitant parenteral FXa inhibitor (contraindicated)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  apixaban: { mechanism: 'Concurrent oral Factor Xa NOAC (therapeutic duplication contraindicated)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  rivaroxaban: { mechanism: 'Concurrent oral Factor Xa NOAC (therapeutic duplication contraindicated)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  dabigatran: { mechanism: 'Concurrent direct thrombin inhibitor NOAC (therapeutic duplication contraindicated)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
  edoxaban: { mechanism: 'Concurrent oral Factor Xa NOAC (therapeutic duplication contraindicated)', affects: { apixaban: 'CONTRAINDICATED', rivaroxaban: 'CONTRAINDICATED', dabigatran: 'CONTRAINDICATED', edoxaban: 'CONTRAINDICATED' } },
});

const normalizeName = (item) => {
  if (typeof item === 'string') return item.trim();
  if (!item || typeof item !== 'object') return '';
  return String(
    item.genericName || item.activeIngredient || item.active_ingredient ||
    item.ingredient || item.name || item.displayName || ''
  ).trim();
};

export function normalizeMedicationBrandName(name) {
  const rawLower = String(name || '').trim().toLowerCase();
  const keys = Object.keys(MEDICATION_BRAND_SYNONYMS).sort((a, b) => b.length - a.length);
  const synonymTarget = keys.find(
    (b) => rawLower === b || rawLower.startsWith(`${b} `)
  );
  return synonymTarget ? MEDICATION_BRAND_SYNONYMS[synonymTarget] : rawLower;
}

export function normalizeIndiaHybridDdi({
  ingredient,
  medications,
  medicationReconciliationStatus = '',
  crcl = null,
  indication = '',
  baseDdiResult = null,
} = {}) {
  const ingKey = String(ingredient || '').trim().toLowerCase();
  const entries = [];
  const monitoringRecommendations = [];
  const recordIntegrityIssues = [];
  const validCrcl = typeof crcl === 'number' && Number.isFinite(crcl) && crcl > 0 ? crcl : null;
  crcl = validCrcl;
  let highest = DDI_CLASSIFICATIONS.NO_SIGNIFICANT_INTERACTION_IDENTIFIED;

  const elevate = (cls) => {
    if ((SEVERITY_ORDER[cls] ?? 0) > (SEVERITY_ORDER[highest] ?? 0)) {
      highest = cls;
    }
  };

  const listProvided = Array.isArray(medications);
  const contradictoryReconciliation = !listProvided ||
    (medicationReconciliationStatus === 'EMPTY_CONFIRMED' && medications.length > 0) ||
    (medicationReconciliationStatus === 'COMPLETE' && medications.length === 0);
  if (contradictoryReconciliation) recordIntegrityIssues.push('Medication reconciliation conflicts with the submitted list. Confirm all medicines or explicitly confirm an empty list.');
  if (contradictoryReconciliation || (medicationReconciliationStatus !== 'COMPLETE' && medicationReconciliationStatus !== 'EMPTY_CONFIRMED')) {
    elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
    entries.push({
      medicationName: 'Medication Reconciliation',
      classification: DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED,
      mechanism: 'Incomplete reconciliation',
      reason: 'Missing interaction screening or unconfirmed medication list is never classified as safe.',
    });
  }

  // Evaluate every resolved constituent, never just the brand/display name of
  // a combination. Keep source route provenance attached to each constituent.
  const exposures = (listProvided ? medications : []).flatMap(med => {
    if (countUnresolvedMedicationEntries([med]) > 0) return [{med, rawName: normalizeName(med), unresolved: true}];
    const names = getMedicationNames([med]);
    return names.flatMap(name => name.split(/\s*\+\s*/).map(rawName => ({med, rawName:rawName.trim(), unresolved:false})));
  });
  for (const {med, rawName, unresolved} of exposures) {
    const rawLower = rawName.toLowerCase();
    const key = normalizeMedicationBrandName(rawName);
    const normalizedDisplay = key !== rawLower ? `${rawName} -> ${key}` : rawName;
    const route = typeof med === 'object' && med?.route ? String(med.route).trim().toLowerCase() : 'unspecified';
    const isLocal = LOCAL_ROUTES.has(route) && med?.routeConfirmed === true;
    const isUnresolved = unresolved || !rawName;
    if (LOCAL_ROUTES.has(route) && !isLocal) {
      recordIntegrityIssues.push('Confirm the actual local formulation and route of '+(rawName||'the medication')+' before using a reduced interaction warning.');
    }

    if (isUnresolved) {
      recordIntegrityIssues.push('Resolve every active ingredient in the medication list.');
      elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
      entries.push({
        medicationName: rawName || 'Unresolved medication',
        classification: DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED,
        mechanism: 'Unresolved active ingredient',
        reason: 'Missing ingredient evidence prevents negative DDI clearance.',
      });
      continue;
    }

    const ddiKeys = Object.keys(DDI_EVIDENCE_DB).sort((a, b) => b.length - a.length);
    const matchKey = ddiKeys.find((k) => key === k || key.includes(k));
    if (!matchKey) {
      if (SCOPED_NO_KNOWN_SIGNIFICANT_INTERACTION_MEDS.has(key)) {
        const hasRenalCaveat = crcl !== null && crcl < 50 && RENAL_HEMODYNAMIC_CAVEAT_MEDS.has(key);
        entries.push({
          medicationName: normalizedDisplay,
          normalizedIngredient: key,
          classification: DDI_CLASSIFICATIONS.NO_SIGNIFICANT_INTERACTION_IDENTIFIED,
          mechanism: 'No direct CYP3A4/P-gp or hemostatic interaction identified in evaluated adult NOAC evidence',
          reason: hasRenalCaveat
            ? `No direct PK DDI identified in evaluated evidence; with CrCl ${crcl.toFixed(1)} mL/min, monitor renal perfusion/dehydration risk.`
            : 'No clinically significant PK/PD interaction identified within evaluated NOAC evidence (scoped finding; absence of interaction does not imply blanket safety).',
        });
      } else {
        recordIntegrityIssues.push('No curated interaction evidence for '+normalizedDisplay+'; obtain independent interaction review.');
        elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
        entries.push({
          medicationName: normalizedDisplay,
          normalizedIngredient: null,
          classification: DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED,
          mechanism: 'Not present in local India hybrid DDI catalog',
          reason: 'Drug not present in curated local DDI database; perform independent pharmacy/Lexicomp check (never assume safe).',
        });
      }
      continue;
    }

    const spec = DDI_EVIDENCE_DB[matchKey];
    let cls = spec.affects[ingKey] || DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED;
    let reason = `${spec.mechanism} (${route === 'unspecified' ? 'confirm systemic vs local route' : `route: ${route}`}).`;

    // Formulation/route downgrade check ONLY when confirmed non-systemic topical/ophthalmic
    if (isLocal && ['ketoconazole', 'voriconazole', 'itraconazole', 'diclofenac', 'ibuprofen'].includes(matchKey)) {
      cls = DDI_CLASSIFICATIONS.MONITORING_REQUIRED;
      reason = `Confirmed ${route} formulation has low systemic exposure compared with oral/IV therapy; confirm minimal systemic absorption.`;
    }

    // Renal-function-dependent escalation for moderate impairment (CrCl 30-50)
    if (crcl !== null && crcl >= 15 && crcl < 50 && ['erythromycin', 'fluconazole', 'amiodarone', 'verapamil', 'ibuprofen', 'naproxen', 'diclofenac', 'celecoxib'].includes(matchKey)) {
      if (SEVERITY_ORDER[cls] < SEVERITY_ORDER.CLINICAL_REVIEW_REQUIRED) {
        cls = DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED;
      }
      reason += ` Moderate/severe renal impairment (CrCl ${crcl.toFixed(1)} mL/min) compounds drug exposure.`;
      monitoringRecommendations.push(`Heightened renal + bleeding surveillance with ${rawName} at CrCl ${crcl.toFixed(1)} mL/min.`);
    }

    // Indication-specific ACS/antiplatelet review
    if (indication === 'DVT' && ['aspirin', 'clopidogrel'].includes(matchKey)) {
      monitoringRecommendations.push(`Confirm continued clinical need for ${rawName} during active VTE anticoagulation to avoid excess GI bleeding.`);
    }

    elevate(cls);
    entries.push({
      medicationName: normalizedDisplay,
      normalizedIngredient: matchKey,
      classification: cls,
      mechanism: spec.mechanism,
      route,
      localExposureConfirmed: isLocal,
      reason,
    });
  }

  // Merge legacy baseDdiResult high/block alerts cleanly without weakening them
  const legacyAlerts = Array.isArray(baseDdiResult?.alerts) ? baseDdiResult.alerts : [];
  for (const a of legacyAlerts) {
    const sev = String(a?.clinicalSeverity ?? a?.severity ?? '').toUpperCase();
    if (['CRITICAL', 'BLOCK', 'CONTRAINDICATED'].includes(sev)) elevate(DDI_CLASSIFICATIONS.CONTRAINDICATED);
    else if (sev === 'HIGH') elevate(DDI_CLASSIFICATIONS.AVOID_OR_NOT_RECOMMENDED);
  }

  // Stage 7: Evaluate concurrent multidrug interactions (duplication, combined PK + PD, renal stacks)
  const systemicEntries = entries.filter((e) => !e.localExposureConfirmed);
  const antiplatelets = systemicEntries.filter((e) => ANTIPLATELET_INGREDIENTS.has(e.normalizedIngredient));
  const nsaids = systemicEntries.filter((e) => NSAID_INGREDIENTS.has(e.normalizedIngredient));
  const ssris = systemicEntries.filter((e) => SSRI_SNRI_INGREDIENTS.has(e.normalizedIngredient));
  const anticoagulants = systemicEntries.filter((e) => ANTICOAGULANT_INGREDIENTS.has(e.normalizedIngredient));
  const pkModifiers = systemicEntries.filter((e) => PK_MODIFIER_INGREDIENTS.has(e.normalizedIngredient));
  const pkInhibitors = systemicEntries.filter((e) => PK_INHIBITOR_INGREDIENTS.has(e.normalizedIngredient));
  const pkInducers = systemicEntries.filter((e) => PK_INDUCER_INGREDIENTS.has(e.normalizedIngredient));
  const renalHemodynamic = systemicEntries.filter((e) => RENAL_HEMODYNAMIC_CAVEAT_MEDS.has(e.normalizedIngredient));

  const duplications = [];
  if (anticoagulants.length >= 1) duplications.push('Concurrent anticoagulant therapy / duplication flagged');
  if (nsaids.length >= 2) {
    duplications.push(`Duplicate NSAID therapy (${nsaids.map((n) => n.normalizedIngredient).join(' + ')})`);
    elevate(DDI_CLASSIFICATIONS.AVOID_OR_NOT_RECOMMENDED);
  }
  const hasFdcDapt = antiplatelets.some((a) => a.normalizedIngredient === 'aspirin_clopidogrel_combo');
  if (antiplatelets.length >= 2 || (hasFdcDapt && (antiplatelets.length >= 2 || nsaids.length >= 1))) {
    duplications.push('Multiple antiplatelets / dual antiplatelet FDC (triple antithrombotic or DAPT+NSAID GI bleed hazard)');
    if (nsaids.length >= 1) elevate(DDI_CLASSIFICATIONS.AVOID_OR_NOT_RECOMMENDED);
    else elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
  }
  if (ssris.length >= 2) {
    duplications.push(`Duplicate SSRI/SNRI serotonergic antiplatelet therapy (${ssris.map((s) => s.normalizedIngredient).join(' + ')})`);
    elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
  }

  const additiveBleedingStacks = [];
  if (antiplatelets.length >= 1 && nsaids.length >= 1 && !hasFdcDapt) {
    additiveBleedingStacks.push(
      `Additive bleeding risk: antiplatelet (${antiplatelets.map((a) => a.normalizedIngredient).join(', ')}) + NSAID (${nsaids.map((n) => n.normalizedIngredient).join(', ')}); review GI protection and necessity.`
    );
    if (SEVERITY_ORDER[highest] < SEVERITY_ORDER.CLINICAL_REVIEW_REQUIRED) {
      elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
    }
  }

  const pkStacks = [];
  const conflictingPkDirections = [];
  if (pkModifiers.length >= 2) {
    pkStacks.push(`Multiple concurrent CYP3A4/P-gp modifiers (${pkModifiers.map((p) => p.normalizedIngredient).join(' + ')}): compound exposure uncertain; apply strictest restriction without guessing dose scaling.`);
    if (SEVERITY_ORDER[highest] < SEVERITY_ORDER.CLINICAL_REVIEW_REQUIRED) {
      elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
    }
  }
  if (pkInhibitors.length >= 1 && pkInducers.length >= 1) {
    conflictingPkDirections.push(
      `Conflicting CYP3A4/P-gp directions: inhibitor (${pkInhibitors.map((p) => p.normalizedIngredient).join(', ')}) + inducer (${pkInducers.map((p) => p.normalizedIngredient).join(', ')}). Net exposure is unpredictable and effects do NOT cancel out; specialist pharmacology review required.`
    );
    if (SEVERITY_ORDER[highest] < SEVERITY_ORDER.CLINICAL_REVIEW_REQUIRED) {
      elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
    }
  }

  const pdCount = antiplatelets.length + nsaids.length + ssris.length;
  const pkPlusPdStacks = [];
  if (pkModifiers.length >= 1 && pdCount >= 1) {
    pkPlusPdStacks.push(`Combined PK modifier (${pkModifiers.map((p) => p.normalizedIngredient).join(', ')}) + bleeding-potentiating PD therapy: compounded hemorrhagic risk; review PPI gastroprotection.`);
    if (SEVERITY_ORDER[highest] < SEVERITY_ORDER.CLINICAL_REVIEW_REQUIRED) {
      elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
    }
  }

  const renalStacks = [];
  if (crcl !== null && crcl < 50 && renalHemodynamic.length >= 1 && nsaids.length >= 1) {
    renalStacks.push(`Renal hemodynamic stack at CrCl ${crcl.toFixed(1)} mL/min (NSAID + diuretic/RAAS blocker): acute GFR drop hazard risking NOAC accumulation.`);
    elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
  }

  const summaryAlerts = [...duplications, ...additiveBleedingStacks, ...pkStacks, ...conflictingPkDirections, ...pkPlusPdStacks, ...renalStacks];
  for (const a of summaryAlerts) {
    if (!monitoringRecommendations.includes(a)) monitoringRecommendations.push(a);
  }

  if (recordIntegrityIssues.length) elevate(DDI_CLASSIFICATIONS.CLINICAL_REVIEW_REQUIRED);
  return {
    ingredient,
    recordIntegrityIssues: [...new Set(recordIntegrityIssues)],
    highestSeverity: highest,
    entries,
    legacyAlertCount: legacyAlerts.length,
    monitoringRecommendations,
    compoundAnalysis: {
      multidrugEvaluated: true,
      duplications,
      additiveBleedingStacks,
      pkStacks,
      conflictingPkDirections,
      pkPlusPdStacks,
      renalStacks,
      summaryAlerts,
    },
  };
}

export function getIndiaDdiCatalogSummary() {
  return {
    curatedInteractingCount: Object.keys(DDI_EVIDENCE_DB).length,
    curatedSafeCoMedCount: SCOPED_NO_KNOWN_SIGNIFICANT_INTERACTION_MEDS.size,
    scopedNoKnownInteractionCount: SCOPED_NO_KNOWN_SIGNIFICANT_INTERACTION_MEDS.size,
    brandSynonymCount: Object.keys(MEDICATION_BRAND_SYNONYMS).length,
    unknownDrugPolicy: 'NEVER_CLASSIFIED_AS_SAFE_CLINICAL_REVIEW_REQUIRED',
    compoundAnalysisSupported: true,
  };
}
