import {CONTINUITY_CHOICES,CONTINUITY_LABELS,UNKNOWN_CONTINUITY,newContinuityRecord,reviewContinuityRecord} from './indiaContinuityRecord.mjs';
const labels={UNKNOWN:'Unknown',WITH_FOOD:'With food',WITHOUT_FOOD:'Without food',MIXED:'Varies',WHOLE:'Whole tablet or capsule',ALTERED:'Altered tablet or capsule',TUBE:'Feeding tube'};
export function IndiaContinuitySummary({context,record}){
 const r=reviewContinuityRecord(context,record);
 if(!r.eligible&&record==null)return null;
 return <section className="md-candidate-callout" aria-label="Recorded administration summary">
  <strong>Recorded administration and continuity — clinician review</strong>
  <p role="status">{r.status==='URGENT_CLINICIAN_REVIEW'?'Urgent clinician review required.':r.issue?'Repeat administration documentation.':r.current?'Recorded observations require clinician reconciliation.':'Administration observations not recorded.'}</p>
  {r.current&&<dl>{Object.entries(CONTINUITY_LABELS).map(([k,label])=><div key={k}><dt>{label}</dt><dd>{labels[record.observations[k]]??record.observations[k]}</dd></div>)}</dl>}
  {r.flags.length>0&&<ul>{r.flags.map(f=><li key={f.code}>{f.message}</li>)}</ul>}
  <p>These are recorded observations, not verified administration, a continuation decision or a prescribing instruction.</p>
 </section>;
}
export default function IndiaContinuityRecordPanel({context,record,onRecord}){
 const r=reviewContinuityRecord(context,record);
 if(!r.eligible&&record==null)return null;
 const observations=r.current?record.observations:UNKNOWN_CONTINUITY;
 return <section className="md-card" aria-label="Administration and continuity observations">
  <h3>Administration and continuity observations</h3>
  <p>Entered observations are included in the assessment record when Medication Details is saved. Product-specific comparisons remain clinician review only.</p>
  {r.issue?<><p role="alert">{r.issue}</p><button type="button" onClick={()=>onRecord(null)}>Clear previous observations and reconcile again</button></>:r.eligible&&Object.entries(CONTINUITY_CHOICES).map(([k,options])=><label key={k} style={{display:'block'}}>{CONTINUITY_LABELS[k]} <select value={observations[k]} onChange={e=>onRecord(newContinuityRecord(context,{...observations,[k]:e.target.value}))}>{options.map(v=><option key={v} value={v}>{labels[v]??v}</option>)}</select></label>)}
  <IndiaContinuitySummary context={context} record={record}/>
 </section>;
}
