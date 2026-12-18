import { useId, useRef, useState } from 'react';
import { API_BASE_URL } from '../config/api';
import { apiFetch } from '../utils/apiClient';
import { checkedHistory, decisionBody, checkDecisionResponse } from './browserLedgerContract.mjs';
const decisionLabels = { approve: 'Approve reviewed record', reject: 'Reject reviewed record', revoke: 'Revoke approval' };
export default function ClinicianAuthorization({ assessmentId, version, correctionId, patientId }) {
  const formId=useId(), pending=useRef(false);
  const [record,setRecord]=useState(null), [decision,setDecision]=useState(''), [rationale,setRationale]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const isCorrection=correctionId!=null, title=isCorrection?'Correction authorization':'Clinician authorization';
  const endpoint=isCorrection?`${API_BASE_URL}/patients/${encodeURIComponent(patientId)}/corrections/${encodeURIComponent(correctionId)}/authorization`:`${API_BASE_URL}/patients/assessment/${encodeURIComponent(assessmentId)}/authorization`;
  async function request(write) {
    if(pending.current)return;
    pending.current=true;setBusy(true);setError('');
    try {
      const body=write?decisionBody(record,version,decision,rationale):null;
      const response=await apiFetch(endpoint,write?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined);
      const payload=await response.json().catch(()=>null);
      if(!response.ok||payload?.success!==true)throw new Error(payload?.code||'LEDGER_UNAVAILABLE');
      checkedHistory(payload,version);
      if(write)checkDecisionResponse(payload,record,body);
      setRecord(payload);
    } catch(failure) {
      setRecord(null);
      setError(write?'Decision outcome not confirmed. Do not resubmit automatically. Load fresh history and reconcile the recorded decision before taking further action.':failure.message==='ASSESSMENT_VERSION_CHANGED'?'The saved record version changed. Reopen the patient profile.':'Verified history is unavailable. Signed operations are disabled until a fresh history can be loaded.');
    } finally {setDecision('');setRationale('');setBusy(false);pending.current=false;}
  }
  const a=record?.authorization, options=a?.allowedDecisions??[];
  return <section className="profile-summary-section" aria-label={title}>
    <h4>{title}</h4><p>{isCorrection?`Correction #${correctionId} refers to assessment version ${version}.`:`Assessment version ${version}.`} Review the saved record independently before deciding.</p>
    <button type="button" className="dashboard-pill" disabled={busy} onClick={()=>request(false)}>{busy?'Please wait…':record?'Refresh authorization history':'Load authorization history'}</button>
    {error&&<p role="alert">{error}</p>}
    {a&&<><p role="status">Authorization status: {a.status}. {a.headHash===null?'No recorded decisions.':'Current ledger head loaded.'}</p>
    {record.events.length>0&&<ol aria-label="Recorded clinician decisions">{record.events.map(e=><li key={e.eventHash}><strong>{e.decision}</strong> · Version {e.version} · Clinician ID {e.actorId} · {e.recordedAt}<p>{e.rationale}</p></li>)}</ol>}
    {a.canDecide&&options.length>0&&<form onSubmit={e=>{e.preventDefault();void request(true);}}>
      <label htmlFor={`${formId}-decision`}>Decision</label><select id={`${formId}-decision`} required disabled={busy} value={decision} onChange={e=>setDecision(e.target.value)}><option value="">Select a decision</option>{options.map(d=><option key={d} value={d}>{decisionLabels[d]}</option>)}</select>
      <label htmlFor={`${formId}-rationale`}>Clinical rationale</label><textarea id={`${formId}-rationale`} required minLength={10} maxLength={1000} disabled={busy} value={rationale} onChange={e=>setRationale(e.target.value)}/>
      <button type="submit" className="dashboard-pill" disabled={busy||!options.includes(decision)||rationale.trim().length<10||rationale.trim().length>1000}>Record clinician decision</button>
    </form>}</>}
  </section>;
}
