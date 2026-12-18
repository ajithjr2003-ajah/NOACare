// Product-label criteria and explicitly identified Indian expert-guidance comparisons. No treatment authorization or scheduling.
const FDA_ELIQUIS = 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf#page=6';
const FDA_SAVAYSA = 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66';
const FDA_XARELTO = 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610';
const FDA_PRADAXA = 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9';
const EMA_LIXIANA = 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=5';
const EMA_ELIQUIS = 'https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf#page=38';
const EMA_XARELTO = 'https://www.ema.europa.eu/en/documents/product-information/xarelto-epar-product-information_en.pdf#page=88';
const EMA_PRADAXA = 'https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=75';
const INDIA_RIVAXA = 'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf#page=3';
const INDIA_ELIQUIS = 'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=3';

const INDIA_AFOGATRAN = 'https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf#page=4';
const afogatran = { brand: 'Afogatran', strengths: [110, 150], form: 'capsule' };

export const isIndiaAfogatranCriterion = rule => Boolean(rule?.region === 'INDIA' && rule.id.startsWith('IN_AFOGATRAN_'));
const eliquis = { brand: 'Eliquis', strengths: [2.5, 5], form: 'tablet' };
const lixiana = { brand: 'Lixiana', strengths: [30, 60], form: 'tablet' };
const savaysa = { brand: 'Savaysa', strengths: [30, 60], form: 'tablet' };
const xarelto = { brand: 'Xarelto', strengths: [15, 20], form: 'tablet' };
const usXarelto = { ...xarelto, strengths: [10, 15, 20] };
const pradaxa = { brand: 'Pradaxa', strengths: [110, 150], form: 'capsule' };
const usPradaxa = { ...pradaxa, strengths: [75, 150] };

const rivaxa = { brand: 'Rivaxa', strengths: [10, 15, 20], form: 'tablet' };

