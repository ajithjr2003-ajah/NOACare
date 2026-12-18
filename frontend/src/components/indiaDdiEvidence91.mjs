const eli = {
  title: 'Pfizer India Eliquis PI',
  url: 'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028',
  version: 'LPDELI042025'
};
const riv = {
  title: 'Abbott India Rivaxa PI',
  url: 'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf',
  version: '5.0, 30 May 2024'
};
const inducers = new Set(['rifampicin','rifampin','phenytoin','carbamazepine','phenobarbital','phenobarbitone','stjohnswort']);
const antidepressants = new Set(['sertraline','citalopram','escitalopram','fluoxetine','paroxetine','fluvoxamine','duloxetine','venlafaxine','desvenlafaxine']);
const products = new Map([['PFIZER_INDIA_PI',eli],['RIVAXA',riv]]);

// A phase label alone is not proof of completed initial treatment. Keep all
// strong-induction findings non-informational, including recurrence prevention.
export function indiaEliquisInducerPhase(indication, context={}) {
  const vte = ['dvt','pe','vte','dvt/pe','dvt_pe','dvtpe'].includes(indication);
  if (!vte) return ['nvaf','af','atrialfibrillation','nonvalvularaf'].includes(indication) ? 'NVAF' : 'UNRESOLVED';
  const months = context.completedTreatmentMonths;
  const validMonths = (typeof months==='number'||typeof months==='string'&&/^\d+(?:\.\d+)?$/.test(months.trim())) && Number.isFinite(Number(months)) && Number(months)>=6 && Number(months)<=120;
  if (context.treatmentPhase==='EXTENDED' && context.priorVteTreatmentCompleted==='Yes' && validMonths) return 'EXTENDED';
  if (context.treatmentPhase==='TREATMENT') return 'TREATMENT';
  return 'UNRESOLVED';
}
export const indiaSystemicDualInhibitor = (ingredient, route, confirmed) => confirmed===true && typeof route==='string' && ['oral','intravenous'].includes(route.trim().toLowerCase()) && ['ketoconazole','itraconazole','voriconazole','posaconazole','ritonavir'].includes(ingredient);
export function verifiedIndiaInteraction(profile, ingredient, oral, indication, context={}) {
  const product = products.get(profile);
  if (!product || !oral) return null;
  const isEliquis = product === eli;
  const finding = (code, disposition, severity, page, mechanism, management) => ({
    code, disposition, severity, mechanism, management,
    source: { ...product, section: '4.5, p. '+page, url: product.url+'#page='+page }
  });
  if (inducers.has(ingredient)) {
    const vte = ['dvt','pe','vte','dvt/pe','dvt_pe','dvtpe'].includes(indication);
    const phase=indiaEliquisInducerPhase(indication,context);
    if(isEliquis&&phase==='EXTENDED')return finding('INDIA91_INDUCER','CAUTION_EXTENDED_PREVENTION_REVIEW','high',9,
      'Strong induction may lower apixaban exposure; the Indian label distinguishes recurrence prevention from active treatment.',
      'Review recurrence and bleeding risk, exact product, exposure and alternatives with the prescriber. No compensatory dose increase or combination clearance.');
    return finding('INDIA91_INDUCER', isEliquis&&vte?'AVOID_DURING_VTE_TREATMENT':'REVIEW_REDUCED_EXPOSURE',
      isEliquis&&vte?'high':'review', isEliquis?9:8,
      'Induction of drug elimination can lower anticoagulant exposure and increase thrombotic risk.',
      isEliquis&&vte?'The insert advises against systemic strong inducers during DVT/PE treatment. If phase is unverified, retain this precaution until independently reconciled.'
        :'Review alternatives and thrombosis monitoring with the prescriber. No compensatory dose increase.');
  }
  if (!isEliquis && ingredient === 'clarithromycin') return finding(
    'INDIA91_RIVAXA_CLARITHROMYCIN','REVIEW_INCREASED_EXPOSURE','review',7,
    'CYP3A4 and P-gp inhibition increases rivaroxaban exposure. The label highlights high-risk patients.',
    'Confirm renal function, bleeding risk and other medicines. No dose change derived from this finding.');
  if (antidepressants.has(ingredient)) return finding(
    'INDIA91_ANTIDEPRESSANT','REVIEW_BLEEDING','review',isEliquis?10:8,
    'SSRI or SNRI platelet effects can add to anticoagulant-associated bleeding.',
    'Review concurrent antiplatelets, NSAIDs and bleeding history. Assess symptoms and hemoglobin as clinically indicated.');
  if (isEliquis && ingredient==='digoxin') return finding(
    'INDIA91_ELIQUIS_DIGOXIN','DIRECTIONAL_PK_ONLY','review',11,
    'The study in the Indian PI describes the effect of apixaban on digoxin exposure.',
    'Confirm the reverse direction and full regimen. The finding supports no automatic dose or screening clearance.');
  return null;
}

export function indiaRouteIssue(ingredient, route, confirmed) {
  if (typeof route!=='string'||confirmed!==true||!['oral','intravenous','subcutaneous','intramuscular','topical'].includes(route.trim().toLowerCase())) return 'INDIA_EXPOSURE_ROUTE_UNVERIFIED';
  const normalized=route.trim().toLowerCase();
  if (['enoxaparin','dalteparin','fondaparinux','heparin','unfractionatedheparin'].includes(ingredient)&&['oral','topical'].includes(normalized)) return 'INDIA_EXPOSURE_ROUTE_CONFLICT';
  return null;
}
