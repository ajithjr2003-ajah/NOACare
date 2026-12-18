import { indiaEvidenceOptions } from './indiaEvidenceNavigator.js';
import { BAYER_XARELTO_SOURCES } from './indiaBayerXareltoReview.mjs';
const drugs=['apixaban','rivaroxaban','dabigatran','edoxaban'];
export const DOCUMENTS=Object.freeze([
 ...drugs.flatMap(drug=>indiaEvidenceOptions('INDIA',drug).map(r=>({id:r.id,title:r.name,category:'Indian product evidence',drug,revision:r.document,scope:r.status,note:r.note,url:r.url}))),
 ...Object.entries(BAYER_XARELTO_SOURCES).map(([key,r])=>({id:'BAYER_'+key,title:'Bayer India Xarelto '+r.strength,category:'Indian product evidence',drug:'rivaroxaban',revision:r.revision+' · '+r.section,scope:'Manufacturer-supplied insert, documentary review',note:'Recorded SHA-256: '+r.sha256+'. Obtain the controlled insert from the manufacturer or hospital evidence custodian. Current pack verification required.'})),
 {id:'INDIA2022',title:'Indian NOAC expert recommendations (2022)',category:'Expert consensus',revision:'8 February 2022',scope:'Indian expert consensus on AF and VTE; not product authorization',note:'Context only; not a nationally approved prescribing label.',url:'https://link.springer.com/article/10.1007/s40119-022-00254-w'},
 {id:'AHA2023',title:'ACC/AHA/ACCP/HRS atrial fibrillation guideline (2023)',category:'International guideline',revision:'2023',scope:'US clinical guidance; contextual evidence only in India',note:'Do not transfer US product-specific instructions into the Indian engine.',url:'https://professional.heart.org/en/science-news/2023-acc-aha-accp-hrs-guideline-for-the-diagnosis-and-management-of-atrial-fibrillation/'},
 {id:'ESC2024',title:'ESC atrial fibrillation guideline (2024)',category:'International guideline',revision:'2024',scope:'European clinical guidance; contextual evidence only in India',note:'Check the actual guideline and jurisdiction before applying recommendations.',url:'https://www.escardio.org/guidelines/clinical-practice-guidelines/all-esc-practice-guidelines/atrial-fibrillation/'},
 {id:'ASH2020',title:'ASH VTE treatment guideline (2020)',category:'International guideline',revision:'2020',scope:'DVT and PE treatment guidance; contextual evidence only',note:'Does not establish Indian product authorization.',url:'https://www.hematology.org/Resources/Clinical-Practice-Guidelines/Venous-Thromboembolism-Guidelines/Treatment'}
].map(row=>Object.freeze({...row,referenceOnly:true,actionable:false})));
export function findDocuments({query='',category='',drug=''}={}){
 const q=String(query).trim().toLowerCase();
 return DOCUMENTS.filter(r=>(!category||r.category===category)&&(!drug||r.drug===drug)&&(!q||[r.title,r.revision,r.scope,r.note,r.drug].join(' ').toLowerCase().includes(q)));
}
const count=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const idValid=v=>(typeof v==='number'&&Number.isSafeInteger(v)&&v>0)||(typeof v==='string'&&/^(?:[1-9]\d*|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(v));
export function reportOverview(payload){
 if(payload?.success!==true||!Array.isArray(payload.patients)||!payload.summary||!['draft_assessments','completed_assessments','total_assessments'].every(k=>count(payload.summary[k])))throw Error('Report data unavailable or incomplete.');
 const {draft_assessments:draft,completed_assessments:completed,total_assessments:total}=payload.summary;
 if(draft+completed>total)throw Error('Report totals are inconsistent.');
 const seen=new Set();
 const rows=payload.patients.map(p=>{
  if(!idValid(p?.id)||typeof p.patient_code!=='string'||!p.patient_code.trim()||!count(p.assessment_count)||seen.has(String(p.id)))throw Error('Report rows are incomplete or inconsistent.');
  seen.add(String(p.id));
  return {id:p.id,code:p.patient_code,count:p.assessment_count,latest:['draft','completed'].includes(p.latest_assessment_status)?p.latest_assessment_status:'unknown',updated:typeof p.latest_assessment_updated_at==='string'?p.latest_assessment_updated_at:null};
 });
 if(rows.reduce((s,r)=>s+r.count,0)!==total)throw Error('Report totals are inconsistent.');
 return {rows,draft,completed,total,other:total-draft-completed};
}
export function filterReports(rows,query='',status=''){
 return rows.filter(r=>r.code.toLowerCase().includes(String(query).trim().toLowerCase())&&(!status||r.latest===status));
}
export function verifySession(payload,userId){
 if(!idValid(userId)||payload?.success!==true||String(payload.user?.id)!==String(userId)||payload.user?.account_status!=='active')throw Error('Active session could not be verified.');
 return true;
}