// Partial timing criteria only; no fondaparinux dose or complete transition.
export const isIndiaFondaparinuxCriterion = rule => Boolean(rule?.region === 'INDIA' && rule.id.startsWith('IN_FONDA_'));
const supexa = { brand: 'Supexa OD', strengths: [30, 60], form: 'tablet' };
const INDIA_SUPEXA = 'https://www.zuventus.com/products/supexa-od-15-tablets';
export const isIndiaSupexaCriterion = rule => Boolean(rule?.region === 'INDIA' && rule.id.startsWith('IN_SUPEXA_'));
// Only these parenteral comparisons are additionally scoped to adult DVT/PE.
export const isIndiaSupexaVteCriterion = rule => isIndiaSupexaCriterion(rule) && ['IN_SUPEXA_FROM_LMWH','IN_SUPEXA_FROM_UFH','IN_SUPEXA_TO_PARENTERAL','IN_SUPEXA_FROM_FONDA','IN_SUPEXA_TO_FONDA'].includes(rule.id);
export const isIndiaSupexaFondaCriterion = rule => isIndiaSupexaCriterion(rule) && ['IN_SUPEXA_FROM_FONDA','IN_SUPEXA_TO_FONDA'].includes(rule.id);
export const isIndiaOralGuidanceCriterion = rule => Boolean(rule?.region === 'INDIA' && rule.id.startsWith('IN_EXPERT_ORAL_'));
export const isIndiaUfhGuidanceCriterion = rule => Boolean(rule?.region === 'INDIA' && rule.id === 'IN_EXPERT_UFH_TO_API');
export const isIndiaExpertGuidanceCriterion = rule => isIndiaOralGuidanceCriterion(rule) || isIndiaUfhGuidanceCriterion(rule);
export const isIndiaAfogatranFondaCriterion = rule => isIndiaAfogatranCriterion(rule) && ['IN_AFOGATRAN_FROM_FONDA','IN_AFOGATRAN_TO_FONDA'].includes(rule.id);
const INDIA_ORAL_GUIDANCE = 'https://doi.org/10.1007/s40119-022-00254-w';
const specs = [
  ['IN_EXPERT_UFH_TO_API', 'INDIA', ['UFH'], ['Apixaban'], eliquis, 'stop120', INDIA_ORAL_GUIDANCE, 'Singh et al., Cardiol Ther 2022;11:49–79, Table 11, p.68 (expert guidance; not product-specific IV timing)'],
  ['IN_AFOGATRAN_FROM_FONDA', 'INDIA', ['Fondaparinux'], ['Dabigatran'], afogatran, 'next120', INDIA_AFOGATRAN, 'Torrent AFOGATRAN §4.2 p.4; §4.3 p.7 (parenteral class comparison, not fondaparinux authorization)'],
  ['IN_AFOGATRAN_TO_FONDA', 'INDIA', ['Dabigatran'], ['Fondaparinux'], afogatran, 'minimum720', INDIA_AFOGATRAN, 'Torrent AFOGATRAN §4.2 p.4; §4.3 p.7 (parenteral class comparison, not fondaparinux authorization)', 'source'],
  ['IN_EXPERT_ORAL_API', 'INDIA', ['Apixaban'], ['Dabigatran','Rivaroxaban'], eliquis, 'next', INDIA_ORAL_GUIDANCE, 'Singh et al., Cardiol Ther 2022;11:49–79, Table 11, p.68 (expert guidance, not Indian product label)', 'source'],
  ['IN_EXPERT_ORAL_RIV', 'INDIA', ['Rivaroxaban'], ['Apixaban','Dabigatran'], rivaxa, 'next', INDIA_ORAL_GUIDANCE, 'Singh et al., Cardiol Ther 2022;11:49–79, Table 11, p.68 (expert guidance, not Indian product label)', 'source'],
  ['IN_EXPERT_ORAL_DAB', 'INDIA', ['Dabigatran'], ['Apixaban','Rivaroxaban'], afogatran, 'next', INDIA_ORAL_GUIDANCE, 'Singh et al., Cardiol Ther 2022;11:49–79, Table 11, p.68 (expert guidance, not Indian product label)', 'source'],
  ['IN_SUPEXA_FROM_FONDA', 'INDIA', ['Fondaparinux'], ['Edoxaban'], supexa, 'next', INDIA_SUPEXA, 'Zuventus Supexa OD §4.2 Table 2 part a'],
  ['IN_SUPEXA_TO_FONDA', 'INDIA', ['Edoxaban'], ['Fondaparinux'], supexa, 'next', INDIA_SUPEXA, 'Zuventus Supexa OD §4.2 Table 2 part b; §4.3 heparin derivatives', 'source'],
  ['IN_AFOGATRAN_TO_VKA_RENAL', 'INDIA', ['Dabigatran'], ['Warfarin'], afogatran, 'warfarinRenal', INDIA_AFOGATRAN, 'Torrent AFOGATRAN §4.2, p.4', 'source'],
  ['IN_SUPEXA_TO_VKA_BRIDGE', 'INDIA', ['Edoxaban'], ['Warfarin'], supexa, 'warfarinBridge', INDIA_SUPEXA, 'Zuventus Supexa OD §4.2 Table 2 part b (parenteral option only)', 'source'],
  ['IN_SUPEXA_FROM_VKA', 'INDIA', ['Warfarin'], ['Edoxaban'], supexa, 'inr', INDIA_SUPEXA, 'Zuventus Supexa OD §4.2 Table 2 part a'],
  ['IN_SUPEXA_FROM_ORAL', 'INDIA', ['Apixaban','Rivaroxaban','Dabigatran'], ['Edoxaban'], supexa, 'next', INDIA_SUPEXA, 'Zuventus Supexa OD §4.2 Table 2 part a'],
  ['IN_SUPEXA_FROM_LMWH', 'INDIA', ['LMWH'], ['Edoxaban'], supexa, 'next', INDIA_SUPEXA, 'Zuventus Supexa OD §4.2 Table 2 part a'],
  ['IN_SUPEXA_FROM_UFH', 'INDIA', ['UFH'], ['Edoxaban'], supexa, 'stop240', INDIA_SUPEXA, 'Zuventus Supexa OD §4.2 Table 2 part a'],
  ['IN_SUPEXA_TO_ORAL', 'INDIA', ['Edoxaban'], ['Apixaban','Rivaroxaban','Dabigatran'], supexa, 'next', INDIA_SUPEXA, 'Zuventus Supexa OD §4.2 Table 2 part b', 'source'],
  ['IN_SUPEXA_TO_PARENTERAL', 'INDIA', ['Edoxaban'], ['UFH','LMWH'], supexa, 'next', INDIA_SUPEXA, 'Zuventus Supexa OD §4.2 Table 2 part b', 'source'],
  ['IN_AFOGATRAN_FROM_VKA', 'INDIA', ['Warfarin'], ['Dabigatran'], afogatran, 'inr', INDIA_AFOGATRAN, 'Torrent AFOGATRAN §4.2, p.4'],
  ['IN_AFOGATRAN_FROM_LMWH', 'INDIA', ['LMWH'], ['Dabigatran'], afogatran, 'next120', INDIA_AFOGATRAN, 'Torrent AFOGATRAN §4.2, p.4'],
  ['IN_AFOGATRAN_FROM_UFH', 'INDIA', ['UFH'], ['Dabigatran'], afogatran, 'stop0', INDIA_AFOGATRAN, 'Torrent AFOGATRAN §4.2, p.4'],
  ['IN_AFOGATRAN_TO_PARENTERAL', 'INDIA', ['Dabigatran'], ['UFH','LMWH'], afogatran, 'minimum720', INDIA_AFOGATRAN, 'Torrent AFOGATRAN §4.2, p.4', 'source'],
  ['IN_FONDA_TO_ELIQUIS', 'INDIA', ['Fondaparinux'], ['Apixaban'], eliquis, 'next', INDIA_ELIQUIS, 'Pfizer India Eliquis §4.2, p.3'],
  ['IN_FONDA_TO_RIVAXA', 'INDIA', ['Fondaparinux'], ['Rivaroxaban'], rivaxa, 'next120', INDIA_RIVAXA, 'Abbott Rivaxa §4.2, p.3'],
  ['IN_FONDA_FROM_ELIQUIS', 'INDIA', ['Apixaban'], ['Fondaparinux'], eliquis, 'next', INDIA_ELIQUIS, 'Pfizer India Eliquis §4.2, p.3', 'source'],
  ['IN_FONDA_FROM_RIVAXA', 'INDIA', ['Rivaroxaban'], ['Fondaparinux'], rivaxa, 'next', INDIA_RIVAXA, 'Abbott Rivaxa §4.2, p.3', 'source'],
  ['IN_RIVAXA_TO_VKA_INR', 'INDIA', ['Rivaroxaban'], ['Warfarin'], rivaxa, 'warfarinXarelto', INDIA_RIVAXA, 'Abbott Rivaxa §4.2', 'source'],
  ['IN_VKA_TO_RIVAXA_VTE_INR', 'INDIA', ['Warfarin'], ['Rivaroxaban'], rivaxa, 'inr', INDIA_RIVAXA, 'Abbott Rivaxa §4.2'],
  ['IN_RIVAXA_TO_PARENTERAL', 'INDIA', ['Rivaroxaban'], ['UFH', 'LMWH'], rivaxa, 'next', INDIA_RIVAXA, 'Abbott Rivaxa §4.2', 'source'],
  ['IN_LMWH_TO_RIVAXA', 'INDIA', ['LMWH'], ['Rivaroxaban'], rivaxa, 'next120', INDIA_RIVAXA, 'Abbott Rivaxa §4.2'],
  ['IN_UFH_TO_RIVAXA', 'INDIA', ['UFH'], ['Rivaroxaban'], rivaxa, 'stop0', INDIA_RIVAXA, 'Abbott Rivaxa §4.2'],
  ['US_ELIQUIS_TO_VKA_BRIDGE', 'USA', ['Apixaban'], ['Warfarin'], eliquis, 'warfarinBridge', FDA_ELIQUIS, 'US Eliquis §2.5', 'source'],
  ['US_XARELTO_TO_VKA_BRIDGE', 'USA', ['Rivaroxaban'], ['Warfarin'], usXarelto, 'warfarinBridge', FDA_XARELTO, 'US Xarelto §2.3', 'source'],
  ['US_PRADAXA_TO_VKA_RENAL', 'USA', ['Dabigatran'], ['Warfarin'], usPradaxa, 'warfarinRenal', FDA_PRADAXA, 'US Pradaxa §2.6', 'source'],
  ['EU_PRADAXA_TO_VKA_RENAL', 'EU', ['Dabigatran'], ['Warfarin'], pradaxa, 'warfarinRenal', EMA_PRADAXA, 'EMA Pradaxa §4.2', 'source'],
  ['EU_ELIQUIS_TO_VKA_INR', 'EU', ['Apixaban'], ['Warfarin'], eliquis, 'warfarinEliquis', EMA_ELIQUIS, 'EMA Eliquis §4.2', 'source'],
  ['IN_ELIQUIS_TO_VKA_INR', 'INDIA', ['Apixaban'], ['Warfarin'], eliquis, 'warfarinEliquis', INDIA_ELIQUIS, 'Pfizer India Eliquis §4.2', 'source'],
  ['EU_XARELTO_TO_VKA_INR', 'EU', ['Rivaroxaban'], ['Warfarin'], xarelto, 'warfarinXarelto', EMA_XARELTO, 'EMA Xarelto §4.2', 'source'],
  ['EU_XARELTO_TO_PARENTERAL', 'EU', ['Rivaroxaban'], ['UFH', 'LMWH'], xarelto, 'next', EMA_XARELTO, 'EMA Xarelto §4.2', 'source'],
  ['US_SAVAYSA_TO_VKA_BRIDGE', 'USA', ['Edoxaban'], ['Warfarin'], savaysa, 'warfarinBridge', FDA_SAVAYSA, 'US Savaysa §2.4', 'source'],
  ['EU_LIXIANA_TO_VKA_BRIDGE', 'EU', ['Edoxaban'], ['Warfarin'], lixiana, 'warfarinBridge', EMA_LIXIANA, 'EMA Lixiana §4.2 Table 2', 'source'],
  ['US_SAVAYSA_TO_PARENTERAL', 'USA', ['Edoxaban'], ['UFH', 'LMWH'], savaysa, 'next', FDA_SAVAYSA, 'US Savaysa §2.4', 'source'],
  ['EU_LIXIANA_TO_PARENTERAL', 'EU', ['Edoxaban'], ['UFH', 'LMWH'], lixiana, 'next', EMA_LIXIANA, 'EMA Lixiana §4.2 Table 2', 'source'],
  ['EU_FONDAPARINUX_TO_LIXIANA', 'EU', ['Fondaparinux'], ['Edoxaban'], lixiana, 'next', EMA_LIXIANA, 'EMA Lixiana §4.2 Table 2'],
  ['US_TO_PRADAXA_LMWH', 'USA', ['LMWH'], ['Dabigatran'], usPradaxa, 'next120', FDA_PRADAXA, 'US Pradaxa §2.7'],
  ['US_TO_PRADAXA_UFH', 'USA', ['UFH'], ['Dabigatran'], usPradaxa, 'stop0', FDA_PRADAXA, 'US Pradaxa §2.7'],
  ['EU_LIXIANA_TO_ORAL_NEXT', 'EU', ['Edoxaban'], ['Apixaban', 'Dabigatran', 'Rivaroxaban'], lixiana, 'next', EMA_LIXIANA, 'EMA Lixiana §4.2 Table 2', 'source'],
  ['US_SAVAYSA_TO_ORAL_NEXT', 'USA', ['Edoxaban'], ['Apixaban', 'Dabigatran', 'Rivaroxaban'], savaysa, 'next', FDA_SAVAYSA, 'US Savaysa §2.4', 'source'],
  ['EU_ELIQUIS_TO_UFH', 'EU', ['Apixaban'], ['UFH'], eliquis, 'next', EMA_ELIQUIS, 'EMA Eliquis §4.2', 'source'],
  ['IN_ELIQUIS_TO_UFH', 'INDIA', ['Apixaban'], ['UFH'], eliquis, 'next', INDIA_ELIQUIS, 'Pfizer India Eliquis §4.2', 'source'],
  ['US_ELIQUIS_TO_UFH', 'USA', ['Apixaban'], ['UFH'], eliquis, 'next', FDA_ELIQUIS, 'US Eliquis §2.5', 'source'],
  ['EU_ELIQUIS_TO_LMWH', 'EU', ['Apixaban'], ['LMWH'], eliquis, 'next', EMA_ELIQUIS, 'EMA Eliquis §4.2', 'source'],
  ['IN_ELIQUIS_TO_LMWH', 'INDIA', ['Apixaban'], ['LMWH'], eliquis, 'next', INDIA_ELIQUIS, 'Pfizer India Eliquis §4.2', 'source'],
  ['US_ELIQUIS_NEXT', 'USA', ['Apixaban'], ['Dabigatran', 'Edoxaban', 'Rivaroxaban', 'LMWH'], eliquis, 'next', FDA_ELIQUIS, 'US Eliquis §2.5', 'source'],
  ['US_TO_ELIQUIS_NEXT', 'USA', ['Dabigatran', 'Edoxaban', 'Rivaroxaban', 'LMWH'], ['Apixaban'], eliquis, 'next', FDA_ELIQUIS, 'US Eliquis §2.5'],
  ['US_TO_SAVAYSA_NEXT', 'USA', ['Apixaban', 'Dabigatran', 'Rivaroxaban', 'LMWH'], ['Edoxaban'], savaysa, 'next', FDA_SAVAYSA, 'US Savaysa §2.4'],
  ['US_TO_SAVAYSA_UFH', 'USA', ['UFH'], ['Edoxaban'], savaysa, 'stop240', FDA_SAVAYSA, 'US Savaysa §2.4'],
  ['US_TO_XARELTO_NEXT', 'USA', ['LMWH', 'Dabigatran'], ['Rivaroxaban'], usXarelto, 'next120', FDA_XARELTO, 'US Xarelto §2.3'],
  ['US_TO_XARELTO_UFH', 'USA', ['UFH'], ['Rivaroxaban'], usXarelto, 'stop0', FDA_XARELTO, 'US Xarelto §2.3'],
  ['US_XARELTO_TO_RAPID_ONSET', 'USA', ['Rivaroxaban'], ['Dabigatran', 'UFH', 'LMWH'], usXarelto, 'next', FDA_XARELTO, 'US Xarelto §2.3', 'source'],
  ['EU_TO_XARELTO_LMWH', 'EU', ['LMWH'], ['Rivaroxaban'], xarelto, 'next120', EMA_XARELTO, 'EMA Xarelto §4.2'],
  ['EU_TO_XARELTO_UFH', 'EU', ['UFH'], ['Rivaroxaban'], xarelto, 'stop0', EMA_XARELTO, 'EMA Xarelto §4.2'],
  ['EU_TO_PRADAXA_LMWH', 'EU', ['LMWH'], ['Dabigatran'], pradaxa, 'next120', EMA_PRADAXA, 'EMA Pradaxa §4.2'],
  ['EU_TO_PRADAXA_UFH', 'EU', ['UFH'], ['Dabigatran'], pradaxa, 'stop0', EMA_PRADAXA, 'EMA Pradaxa §4.2'],
  ['EU_TO_ELIQUIS_LMWH', 'EU', ['LMWH'], ['Apixaban'], eliquis, 'next', EMA_ELIQUIS, 'EMA Eliquis §4.2'],
  ['IN_TO_ELIQUIS_LMWH', 'INDIA', ['LMWH'], ['Apixaban'], eliquis, 'next', INDIA_ELIQUIS, 'Pfizer India Eliquis §4.2'],
  ['US_PRADAXA_PARENTERAL', 'USA', ['Dabigatran'], ['UFH', 'LMWH'], usPradaxa, 'renalMinimum', FDA_PRADAXA, 'US Pradaxa §2.7', 'source'],
  ['EU_PRADAXA_PARENTERAL', 'EU', ['Dabigatran'], ['UFH', 'LMWH'], pradaxa, 'minimum720', EMA_PRADAXA, 'EMA Pradaxa §4.2', 'source'],
  ['EU_ELIQUIS_VKA_INR', 'EU', ['Warfarin'], ['Apixaban'], eliquis, 'inr', EMA_ELIQUIS, 'EMA Eliquis §4.2'],
  ['EU_XARELTO_VKA_INR', 'EU', ['Warfarin'], ['Rivaroxaban'], xarelto, 'inr', EMA_XARELTO, 'EMA Xarelto §4.2'],
  ['EU_PRADAXA_VKA_INR', 'EU', ['Warfarin'], ['Dabigatran'], pradaxa, 'inr', EMA_PRADAXA, 'EMA Pradaxa §4.2']
].map(([id, region, from, to, product, mode, url, label, verifySide = 'target']) =>
  Object.freeze({ id, region, from, to, product, mode, url, label, verifySide }));

