// Synthetic-only integration. No prescribing rule, authorization, or patient output.
import {reviewBayerXareltoPlan, reviewBayerXareltoMedicationSet, bayerXareltoInteractionEvidence} from './indiaBayerXareltoReview.mjs';
import {analyzeNoacInteractions} from './medicationInteractionChecker.js';
export const BAYER_REVIEW_EXCLUSIONS=Object.freeze([
 ['activeBleeding','Clinically significant active bleeding'],['hypersensitivity','Rivaroxaban or excipient hypersensitivity'],['hepaticCoagulopathy','Hepatic disease with clinically relevant coagulopathy'],['pregnancy','Pregnancy'],['breastfeeding','Breastfeeding'],['prostheticValve','Prosthetic heart valve / recent TAVR'],['triplePositiveAps','Thrombotic triple-positive antiphospholipid syndrome'],['otherAnticoagulant','Concurrent anticoagulant outside separately reviewed transition'],['unresolvedBleedingRisk','Unresolved bleeding or procedural risk'],['unresolvedHepaticRisk','Unresolved hepatic risk']
].map(([key,label])=>Object.freeze({key,label})));
export function reviewBayerIntegratedPlan(input={}) {
 const base=reviewBayerXareltoPlan(input);
 const issues=base.status==='DOCUMENTARY_FIELDS_MATCH'?[]:[...base.issues];
 for(const {key,label} of BAYER_REVIEW_EXCLUSIONS) if(input.exclusions?.[key]!==false) issues.push(`${label}: exclusion not documented.`);
 if(input.medicationReconciliation!=='EMPTY_CONFIRMED'&&input.medicationReconciliation!=='COMPLETE')issues.push('Medication reconciliation not confirmed.');
 const meds=input.medications;
 if(['ACS','CAD','PAD'].includes(input.scope))issues.push('Vascular antiplatelet co-therapy needs separately adjudicated medication reconciliation; no integrated match enabled.');
 if(!Array.isArray(meds)||meds.length>30||(input.medicationReconciliation==='EMPTY_CONFIRMED'&&meds.length!==0)||(input.medicationReconciliation==='COMPLETE'&&meds.length===0))issues.push('Medication list and reconciliation disagree.');
 const ddi=reviewBayerXareltoMedicationSet({...input,sourceReviewed:input.fullInsertReviewed});
 if(ddi.status==='HELD'||ddi.unresolved||ddi.duplicates)issues.push('Medication identity, route, duplicates or source coverage unresolved.');
 // A named finding is not a disposition. Do not waive it on checkbox confirmation.
 if(ddi.findings.length)issues.push('Named interactions require independent adjudication; this comparison does not clear them.');
 return {...base,status:issues.length?'HELD':'SYNTHETIC_FIELDS_MATCH_REVIEW_REQUIRED',issues:issues.length?issues:['Selected synthetic fields match; independent full clinical review still required.'],interactionFindings:ddi.findings,screeningCompleted:false,candidate:null,dose:null,frequency:null,actionable:false,automatedPrescribing:false,requiresClinicianApproval:true};
}
export const DDI_AUDIT_PROFILES=Object.freeze([
 ['apixaban','PFIZER_INDIA_PI',true],['apixaban','SANOXABAN_DOCUMENT_ONLY',false],['rivaroxaban','RIVAXA',true],['rivaroxaban','BAYER_XARELTO_INDIA',false],['dabigatran','PRADAXA',false],['dabigatran','DABLEXA',false],['dabigatran','AFOGATRAN',false],['edoxaban','SUPEXA_OD_INDIA_PI',false]
].map(([drug,profile,configured])=>Object.freeze({drug,profile,configured})));
export const DDI_AUDIT_MEDICINES=Object.freeze(['ketoconazole','ritonavir','rifampicin','carbamazepine','phenytoin','dronedarone','verapamil','amiodarone','clarithromycin','erythromycin','fluconazole','cyclosporine','aspirin','clopidogrel','naproxen','warfarin','enoxaparin','digoxin','atorvastatin','synthetic-unclassified']);
export function auditIndiaDdiCoverage(){
 const rows=[];
 for(const {drug,profile,configured} of DDI_AUDIT_PROFILES) for(const ingredient of DDI_AUDIT_MEDICINES) for(const crcl of [25,40,70]) for(const route of ['Oral','Topical','Unknown']) {
  const r=analyzeNoacInteractions({anticoagulant:drug,regulatoryRegion:'INDIA',indication:'NVAF',crcl,medicationReconciliationStatus:'COMPLETE',medications:[{name:ingredient,route,routeConfirmed:route!=='Unknown'}],indiaProduct:{profile,currentLabelAndAuthorizationConfirmed:configured}});
  const bayerDocumentary=profile==='BAYER_XARELTO_INDIA'?bayerXareltoInteractionEvidence('INDIA','Rivaroxaban',profile,ingredient,route==='Oral'?'SYSTEMIC':route==='Topical'?'LOCAL':'UNKNOWN'):null;
  const named=r.alerts.filter(a=>a.code!=='INDIA_LABEL_CONFIRMATION_REQUIRED');
  rows.push({drug,profile,ingredient,crcl,route,configured,bayerDocumentary,screeningStatus:r.screeningStatus,coverageIssues:r.coverageIssues,findings:named.map(a=>({code:a.code,severity:a.severity,disposition:a.labelDisposition??null,sources:(a.evidenceRefs??[]).map(e=>({region:e.region,document:e.documentTitle??e.document??null,section:e.section??null,url:e.url??null}))})),clinicalReleaseVerified:false,actionable:false});
 }
 return {rows,clinicalReleaseVerified:false,actionable:false};
}
