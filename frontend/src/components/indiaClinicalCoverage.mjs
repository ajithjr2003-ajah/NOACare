import { indiaDoseHoldReview116 } from './indiaDoseHoldReview116.mjs';
import { indiaRegulatoryAdjudication109, indiaAuthorizationHold109 } from './indiaAuthorization109.mjs';
// Release-review inventory only. Never grants product eligibility or emits a regimen.
import { indiaEvidenceOptions } from './indiaEvidenceNavigator.js';
import { indiaEvidenceClosure } from './indiaEvidenceClosure.mjs';
import { indiaIndicationAllowed } from './indiaIndicationScope.mjs';
import { getClinicalEvidence } from '../clinicalRules/clinicalEvidenceRegistry.js';
import { BAYER_XARELTO_SCOPES, BAYER_XARELTO_SCOPE_LABELS, bayerXareltoEvidence } from './indiaBayerXareltoReview.mjs';
const DRUGS = Object.freeze(['apixaban','rivaroxaban','dabigatran','edoxaban']);
const BAYER = 'BAYER_XARELTO_INDIA';
const CORE_SCOPES = Object.freeze(['NVAF','DVT_INITIAL','DVT_CONTINUATION','PE_INITIAL','PE_CONTINUATION','VTE_EXTENDED','LVT','CARDIOVERSION','HIP','KNEE','ACS','CAD','PAD','PCI_NVAF']);
const configScopes = new Set(['NVAF','DVT_INITIAL','DVT_CONTINUATION','PE_INITIAL','PE_CONTINUATION','VTE_EXTENDED']);
const bayerCompare = new Set(['NVAF','DVT_INITIAL','DVT_CONTINUATION','HIP','KNEE','ACS','CAD','PAD']);
const diag = scope => scope.startsWith('DVT_') ? 'DVT' : scope.startsWith('PE_') ? 'PE' : ['CARDIOVERSION','PCI_NVAF'].includes(scope) ? 'NVAF' : scope;
const label = scope => BAYER_XARELTO_SCOPE_LABELS[scope] ?? ({PE_CONTINUATION:'PE continuation',LVT:'Left ventricular thrombus'})[scope] ?? scope;
export function indiaClinicalCoverage(region) {
 if (!['INDIA','IN'].includes(region)) return null;
 const products = DRUGS.flatMap(drug=>indiaEvidenceOptions('INDIA',drug).map(p=>({...p,drug})));
 products.push({id:BAYER,drug:'rivaroxaban',name:'Xarelto — Bayer India',document:'Manufacturer-supplied inserts; source details by strength',status:'Documentary only'});
 const rows = products.flatMap(product => CORE_SCOPES.map(scope => {
  const {id,drug,name,document} = product;
  const source = id===BAYER && Object.hasOwn(BAYER_XARELTO_SCOPES,scope) ? bayerXareltoEvidence('INDIA','Rivaroxaban',scope).source : null;
  const evidence = getClinicalEvidence('INDIA',drug);
  const configuredProduct = evidence?.configured===true && evidence.profile===id;
  const holds = (indiaEvidenceClosure('INDIA',drug,id)?.findings ?? []).map(f=>({id:f.id,reason:f.finding,required:f.required,section:f.section}));
  let state='SCOPE_NOT_ESTABLISHED',next='Verify current exact product indication and evidence; do not extrapolate.';
  if(scope==='LVT'){state='SPECIALIST_ONLY';next='No automatic dose or switch for LVT.';}
  else if(id===BAYER && source){
   if(bayerCompare.has(scope)){state='DOCUMENTARY_COMPARISON';next='Independent rule review, permission and safety validation; no clinical activation.';}
   else {state='EVIDENCE_HOLD';next=({PE_INITIAL:'Clarify acute PE indication in section 4.1.',VTE_EXTENDED:'Reconcile 10 mg presentation and individualized recurrence-risk selection.',PCI_NVAF:'Reconcile 10 mg presentation and obtain specialist antiplatelet review.',CARDIOVERSION:'Validate procedural and product-specific rules; only a single timing criterion is compared.'})[scope];}
  } else if(configuredProduct && configScopes.has(scope)){
   state='CONFIGURED_SCOPE_REVIEW';next='Existing prototype has indication/phase logic; exact product, patient gates and independent validation remain required.';
  } else if(configuredProduct && scope==='CARDIOVERSION' && drug==='apixaban'){
   state='CONFIGURED_SCOPE_REVIEW';next='Existing limited Eliquis initiation branch; not procedural clearance.';
  } else if(holds.length && ['NVAF','DVT_INITIAL','DVT_CONTINUATION','PE_INITIAL','PE_CONTINUATION','VTE_EXTENDED'].includes(scope)){
   state='EVIDENCE_HOLD';next='Resolve applicable product evidence discrepancies and obtain independent review.';
  }
  const adjudication=indiaRegulatoryAdjudication109({region:'INDIA',drug,profile:id,scope});
  const authorizationHold=indiaAuthorizationHold109({region:'INDIA',drug,profile:id,indication:diag(scope),treatmentPhase:scope==='VTE_EXTENDED'?'EXTENDED':'TREATMENT'});
  if(authorizationHold){state='EVIDENCE_HOLD';next=authorizationHold.message;holds.push({id:authorizationHold.code,reason:authorizationHold.message,required:'Obtain current exact-product PE permission and reconciled PI.',section:authorizationHold.section});}
  const evidenceReview116=state==='EVIDENCE_HOLD'?indiaDoseHoldReview116('INDIA',id,scope):null;
  // Extended prevention is represented within existing DVT/PE assessment, not a separate diagnosis.
  const diagnosisAvailable=scope==='VTE_EXTENDED'?indiaIndicationAllowed('INDIA','DVT')&&indiaIndicationAllowed('INDIA','PE'):indiaIndicationAllowed('INDIA',diag(scope));
  return {id:`${id}:${scope}`,product:id,name,drug,scope,label:label(scope),state,diagnosisAvailable,document:source?`${source.strength}; ${source.revision}; ${source.section}`:document,sourceSha256:source?.sha256??null,holds:holds.map(h=>({...h})),next,adjudication,evidenceReview116,clinicalReleaseVerified:false,actionable:false,candidate:null};
 }));
 return {region:'INDIA',products:products.length,drugs:DRUGS.length,scopes:CORE_SCOPES.length,rows,clinicalReleaseVerified:false,databaseApply:'LOCKED',actionable:false};
}
