import {indiaSourceHierarchy99} from './indiaSourceHierarchy99.mjs';
import IndiaSubmittedFields96Panel from './IndiaSubmittedFields96Panel.jsx';
import {indiaDocumentaryProduct,indiaDocumentaryLabel} from './indiaProductSelection.mjs';
import IndiaClinicalCoveragePanel from './IndiaClinicalCoveragePanel.jsx';
import IndiaBayerXareltoPanel from './IndiaBayerXareltoPanel.jsx';
import { useState } from 'react';
import { indiaTreatmentEvidence } from './indiaTreatmentEvidence.mjs';
import { getIndiaProductEvidence } from './indiaProductEvidence.js';
import { indiaEvidenceOptions, indiaEvidenceSelection } from './indiaEvidenceNavigator.js';
import { indiaEvidenceClosure } from './indiaEvidenceClosure.mjs';
export default function IndiaProductEvidencePanel({drug, indication, packMode, confirmedProfile}) {
  const [selection, setSelection] = useState(confirmedProfile || indiaDocumentaryProduct(packMode,drug)?.profile || '');
  const options = indiaEvidenceOptions('INDIA', drug).filter((item) => item.id !== 'SANOXABAN_DOCUMENT_ONLY' || selection === 'SANOXABAN_DOCUMENT_ONLY');
  const selected = indiaEvidenceSelection('INDIA', drug, selection);
  const closure = indiaEvidenceClosure('INDIA', drug, selected?.id);
  if (!options.length) return null;
  const evidence = getIndiaProductEvidence({region:'INDIA', drug, indication, product:selected?.id});
  const hierarchy = indiaSourceHierarchy99(drug, indication);
  const phaseEvidence = indiaTreatmentEvidence({region:'INDIA',drug,product:selected?.id,indication});
  return <details className="review-dose-candidate-note">
    <summary>Indian product evidence — documentary only</summary>
    <p>India-first validation scope. Select a document to inspect, not a prescription or confirmation of product identity. Existing safety findings take precedence.</p>
    <p><strong>Saved product pathway:</strong> {indiaDocumentaryLabel(packMode) ?? ({exact:'Configured reference product',generic:'Generic / ingredient-labelled',other:'Other hospital brand','':'Not selected'})[packMode] ?? 'Legacy record / not recorded'}. {confirmedProfile ? 'Recorded profile: '+confirmedProfile : 'No configured clinical profile confirmed.'}</p>
    <label>Choose Indian product document <select value={selected?.id ?? ''} onChange={e => setSelection(e.target.value)}><option value="">Select document / product unknown</option>{options.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    {selected ? <div>
      <h4>{selected.name}</h4><p><strong>Evidence status:</strong> {selected.status}</p>
      <p>Document: {selected.document}</p><p>Presentations described: {selected.strengths}</p>
      <p>{selected.note}</p><p><a href={selected.url} target="_blank" rel="noopener noreferrer">Open evidence source</a></p>
    </div> : <p>No product document selected. If the brand or pack is unknown, verify it with the treating team; do not assume equivalence.</p>}
    {closure && <div role="note"><h4>Evidence discrepancies — clinical activation held</h4><p>These are document review findings, not patient-specific dosing instructions.</p><ul>{closure.findings.map(item => <li key={item.id}><strong>{item.id}</strong><p>{item.finding}</p><p>Required: {item.required}</p><p><a href={item.url} target="_blank" rel="noopener noreferrer">{item.revision} — {item.section}</a></p>{item.supplementUrl && <p><a href={item.supplementUrl} target="_blank" rel="noopener noreferrer">{item.supplementLabel}</a></p>}</li>)}</ul></div>}
    {selected && evidence && <><ul>{evidence.rows.map(row => <li key={row}>{row}</li>)}</ul>{evidence.source && <p>{evidence.source}</p>}</>}
    {phaseEvidence && <div role="note"><h4>Treatment phase and duration — document review</h4><p>{phaseEvidence.text}</p><p><a href={phaseEvidence.url} target="_blank" rel="noopener noreferrer">{phaseEvidence.revision}</a></p><p>No individualized stop date or treatment order is calculated.</p></div>}
    {evidence?.regulatoryReference && <div>
      <h4>Indian drug approval evidence (not product authorization)</h4>
      <p>{evidence.regulatoryReference.scope}</p>
      <p><a href={evidence.regulatoryReference.url} target="_blank" rel="noopener noreferrer">{evidence.regulatoryReference.title}</a> — approval dated {evidence.regulatoryReference.approvalDate}.</p>
      <p>{evidence.regulatoryReference.limitation}</p>
    </div>}
    {typeof drug === 'string' && drug.toLowerCase() === 'rivaroxaban' && <><IndiaBayerXareltoPanel /><IndiaSubmittedFields96Panel key="bayer-fictional" product="BAYER_XARELTO_INDIA" drug={drug} /></>}
    {selected && ['PFIZER_INDIA_PI','RIVAXA','DABLEXA','SUPEXA_OD_INDIA_PI','SANOXABAN_DOCUMENT_ONLY','PRADAXA','AFOGATRAN'].includes(selected.id) && <IndiaSubmittedFields96Panel key={selected.id} product={selected.id} drug={drug} />}
    {hierarchy&&<details><summary>Indian-first evidence hierarchy and international source comparison</summary><p><strong>Primary Indian evidence:</strong> {hierarchy.india}</p><p><a href={hierarchy.cdsco} target="_blank" rel="noopener noreferrer">CDSCO approved new drugs</a> — confirm exact authorization.</p><p>Supplementary references: <a href={hierarchy.ema} target="_blank" rel="noopener noreferrer">EMA product information</a> | <a href={hierarchy.us} target="_blank" rel="noopener noreferrer">US prescribing information (DailyMed)</a>.</p><p>{hierarchy.difference}</p><p>{hierarchy.indicationNote} Foreign references are not an Indian prescription or a clinical override.</p></details>}
    <IndiaClinicalCoveragePanel drug={drug} />
    <p>Independent clinician review required. Do not initiate or change therapy from this panel.</p>
  </details>;
}
