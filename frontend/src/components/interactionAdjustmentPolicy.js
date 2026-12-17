// Ingredient sets eligible for further product-specific dose assessment.
// The dose engine still checks indication, organ function, presentation and alerts.
const policies = {
  EDOXABAN_NO_EXTRA_REDUCTION: { modifiers: ['verapamil', 'quinidine', 'amiodarone'] },
  US_ELIQUIS: {
    modifiers: ['ketoconazole', 'itraconazole', 'ritonavir'],
    companionProduct: 'USA_ELIQUIS'
  },
  US_PRADAXA: { modifiers: ['dronedarone', 'ketoconazole'] },
  EU_PRADAXA: { modifiers: ['verapamil'] },
  US_SAVAYSA_SHORT_TERM: { modifiers: ['azithromycin', 'clarithromycin', 'erythromycin', 'itraconazole', 'ketoconazole'] },
  US_SAVAYSA: { modifiers: ['verapamil', 'quinidine'] },
  EU_LIXIANA: { modifiers: ['ciclosporin', 'dronedarone', 'erythromycin', 'ketoconazole'] }
};

// Each entry carries its own evidence and route requirement. List matching is
// derived from resolved ingredients even when the ordering of medicines changes.
const pradaxaDigoxinEvidence = {
  USA_PRADAXA: {
    document: 'FDA Pradaxa capsules PI',
    section: '12.3, Pharmacokinetics',
    url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9#section-12.3',
    explanation: 'The US label reports that concomitant digoxin did not appreciably change dabigatran trough concentrations in RE-LY.'
  },
  EU_PRADAXA: {
    document: 'EMA Pradaxa SmPC',
    section: '4.5, P-gp substrate, p. 13',
    url: 'https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=13',
    explanation: 'The SmPC reports no clinically relevant change in dabigatran exposure with digoxin in a healthy-subject study.'
  }
};

// Restricted to the exact ingredients and oral route studied in the supplied
// regional Pradaxa product information. These observations do not authorize
// co-prescribing or clear interaction risks from any additional medicines.
const pradaxaOtherPairEvidence = {
  USA_PRADAXA: {
    atorvastatin: {
      document: 'FDA Pradaxa capsules PI, supplied reference ID 5647188',
      section: '12.3, Figure 3.2 and Impact of Dabigatran on Other Drugs, printed p. 19',
      url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9#section-12.3',
      explanation: 'The supplied U.S. Pradaxa label includes an atorvastatin 80 mg pharmacokinetic study in Figure 3.2 and reports no meaningful alteration of atorvastatin pharmacokinetics by dabigatran. This is study-specific evidence, not a guarantee of safety or a dose-change instruction.'
    },
    pantoprazole: {
      document: 'FDA Pradaxa capsules PI, supplied reference ID 5647188',
      section: '12.3, Figure 3.2 and RE-LY trough samples, printed p. 19',
      url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9#section-12.3',
      explanation: 'The supplied U.S. Pradaxa label depicts a reduction in dabigatran exposure with studied pantoprazole in Figure 3.2. In RE-LY, proton-pump inhibitor coadministration did not appreciably change measured dabigatran trough concentrations. These are distinct observations; they do not establish equivalent exposure in every patient.'
    },
    ranitidine: {
      document: 'FDA Pradaxa capsules PI, supplied reference ID 5647188',
      section: '12.3, Figure 3.2 and RE-LY trough samples, printed p. 19',
      url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9#section-12.3',
      explanation: 'The supplied U.S. Pradaxa label studies ranitidine in Figure 3.2 and states that H2-antagonist coadministration in RE-LY did not appreciably change dabigatran trough concentrations. Confirm current local ranitidine authorization and availability; this is not a recommendation to initiate ranitidine.'
    }
  },
  EU_PRADAXA: {
    atorvastatin: {
      document: 'EMA Pradaxa SmPC, supplied document',
      section: '5.2, Pharmacokinetic interactions, PDF p. 27 (hard capsules)',
      url: 'https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=27',
      explanation: 'The supplied EMA Pradaxa SmPC section 5.2 reports that a healthy-volunteer interaction study did not show a pharmacokinetic interaction with atorvastatin. Other medicines and clinical bleeding-risk factors remain subject to separate review.'
    }
  }
};

const pairEvidence = {
  USA_ELIQUIS: {
    ingredients: ['atenolol', 'famotidine'],
    document: 'FDA Eliquis PI', section: '12.3, p. 28',
    url: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf#page=28'
  },
  EU_ELIQUIS: {
    ingredients: ['atenolol', 'famotidine'],
    document: 'EMA Eliquis SmPC', section: '4.5, pp. 12–13',
    url: 'https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf#page=12'
  },
  EU_PRADAXA: {
    ingredients: ['pantoprazole', 'ranitidine'],
    document: 'EMA Pradaxa SmPC', section: '4.5, Substances influencing gastric pH, p. 47',
    url: 'https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=47'
  },
  EU_LIXIANA: {
    ingredients: ['digoxin'],
    document: 'EMA Lixiana SmPC', section: '4.5, P-gp substrates, p. 11',
    url: 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=11'
  },
  USA_XARELTO: {
    ingredients: ['omeprazole', 'ranitidine'],
    document: 'FDA Xarelto PI', section: '12.3, Absorption', version: 'DailyMed record updated 10 September 2026',
    url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610#section-12.3'
  },
  EU_XARELTO: {
    ingredients: ['digoxin', 'atorvastatin', 'omeprazole'],
    document: 'EMA Xarelto SmPC', section: '4.5, Other concomitant therapies, p. 63',
    version: '22 September 2026',
    url: 'https://www.ema.europa.eu/en/documents/product-information/xarelto-epar-product-information_en.pdf#page=63'
  }
};

const normalize = value => String(value ?? '').trim().toLowerCase();
const ingredientKey = value => normalize(value) === 'cyclosporine' ? 'ciclosporin' : normalize(value);
const confirmedOral = (route, confirmation) =>
  confirmation === true && typeof route === 'string' && normalize(route) === 'oral';

export function getScreenedOralPair(product, ingredient, route, routeConfirmed) {
  if (!confirmedOral(route, routeConfirmed) || typeof ingredient !== 'string' || !ingredient.trim()) return null;
  if (ingredientKey(ingredient) === 'digoxin' && Object.hasOwn(pradaxaDigoxinEvidence, product)) {
    return pradaxaDigoxinEvidence[product];
  }
  const namedPradaxaPair = pradaxaOtherPairEvidence[product]?.[ingredientKey(ingredient)];
  if (namedPradaxaPair) return namedPradaxaPair;
  const evidence = pairEvidence[product];
  return evidence?.ingredients.includes(ingredientKey(ingredient)) ? evidence : null;
}

export function eligibleInteractionModifier(policyId, entries) {
  const policy = policies[policyId];
  if (!policy || !Array.isArray(entries) || !entries.length) return null;
  const ingredients = [];
  for (const entry of entries) {
    const { ingredients: resolved, route, routeConfirmed } = entry ?? {};
    if (!confirmedOral(route, routeConfirmed) || !Array.isArray(resolved) ||
        resolved.length !== 1 || typeof resolved[0] !== 'string' || !resolved[0].trim()) return null;
    ingredients.push(ingredientKey(resolved[0]));
  }
  if (new Set(ingredients).size !== ingredients.length) return null;
  if (ingredients.some(name => !policy.modifiers.includes(name) && !getScreenedOralPair(policy.companionProduct, name, 'oral', true))) return null;
  const modifiers = ingredients.filter(name => policy.modifiers.includes(name));
  return modifiers.length === 1 ? modifiers[0] : null;
}
