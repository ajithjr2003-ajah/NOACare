// Curated NOAC DDI selectors and reusable pharmacodynamic policies.
// Class membership describes a possible mechanism. An indication- and
// product-specific executable disposition is evaluated separately.

export const normalizeInteractionToken = (value = '') => String(value)
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]/g, '');

// Only explicitly curated synonyms share a reconciliation identity.
const ingredientAliases = {
  acetylsalicylicacid: 'aspirin',
  cyclosporine: 'ciclosporin',
  rifampicin: 'rifampin',
  phenobarbitone: 'phenobarbital',
  hypericumperforatum: 'stjohnswort'
};

const ingredientGroups = {
  strongDualInhibitors: [
    'ketoconazole', 'itraconazole', 'posaconazole', 'voriconazole',
    'ritonavir', 'cobicistat'
  ],
  strongDualInducers: [
    'rifampin', 'rifampicin', 'carbamazepine', 'phenytoin',
    'phenobarbital', 'phenobarbitone', "st john's wort", 'hypericum perforatum'
  ],
  pgpInhibitors: [
    'dronedarone', 'verapamil', 'amiodarone', 'quinidine', 'clarithromycin',
    'erythromycin', 'azithromycin', 'cyclosporine', 'ciclosporin', 'ketoconazole',
    'itraconazole', 'posaconazole', 'tacrolimus', 'ticagrelor'
  ],
  antiplatelets: [
    'aspirin', 'acetylsalicylic acid', 'clopidogrel', 'prasugrel',
    'ticagrelor', 'ticlopidine', 'dipyridamole'
  ],
  nsaids: [
    'ibuprofen', 'naproxen', 'diclofenac', 'indomethacin', 'ketorolac',
    'meloxicam', 'piroxicam', 'celecoxib', 'etoricoxib', 'aceclofenac',
    'mefenamic acid'
  ],
  ssriSnri: [
    'sertraline', 'fluoxetine', 'paroxetine', 'citalopram', 'escitalopram',
    'fluvoxamine', 'venlafaxine', 'duloxetine', 'desvenlafaxine'
  ],
  anticoagulants: [
    'warfarin', 'dabigatran', 'apixaban', 'rivaroxaban', 'edoxaban',
    'heparin', 'enoxaparin', 'dalteparin', 'fondaparinux'
  ]
};

export const DDI_RULE_VERSION = '2.4.0';

export const canonicalInteractionIngredient = (name) => {
  const token = normalizeInteractionToken(name);
  return Object.hasOwn(ingredientAliases, token) ? ingredientAliases[token] : token;
};

const membershipIndexes = Object.fromEntries(Object.entries(ingredientGroups).map(([key, names]) => [
  key, new Set(names.map(canonicalInteractionIngredient))
]));

export function classifyInteractionIngredient(name) {
  const ingredient = canonicalInteractionIngredient(name);
  return Object.fromEntries(Object.entries(membershipIndexes).map(([key, index]) => [key, index.has(ingredient)]));
}

export const pharmacodynamicRules = [
  {
    group: 'antiplatelets', category: 'antiplatelet', evidence: 'antiplatelet',
    severity: 'warning', code: 'ANTIPLATELET_BLEEDING_RISK',
    title: 'Potential additive bleeding risk – antiplatelet',
    explanation: 'Concomitant antiplatelet therapy can increase bleeding risk with oral anticoagulants. The risk depends on the indication, number of antiplatelet agents, dose and duration.',
    action: 'Confirm the indication and intended duration of combination therapy; assess bleeding history and monitor clinically. Do not discontinue indicated therapy solely because of this alert.'
  },
  {
    group: 'nsaids', category: 'nsaid', evidence: 'nsaid',
    severity: 'warning', code: 'NSAID_BLEEDING_RISK',
    title: 'Potential NSAID-associated bleeding risk',
    explanation: 'NSAIDs can increase bleeding risk when combined with anticoagulants; some may also impair renal function and indirectly affect NOAC exposure.',
    action: 'Review necessity, dose and duration; consider alternatives and monitor renal function and bleeding risk with the treating clinician.'
  },
  {
    group: 'anticoagulants', category: 'anticoagulant', evidence: 'Switching / Drug interactions',
    severity: 'high', code: 'ANTICOAGULANT_OVERLAP',
    title: 'Potential anticoagulant overlap',
    explanation: 'Concurrent anticoagulants can substantially increase bleeding risk. A short overlap may be appropriate only as part of a defined, supervised switching protocol.',
    action: 'Confirm whether this is an intentional transition, the exact last/first dose timing and the applicable drug-pair switching protocol.'
  },
  {
    group: 'ssriSnri', evidence: 'Drug interactions',
    severity: 'review', code: 'SSRI_SNRI_BLEEDING_RISK',
    title: 'Possible additional bleeding risk – SSRI/SNRI',
    explanation: 'SSRIs and SNRIs may increase bleeding tendency through effects on platelet function when combined with anticoagulants.',
    action: 'Assess overall bleeding risk and monitor clinically. Do not stop antidepressant therapy solely because of this alert.'
  }
];

// Product-specific haemostasis sections support the generic screening holds.
// India requires the exact verified local product; unresolved products have no
// imported FDA or EMA provenance.
export const pharmacodynamicProductSources = {
  USA: {
    apixaban: ['FDA Eliquis Prescribing Information', '5.2, 7.3', 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf#page=8'],
    rivaroxaban: ['FDA Xarelto Prescribing Information', '7.4', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610#section-7.4'],
    dabigatran: ['FDA Pradaxa Prescribing Information', '5.2', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9#section-5.2'],
    edoxaban: ['FDA Savaysa Prescribing Information', '7.1', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66#section-7.1']
  },
  EU: {
    apixaban: ['EMA Eliquis Summary of Product Characteristics', '4.3–4.5', 'https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf#page=7'],
    rivaroxaban: ['EMA Xarelto Summary of Product Characteristics', '4.3–4.5', 'https://www.ema.europa.eu/en/documents/product-information/xarelto-epar-product-information_en.pdf'],
    dabigatran: ['EMA Pradaxa Summary of Product Characteristics', '4.3–4.5', 'https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf'],
    edoxaban: ['EMA Lixiana Summary of Product Characteristics', '4.3–4.5', 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=12']
  },
  INDIA: {
    apixaban: ['Pfizer India Eliquis PI', '4.3–4.5', 'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=10'],
    rivaroxaban: ['Abbott Rivaxa PI', '4.3–4.5', 'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf#page=8']
  }
};

const allNames = Object.values(ingredientGroups).flat();
export const ddiSelectorInventory = {
  classes: Object.fromEntries(Object.entries(ingredientGroups).map(([key, names]) => [key,
    names.map(name => ({ name, canonicalId: canonicalInteractionIngredient(name) }))])),
  classCount: Object.keys(ingredientGroups).length,
  membershipCount: allNames.length,
  literalNameCount: new Set(allNames).size,
  canonicalIdCount: new Set(allNames.map(canonicalInteractionIngredient)).size,
  sharedPharmacodynamicPolicyCount: pharmacodynamicRules.length,
  denominatorScope: 'Generic ingredient-class selectors and shared pharmacodynamic policies in this module. Regional exceptions, route conditions, product policies and unlabeled interactions do not enter this denominator.'
};
