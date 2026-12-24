import { indiaEvidenceOptions } from './indiaEvidenceNavigator.js';
import { BAYER_XARELTO_SOURCES } from './indiaBayerXareltoReview.mjs';
const drugs=['apixaban','rivaroxaban','dabigatran','edoxaban'];
export const DOCUMENTS=Object.freeze([
 // The historical Sanoxaban source stays in the evidence navigator; exclude
 // only its retired display entry from the active Guidelines catalogue.
 ...drugs.flatMap(drug=>indiaEvidenceOptions('INDIA',drug).filter(r=>r.id!=='SANOXABAN_DOCUMENT_ONLY').map(r=>({id:r.id,title:r.name,category:'Indian product evidence',drug,revision:r.document,scope:r.status,note:r.note,url:r.url}))),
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

export const REPORT_FILTERS = Object.freeze({query:'', status:'', drug:'', from:'', to:'', sort:'updated'});
// API fields are explicitly projected; full patient records and editing buffers
// are never retained by the index.
export function assessmentReports(payload) {
 if(payload?.success!==true || !Array.isArray(payload.assessments)) throw Error('Report data unavailable.');
 const seen=new Set();
 return payload.assessments.map(a=>{
  if(!idValid(a?.id)||!idValid(a.patient_id)||seen.has(String(a.id))||
     typeof a.patient_code!=='string'||!a.patient_code.trim()||
     !['draft','completed'].includes(a.status)||!Number.isSafeInteger(a.version)||a.version<1||
     !Number.isInteger(a.current_step)||a.current_step<1||a.current_step>5||
     !Number.isFinite(Date.parse(a.updated_at))) throw Error('Report data incomplete. Refresh reports.');
  seen.add(String(a.id));
  return {id:String(a.id),patientId:String(a.patient_id),code:a.patient_code,status:a.status,version:a.version,
    step:a.current_step,drug:a.drug||'',indication:a.indication||'',updated:new Date(a.updated_at).toISOString(),
    completed:Number.isFinite(Date.parse(a.completed_at))?new Date(a.completed_at).toISOString():null};
 });
}
export function selectAssessmentReports(rows, filters=REPORT_FILTERS) {
 const q=filters.query.trim().toLowerCase();
 const matches=rows.filter(r=>(!q||r.code.toLowerCase().includes(q)||r.id===q)&&
   (!filters.status||r.status===filters.status)&&(!filters.drug||r.drug===filters.drug)&&
   (!filters.from||r.updated.slice(0,10)>=filters.from)&&(!filters.to||r.updated.slice(0,10)<=filters.to));
 return matches.sort((a,b)=>filters.sort==='code'?a.code.localeCompare(b.code)||b.updated.localeCompare(a.updated):
   filters.sort==='oldest'?a.updated.localeCompare(b.updated):b.updated.localeCompare(a.updated));
}
export const reportColumns=['Patient code','Assessment ID','Version','Status','Selected NOAC','Indication','Updated (UTC)','Completed (UTC)'];
export function reportCells(r){return [r.code,r.id,r.version,r.status,r.drug||'Unrecorded',r.indication||'Unrecorded',r.updated,r.completed||''];}
export function reportCsv(rows){
 const escape=value=>{
  let s=String(value??'');
  // Spreadsheet formula injection and control-character protection.
  if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
 };
 return [reportColumns,...rows.map(reportCells)].map(r=>r.map(escape).join(',')).join('\r\n')+'\r\n';
}
