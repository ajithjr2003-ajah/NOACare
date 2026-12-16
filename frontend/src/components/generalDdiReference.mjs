import { analyzeNoacInteractions } from './medicationInteractionChecker.js';
import { canonicalInteractionIngredient, ddiSelectorInventory } from './interactionKnowledgeBase.js';
import { indiaRouteIssue, verifiedIndiaInteraction } from './indiaDdiEvidence91.mjs';
import { bayerXareltoInteractionEvidence, BAYER_XARELTO_SOURCES } from './indiaBayerXareltoReview.mjs';

export const REFERENCE_NOACS = Object.freeze(['Apixaban', 'Rivaroxaban', 'Dabigatran', 'Edoxaban']);
export const REFERENCE_ROUTES = Object.freeze(['unknown', 'oral', 'intravenous', 'subcutaneous', 'intramuscular', 'topical']);
const extras = ['acenocoumarol', 'diltiazem', 'fluconazole', 'digoxin', 'atorvastatin', 'midazolam', 'omeprazole', 'pantoprazole', 'atenolol', 'famotidine', 'unfractionated heparin'];
export const REFERENCE_MEDICINES = Object.freeze([...new Set([...Object.values(ddiSelectorInventory.classes).flat().map(m=>m.name), ...extras])].sort((a,b)=>a.localeCompare(b)));
const contextCodes = new Set(['CRCL_MISSING','INDIA_LABEL_CONFIRMATION_REQUIRED','REGION_NOT_SELECTED']);
const rank = {critical:5,block:5,high:4,warning:3,review:2,info:1};
const canonical = name => {
  const id = canonicalInteractionIngredient(name);
  return id === 'unfractionatedheparin' ? 'heparin' : id === 'dabigatranetexilate' ? 'dabigatran' : id;
};
export function referenceMedicine(name, route='unknown') {
  if (typeof name !== 'string' || !name.trim() || !/\p{L}/u.test(name) || name.length > 100 || !/^[\p{L}\p{N} .'’()\-]+$/u.test(name) || !REFERENCE_ROUTES.includes(route)) throw new Error('Enter one generic ingredient name and a valid reference route.');
  const clean = name.trim();
  return {name:clean, route, id:canonical(clean)};
}
function evidenceAlert(finding, name) {
  const s=finding.source;
  return {code:finding.code, title:`${s.title} — documentary reference`, severity:finding.severity, medicine:name, explanation:finding.mechanism, evidenceRefs:[{sourceId:finding.code,region:'INDIA',documentTitle:s.title,section:s.section,version:s.version,url:s.url,verificationStatus:'primary_label_checked'}]};
}
export function lookupGeneralDdi(noac, entries) {
  if (!REFERENCE_NOACS.includes(noac) || !Array.isArray(entries) || entries.length<1 || entries.length>20) throw new Error('Select a NOAC and 1–20 ingredients.');
  const meds=entries.map(m=>referenceMedicine(m?.name,m?.route));
  if(new Set(meds.map(m=>m.id)).size!==meds.length) throw new Error('Remove duplicate active ingredients before checking.');
  const drug=noac.toLowerCase();
  const pairs=meds.map(m=>{
    const name=m.id==='heparin'?'heparin':m.id==='dabigatran'?'dabigatran':m.name;
    // A route selection describes a hypothetical reference pair, not a reconciled patient record.
    const routeIssue=indiaRouteIssue(m.id,m.route,m.route!=='unknown');
    const route=m.route==='unknown'||routeIssue?'':m.route;
    const result=analyzeNoacInteractions({anticoagulant:noac,regulatoryRegion:'INDIA',medications:[{name,route,routeConfirmed:Boolean(route)}],
      ...(drug==='dabigatran'?{indiaProduct:{profile:'DABLEXA'}}:{})});
    const findings=result.alerts.filter(a=>!contextCodes.has(a.code)&&a.code!=='MEDICINE_NOT_CLASSIFIED');
    // Read-only access to existing documentary functions; never attest current product authorization.
    const profile=drug==='apixaban'?'PFIZER_INDIA_PI':drug==='rivaroxaban'?'RIVAXA':null;
    const doc=profile&&verifiedIndiaInteraction(profile,m.id,route==='oral','');
    if(doc) findings.push(evidenceAlert(doc,m.name));
    if(drug==='rivaroxaban') {
      const systemic=['oral','intravenous','subcutaneous','intramuscular'].includes(route);
      const bayer=bayerXareltoInteractionEvidence('INDIA',noac,'BAYER_XARELTO_INDIA',name,systemic?'SYSTEMIC':'UNKNOWN');
      if(bayer) findings.push({code:'REFERENCE_BAYER_'+(bayer.code||'DOCUMENT'),title:'Bayer India Xarelto 15/20 mg — documentary reference',medicine:m.name,severity:bayer.severity||'review',explanation:bayer.finding,evidenceRefs:[{sourceId:'BAYER-XARELTO-15-20',region:'INDIA',documentTitle:'Bayer Xarelto India 15/20 mg insert',section:bayer.section,version:BAYER_XARELTO_SOURCES.therapeutic.revision,verificationStatus:'independent_review_pending'}]});
    }
    findings.sort((a,b)=>(rank[b.severity]||0)-(rank[a.severity]||0));
    return {name:m.name,route:m.route,findings:findings.map(a=>({code:a.code,title:a.title,severity:a.severity,explanation:a.explanation,evidenceRefs:a.evidenceRefs||[]})),status:findings.length?'POTENTIAL_REFERENCE_FINDINGS':'NOT_CLASSIFIED',routeLimited:!route||route==='topical',routeConflict:routeIssue==='INDIA_EXPOSURE_ROUTE_CONFLICT',coverageIssues:result.coverageIssues};
  });
  return {noac,region:'INDIA',pairs,ruleVersion: '2.4.0-IN92',referenceOnly:true,actionable:false,screeningCompleted:false,requiresClinicianApproval:true};
}