export function canonicalSwitchAgent(value) {
  const name = typeof value === 'string' ? value.trim().toLowerCase() : '';
  const alias = {
    'unfractionated heparin (ufh)': 'UFH', 'low-molecular-weight heparin (lmwh)': 'LMWH',
    warfarin: 'Warfarin', coumadin: 'Warfarin', ufh: 'UFH', lmwh: 'LMWH', fondaparinux: 'Fondaparinux',
    apixaban: 'Apixaban', eliquis: 'Apixaban', dabigatran: 'Dabigatran', pradaxa: 'Dabigatran',
    rivaroxaban: 'Rivaroxaban', xarelto: 'Rivaroxaban', edoxaban: 'Edoxaban', lixiana: 'Edoxaban', savaysa: 'Edoxaban'
  };
  return Object.hasOwn(alias, name) ? alias[name] : typeof value === 'string' ? value.trim() : '';
}

export function getAdditionalSwitchCriterion(region, from, to) {
  const current = canonicalSwitchAgent(from);
  const target = canonicalSwitchAgent(to);
  const matches = specs.filter(rule => rule.region === region && rule.from.includes(current) && rule.to.includes(target));
  return matches.find(rule => rule.verifySide === 'target') || matches[0] || null;
}

export function matchSwitchPresentation(rule, brand, presentation) {
  if (typeof brand !== 'string' || typeof presentation !== 'string') return null;
  const name = brand.trim().toLowerCase();
  const brands = rule.region === 'INDIA' && rule.product.brand === 'Eliquis' ? ['eliquis', 'pfizer india eliquis'] : [rule.product.brand.toLowerCase()];
  const value = presentation.trim().toLowerCase();
  const match = /^([0-9]+(?:\.[0-9]+)?)\s*mg\s+(.+)$/.exec(value);
  const forms = rule.product.form === 'capsule' ? /^(?:hard )?capsules?$/ : /^(?:film[- ]coated )?tablets?$/;
  return brands.includes(name) && match && forms.test(match[2]) && rule.product.strengths.includes(Number(match[1]))
    ? Number(match[1]) : null;
}
