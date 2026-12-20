import { useEffect, useState } from 'react';
import { apiFetch } from '../utils/apiClient';
import { API_BASE_URL } from '../config/api';
import { DOCUMENTS, findDocuments, assessmentReports, selectAssessmentReports, REPORT_FILTERS, reportColumns, reportCells, reportCsv } from './workspaceReference.mjs';
import { createPortal } from 'react-dom';
import { useRef } from 'react';
import { LoadingStatus, Notice } from '../ui/WorkspaceFeedback.jsx';
import SettingsWorkspace from './SettingsWorkspace.jsx';
import './WorkspaceReferencePages.css';

export function GuidelinesPage(){
 const [query,setQuery]=useState('');const [category,setCategory]=useState('');const [drug,setDrug]=useState('');
 const rows=findDocuments({query,category,drug});
 return <div className="nc-ref"><aside className="nc-ref-notice"><strong>Evidence library · India first</strong><p>Documentary sources only. Check exact product, current controlled insert, hospital protocol and independent clinical approval. Foreign guidelines do not establish Indian authorization.</p></aside>
 <section className="nc-ref-panel"><div className="nc-ref-filters"><label>Search documents<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Product, source or topic" /></label><label>Evidence type<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All types</option>{[...new Set(DOCUMENTS.map(r=>r.category))].map(c=><option key={c}>{c}</option>)}</select></label><label>Ingredient<select value={drug} onChange={e=>setDrug(e.target.value)}><option value="">All / contextual</option>{['apixaban','rivaroxaban','dabigatran','edoxaban'].map(d=><option key={d}>{d}</option>)}</select></label><button type="button" onClick={()=>{setQuery('');setCategory('');setDrug('');}}>Reset</button></div><p role="status">{rows.length} of {DOCUMENTS.length} documents</p></section>
 <div className="nc-ref-grid">{rows.map(r=><article className="nc-ref-panel" key={r.id}><small>{r.category}</small><h2>{r.title}</h2><p>{r.revision}</p><strong>{r.scope}</strong><p>{r.note}</p>{r.url?<a href={r.url} target="_blank" rel="noopener noreferrer">Open source document ↗</a>:<p>Controlled document: request from evidence custodian.</p>}</article>)}</div>{!rows.length&&<p>No matching documents. Reset or broaden the filters.</p>}</div>;
}
const reportDate = value => value ? value.replace('T',' ').slice(0,16)+' UTC' : '—';
const PAGE_SIZE = 20;
function downloadReport(blob, name) {
 const url=URL.createObjectURL(blob);
 const a=document.createElement('a');
 a.href=url; a.download=name; document.body.appendChild(a);
 try { a.click(); } finally { a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000); }
}
export function ReportsPage({onOpenProfile,onResume,onOpenReport,userId,filters,setFilters,pilotMode}){
 const [state,setState]=useState(null);
 const [refresh,setRefresh]=useState(0);
 const [page,setPage]=useState(1);
 const [notice,setNotice]=useState(null);
 const [busy,setBusy]=useState(null);
 const action=useRef(null);
 useEffect(()=>{
  const controller=new AbortController();
  apiFetch(`${API_BASE_URL}/patients/reports`,{signal:controller.signal})
   .then(async response=>{if(!response.ok)throw Error('Unable to retrieve authorized reports.');return assessmentReports(await response.json());})
   .then(rows=>{if(!controller.signal.aborted)setState({rows,userId,refresh});})
   .catch(()=>{if(!controller.signal.aborted)setState({error:'Reports unavailable. Check your session and connection, then retry.',userId,refresh});});
  return()=>{controller.abort();action.current?.abort();};
 },[userId,refresh]);
 const current=state?.userId===userId&&state?.refresh===refresh?state:null;
 const all=current?.rows||[];
 const invalidDates=Boolean(filters.from&&filters.to&&filters.from>filters.to);
 const rows=invalidDates?[]:selectAssessmentReports(all,filters);
 const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
 const displayedPage=Math.min(page,pages);
 const visible=rows.slice((displayedPage-1)*PAGE_SIZE,displayedPage*PAGE_SIZE);
 const change=(name,value)=>{setPage(1);setFilters(old=>({...old,[name]:value}));};
 const reset=()=>{setPage(1);setFilters({...REPORT_FILTERS});};
 const reload=()=>{setNotice(null);setPage(1);setRefresh(n=>n+1);};
 const open=async (row,kind)=>{
  if(action.current)return;
  const controller=new AbortController();
  action.current=controller;setBusy(row.id);setNotice(null);
  try{
   const url=`${API_BASE_URL}/patients/assessment/${encodeURIComponent(row.id)}`;
   const response=await apiFetch(kind==='signed'?url+'/export?version='+row.version:url,{signal:controller.signal});
   if(!response.ok){const payload=await response.json().catch(()=>({}));throw Error(payload.message||'Unable to open report. Refresh and try again.');}
   if(kind==='signed'){
    const envelope=await response.json();
    if(envelope?.format!=='noacare-signed-snapshot.v1'||envelope.algorithm!=='Ed25519'||
       !envelope.payload||!envelope.signature||!envelope.publicKeySpki) throw Error('The signed export response is incomplete.');
    const metadata=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(envelope.payload),c=>c.charCodeAt(0))));
    if(String(metadata.assessmentId)!==row.id||String(metadata.patientId)!==row.patientId||Number(metadata.version)!==row.version)
     throw Error('The exported snapshot version does not match. Refresh reports.');
    const blob=new Blob([JSON.stringify(envelope,null,2)],{type:'application/json'});
    if(controller.signal.aborted)return;
    downloadReport(blob,`noacare-assessment-${row.id}-v${row.version}.json`);
    setNotice({kind:'success',text:'Signed snapshot downloaded. Keep it secure.'});
   }else{
    const {assessment:saved}=await response.json();
    if(controller.signal.aborted)return;
    if(saved?.status!=='completed'||String(saved.id)!==row.id||String(saved.patient_id)!==row.patientId||
      Number(saved.version)!==row.version||!saved.patient_data||Object.hasOwn(saved.patient_data,'_workspaceDraft'))
      throw Error('Assessment version or state changed. Refresh reports before opening.');
    onOpenReport({assessment:saved,patientCode:row.code,returnToReports:true});
   }
  }catch(error){if(!controller.signal.aborted)setNotice({kind:'error',text:error.message||'Report action failed.'});}
  finally{if(action.current===controller){action.current=null;if(!controller.signal.aborted)setBusy(null);}}
 };
 const changed=Object.keys(REPORT_FILTERS).some(k=>filters[k]!==REPORT_FILTERS[k]);
 const draft=all.filter(r=>r.status==='draft').length;
 const completed=all.length-draft;
 return <div className="nc-ref nc106-reports">
  <aside className="nc-ref-notice"><strong>Assessment reports</strong><p>Access each saved assessment, print completed patient reports, or download signed snapshots when configured. Completion does not establish clinical authorization. Keep exports confidential.{pilotMode?' Use synthetic records only.':''}</p></aside>
  <section className="nc-ref-panel" aria-busy={!current||Boolean(busy)}>
   <div className="nc106-report-tools">
    <button type="button" disabled={!current||Boolean(busy)} onClick={reload}>Refresh reports</button>
    <button type="button" disabled={!rows.length||Boolean(busy)} onClick={()=>window.print()}>Print index / Save PDF</button>
    <button type="button" disabled={!rows.length||Boolean(busy)} onClick={()=>downloadReport(new Blob(['\uFEFF',reportCsv(rows)],{type:'text/csv;charset=utf-8'}),'noacare-assessment-index.csv')}>Export filtered CSV</button>
    <button type="button" disabled={!changed} onClick={reset}>Clear filters</button>
   </div>
   {!current?<LoadingStatus>Loading reports…</LoadingStatus>:current.error?<Notice kind="error">{current.error}</Notice>:<>
    <div className="nc-ref-stats">{[['Assessments',all.length],['Draft',draft],['Completed',completed],['Patients',new Set(all.map(r=>r.patientId)).size]].map(([label,n])=><div key={label}><small>{label}</small><strong>{n}</strong></div>)}</div>
    <div className="nc-ref-filters">
     <label>Patient code or assessment ID<input type="search" value={filters.query} onChange={e=>change('query',e.target.value)} placeholder="Search reports"/></label>
     <label>Assessment status<select aria-label="Assessment status" value={filters.status} onChange={e=>change('status',e.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="completed">Completed</option></select></label>
     <label>Selected NOAC<select aria-label="Selected NOAC" value={filters.drug} onChange={e=>change('drug',e.target.value)}><option value="">All NOACs</option>{['Apixaban','Rivaroxaban','Dabigatran','Edoxaban'].map(d=><option key={d}>{d}</option>)}</select></label>
     <label>Updated from (UTC)<input type="date" value={filters.from} onChange={e=>change('from',e.target.value)}/></label>
     <label>Updated through (UTC)<input type="date" value={filters.to} onChange={e=>change('to',e.target.value)}/></label>
     <label>Sort<select aria-label="Sort" value={filters.sort} onChange={e=>change('sort',e.target.value)}><option value="updated">Recently updated</option><option value="oldest">Oldest updated first</option><option value="code">Patient code A–Z</option></select></label>
    </div>
    {invalidDates&&<Notice kind="error">The end date must be on or after the start date.</Notice>}
    {notice&&<Notice kind={notice.kind} onDismiss={()=>setNotice(null)}>{notice.text}</Notice>}
    <p role="status">{rows.length} matching assessments of {all.length} · {new Set(rows.map(r=>r.patientId)).size} patients</p>
    {visible.length>0?<div className="nc-ref-table" tabIndex={0} role="region" aria-label="Assessment reports table"><table><thead><tr><th scope="col">Patient / assessment</th><th scope="col">Status</th><th scope="col">NOAC / indication</th><th scope="col">Updated</th><th scope="col">Actions</th></tr></thead><tbody>{visible.map(r=><tr key={r.id}>
     <td><strong>{r.code}</strong><small>Assessment {r.id} · v{r.version}</small></td>
     <td><span className={`nc106-report-status nc106-${r.status}`}>{r.status==='completed'?'Completed':'Draft'}</span>{r.status==='draft'&&<small>Step {r.step} of 5</small>}</td>
     <td>{r.drug||'Unrecorded'}<small>{r.indication||'Unrecorded'}</small></td><td>{reportDate(r.updated)}</td>
     <td><div className="nc106-report-actions"><button type="button" disabled={Boolean(busy)} onClick={()=>onOpenProfile(r.patientId)}>Open profile</button>
      {r.status==='completed'&&r.completed?<><button type="button" id={`nc104-report-${r.id}`} disabled={Boolean(busy)} onClick={()=>open(r,'pdf')}>Open PDF report</button><button type="button" disabled={Boolean(busy)} onClick={()=>open(r,'signed')}>Signed snapshot</button></>:r.status==='draft'?<button type="button" disabled={Boolean(busy)} onClick={()=>onResume({id:r.patientId,latest_assessment_id:r.id})}>Resume draft</button>:<small>Completion date unavailable</small>}
     </div>{busy===r.id&&<LoadingStatus>Preparing report…</LoadingStatus>}</td>
    </tr>)}</tbody></table></div>:<p>{all.length?'No matching assessments. Adjust or clear filters.':'No saved assessments available.'}</p>}
    {rows.length>0&&<div className="nc106-report-tools nc106-pagination"><button type="button" disabled={displayedPage===1} onClick={()=>setPage(displayedPage-1)}>Previous</button><span>Page {displayedPage} of {pages}</span><button type="button" disabled={displayedPage===pages} onClick={()=>setPage(displayedPage+1)}>Next</button></div>}
   </>}
  </section>
  {current?.rows&&rows.length>0&&createPortal(<section className="nc106-report-print"><h1>NOACare · Assessment report index</h1><p>Confidential · {new Date().toISOString().slice(0,10)} UTC · {rows.length} of {all.length} assessments</p><p>Completion does not establish clinical authorization. Selected NOAC does not establish prescribing or use.</p><table><thead><tr>{reportColumns.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id}>{reportCells(r).map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody></table></section>,document.body)}
 </div>;
}
export function SettingsPage({
 user,
 onLogout,
  onReauthenticate,
 onLogoutAll,
 onUserUpdated,
 preferences,
 theme,
 onPreferencesSaved,
 onThemeChanged,
 initialSection = 'profile',
 pilotMode = false,
}){
 return (
  <div className="nc-ref">
   <SettingsWorkspace
    user={user}
    onUserUpdated={onUserUpdated}
    preferences={preferences}
    theme={theme}
    onPreferencesSaved={onPreferencesSaved}
    onThemeChanged={onThemeChanged}
    onReauthenticate={onReauthenticate}
    onLogout={onLogout}
    onLogoutAll={onLogoutAll}
    initialSection={initialSection}
    pilotMode={pilotMode}
   />
  </div>
 );
}
