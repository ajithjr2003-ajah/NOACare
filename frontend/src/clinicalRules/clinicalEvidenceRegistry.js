// Configuration inventory, not independent regulatory or clinical verification.
import { APixabanRules } from './apixabanRules.js';
import { RIVAROXABAN_SOURCES } from './rivaroxabanRules.js';
import { DABIGATRAN_SOURCES } from './dabigatranRules.js';
const rows = [
  ['USA','apixaban','FDA_US_PI',APixabanRules.sources.FDA_US_PI,true],
  ['EU','apixaban','EMA_EU_PI',APixabanRules.sources.EMA_EU_PI,true],
  ['INDIA','apixaban','PFIZER_INDIA_PI',APixabanRules.sources.PFIZER_INDIA_PI,true],
  ...['USA','EU','INDIA'].map(region => [region,'rivaroxaban',region === 'INDIA' ? 'RIVAXA' : 'XARELTO',RIVAROXABAN_SOURCES[region].title,true]),
  ...['USA','EU','INDIA'].map(region => [region,'dabigatran','PRADAXA',DABIGATRAN_SOURCES[region].title,region !== 'INDIA']),
  ['USA','edoxaban','SAVAYSA','Uploaded SAVAYSA US Prescribing Information',true],
  ['EU','edoxaban','LIXIANA','Uploaded EMA Lixiana Summary of Product Characteristics',true],
  ['INDIA','edoxaban','SUPEXA_OD_INDIA_PI','Zuventus Supexa OD manufacturer information, sections 4.1–4.5',false]
];
export const CLINICAL_EVIDENCE_REGISTRY = Object.freeze(rows.map(([region,drug,profile,document,configured]) => Object.freeze({region,drug,profile,document,configured,clinicalReleaseVerified:false,requiresClinicianApproval:true,status:configured ? 'CONFIGURED_PROTOTYPE' : document ? 'REFERENCE_ONLY' : 'EVIDENCE_PENDING'})));
export function getClinicalEvidence(region,drug) {
  return CLINICAL_EVIDENCE_REGISTRY.find(row => row.region === region && row.drug === drug) || null;
}
export function gateRegionalCandidate(result, region, drug, indiaProduct = null) {
  const evidence = getClinicalEvidence(region,drug);
  const candidate = result.candidate;
  if (!candidate) return {...result,evidence};
  const candidateRegion = String(candidate.region || '').trim().toUpperCase();
  const aliases = region === 'USA' ? ['USA','US','UNITED STATES'] : region === 'EU' ? ['EU','EEA','EUROPE','EUROPEAN UNION'] : ['INDIA','IN'];
  const source = candidate.sourceProfile;
  const sourceMatches = source === evidence?.profile || source === evidence?.document || (source && typeof source === 'object' && source.title === evidence?.document);
  const exactIndiaProduct = region !== 'INDIA' || (
    indiaProduct?.profile === evidence?.profile && indiaProduct.currentLabelAndAuthorizationConfirmed === true
  );
  if (exactIndiaProduct && evidence?.configured && aliases.includes(candidateRegion) && String(candidate.drug || '').trim().toLowerCase() === drug && sourceMatches) return {...result,evidence};
  return {...result,status:'MANUAL_REVIEW_REQUIRED',candidate:null,reason:'Regional evidence configuration or candidate provenance does not match. Candidate suppressed.',flags:[...(Array.isArray(result.flags) ? result.flags : []),{severity:'REVIEW',code:'REGIONAL_EVIDENCE_GATE',message:'Confirm exact regional product and evidence profile.'}],evidence,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true};
}
