import { useEffect, useState } from 'react';
import { apiFetch } from '../utils/apiClient';
import { API_BASE_URL } from '../config/api';
import { indiaOnly } from './deploymentScope.mjs';
import { DOCUMENTS, findDocuments, reportOverview, filterReports, verifySession } from './workspaceReference.mjs';
import SettingsWorkspace from './SettingsWorkspace.jsx';
import './WorkspaceReferencePages.css';

export function GuidelinesPage(){
 const [query,setQuery]=useState('');const [category,setCategory]=useState('');const [drug,setDrug]=useState('');
 const rows=findDocuments({query,category,drug});
 return <div className="nc-ref"><aside className="nc-ref-notice"><strong>Evidence library · India first</strong><p>Documentary sources only. Check exact product, current controlled insert, hospital protocol and independent clinical approval. Foreign guidelines do not establish Indian authorization.</p></aside>
 <section className="nc-ref-panel"><div className="nc-ref-filters"><label>Search documents<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Product, source or topic" /></label><label>Evidence type<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All types</option>{[...new Set(DOCUMENTS.map(r=>r.category))].map(c=><option key={c}>{c}</option>)}</select></label><label>Ingredient<select value={drug} onChange={e=>setDrug(e.target.value)}><option value="">All / contextual</option>{['apixaban','rivaroxaban','dabigatran','edoxaban'].map(d=><option key={d}>{d}</option>)}</select></label><button type="button" onClick={()=>{setQuery('');setCategory('');setDrug('');}}>Reset</button></div><p role="status">{rows.length} of {DOCUMENTS.length} documents</p></section>
 <div className="nc-ref-grid">{rows.map(r=><article className="nc-ref-panel" key={r.id}><small>{r.category}</small><h2>{r.title}</h2><p>{r.revision}</p><strong>{r.scope}</strong><p>{r.note}</p>{r.url?<a href={r.url} target="_blank" rel="noopener noreferrer">Open source document ↗</a>:<p>Controlled document: request from evidence custodian.</p>}</article>)}</div>{!rows.length&&<p>No matching documents. Reset or broaden the filters.</p>}</div>;
}
export function ReportsPage({onOpenProfile,userId}){
 const [state,setState]=useState(null);const [refresh,setRefresh]=useState(0);const [query,setQuery]=useState('');const [status,setStatus]=useState('');
 useEffect(()=>{const controller=new AbortController();let active=true;
 apiFetch(`${API_BASE_URL}/patients`,{signal:controller.signal}).then(async response=>{if(!response.ok)throw Error('Unable to retrieve authorized reports.');return reportOverview(await response.json());}).then(data=>{if(active)setState({data,userId,refresh});}).catch(()=>{if(active)setState({error:'Reports unavailable. Check your session and connection, then retry.',userId,refresh});});return()=>{active=false;controller.abort();};},[userId,refresh]);
 const current=state?.userId===userId&&state?.refresh===refresh?state:null;const data=current?.data;const rows=data?filterReports(data.rows,query,status):[];
 return <div className="nc-ref"><aside className="nc-ref-notice"><strong>Assessment report index</strong><p>Read-only owner-scoped records from the existing authenticated API. Open a patient profile for individual assessment history and existing signed exports. Completion status does not imply clinical authorization. Use synthetic records only.</p></aside><section className="nc-ref-panel"><button type="button" onClick={()=>setRefresh(v=>v+1)}>Refresh reports</button>{!current&&<p role="status">Loading reports…</p>}{current?.error&&<p role="alert">{current.error}</p>}{data&&<><div className="nc-ref-stats">{[['Total',data.total],['Draft',data.draft],['Completed',data.completed],['Other',data.other]].map(([label,n])=><div key={label}><small>{label}</small><strong>{n}</strong></div>)}</div><div className="nc-ref-filters"><label>Patient code<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label><label>Latest assessment status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All</option><option value="draft">Draft</option><option value="completed">Completed</option><option value="unknown">Unknown / none</option></select></label></div><p role="status">{rows.length} matching patient records</p><div className="nc-ref-table"><table><thead><tr><th scope="col">Patient code</th><th scope="col">Assessments</th><th scope="col">Latest status</th><th scope="col">Action</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.code}</td><td>{r.count}</td><td>{r.latest}</td><td><button type="button" onClick={()=>onOpenProfile(r.id)}>Open profile</button></td></tr>)}</tbody></table></div>{!rows.length&&<p>No matching records.</p>}</>}</section></div>;
}
export function SettingsPage({
 user,
 onLogout,
 onLogoutAll,
 onUserUpdated,
 preferences,
 theme,
 onPreferencesSaved,
 onThemeChanged,
 initialSection = 'profile',
 pilotMode = false,
}){
 const [status,setStatus]=useState('');const [busy,setBusy]=useState(false);
 async function check(){setBusy(true);setStatus('');try{const r=await apiFetch(`${API_BASE_URL}/auth/session`);if(!r.ok)throw Error();verifySession(await r.json(),user?.id);setStatus('Active authenticated session verified.');}catch{setStatus('Session verification failed. Check connection or sign in again.');}finally{setBusy(false);}}
 return <div className="nc-ref"><aside className="nc-ref-notice"><strong>Workspace settings</strong><p>Clinical authorization and database locks cannot be changed from this page.</p></aside><SettingsWorkspace user={user} onUserUpdated={onUserUpdated} preferences={preferences} theme={theme} onPreferencesSaved={onPreferencesSaved} onThemeChanged={onThemeChanged} onLogout={onLogout} onLogoutAll={onLogoutAll} initialSection={initialSection} pilotMode={pilotMode}/><div className="nc-ref-grid"><section className="nc-ref-panel"><h2>Session check</h2><button type="button" disabled={busy} onClick={check}>{busy?'Checking…':'Verify session'}</button><p role="status">{status}</p></section><section className="nc-ref-panel"><h2>Access and deployment status</h2><dl><dt>Frontend assessment scope</dt><dd>{indiaOnly?'India only':'International configuration'}</dd><dt>Source</dt><dd>NOACare integrated clinical workspace</dd><dt>Clinical release</dt><dd>Not authorized</dd><dt>Database application</dt><dd>Locked</dd></dl><p>Server authorization remains authoritative. No preference or toggle can enable clinical use or unlock migrations.</p></section></div></div>;
}
