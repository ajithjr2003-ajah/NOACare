import { useState } from 'react';
import { indiaClinicalCoverage } from './indiaClinicalCoverage.mjs';
import { focusedTherapeuticRows, INDIA_LVT_RESEARCH_98, INDIA_VTE_RESEARCH_98 } from './indiaFocusedScope98.mjs';
const labels={CONFIGURED_SCOPE_REVIEW:'Configured scope — review required',DOCUMENTARY_COMPARISON:'Synthetic comparison only',EVIDENCE_HOLD:'Evidence or implementation hold',SPECIALIST_ONLY:'Specialist only',SCOPE_NOT_ESTABLISHED:'Scope not established'};
export default function IndiaClinicalCoveragePanel({drug}){
 const [showAll,setShowAll]=useState(false);
 const [filter,setFilter]=useState('ALL');
 const audit=indiaClinicalCoverage('INDIA');
 const rows=focusedTherapeuticRows(audit.rows).filter(r=>(showAll||r.drug===String(drug??'').toLowerCase())&&(filter==='ALL'||r.state===filter));
 return <details className="review-dose-candidate-note"><summary>India therapeutic coverage and evidence adjudication</summary>
 <p>Release-review inventory, not patient-specific output. A configured scope is not a verified clinical rule or an approved product. Active scope: NVAF, DVT, PE, extended VTE prevention and LVT specialist review. Other archived indications are not displayed. All rows require independent review; no new prescribing pathway is enabled.</p>
 <label><input type="checkbox" checked={showAll} onChange={e=>setShowAll(e.target.checked)}/> Show all four drugs</label>
 <label>Review status <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="ALL">All statuses</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <p>{[INDIA_LVT_RESEARCH_98,INDIA_VTE_RESEARCH_98].map(ref=><span key={ref.url}><a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.title}</a> — {ref.limitation} </span>)}</p>
 <p>{rows.length} displayed scope rows (not a count of implemented clinical rules).</p>
 {rows.map(row=><details key={row.id}><summary>{row.name} — {row.label}: {labels[row.state]}</summary><p>Source: {row.document}</p>{row.sourceSha256&&<p>Source SHA-256: <code>{row.sourceSha256}</code></p>}<p>{row.diagnosisAvailable?'Diagnosis family present in Indian workflow; this is not proof of branch availability.':'Diagnosis is outside current Indian workflow.'}</p><p>Next: {row.next}</p>{row.adjudication&&<div><strong>Regulatory evidence and adjudication</strong><ul>{row.adjudication.sources.map(ref=><li key={ref.id}><a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.id} — {ref.date}, {ref.location}</a><p>{ref.kind==='COMMITTEE_RECOMMENDATION'?'Committee recommendation only.':'National approval-list entry only.'} {ref.scope}</p></li>)}</ul>{row.adjudication.findings.map(f=><p key={f}>{f}</p>)}<p>Required before release: {row.adjudication.required.join('; ')}.</p></div>}{row.evidenceReview116&&<div><strong>Exact-product evidence review — unresolved</strong><p>{row.evidenceReview116.observation}</p><p>Manufacturer confirmation: {row.evidenceReview116.request}</p><p>Scope verification: {row.evidenceReview116.phaseQuestion}</p><ul>{row.evidenceReview116.sources.map(ref=><li key={ref.title}>{ref.url?<a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.title}</a>:ref.title} — {ref.location}{ref.sha256&&<p>Source SHA-256: <code>{ref.sha256}</code></p>}</li>)}</ul><p>Independent clinical review pending. No patient-specific dose or authorization is supplied by this review.</p></div>}{row.holds.length>0&&<ul>{row.holds.map(h=><li key={h.id}>{h.id}: {h.reason} Required: {h.required}</li>)}</ul>}</details>)}
 </details>;
}
