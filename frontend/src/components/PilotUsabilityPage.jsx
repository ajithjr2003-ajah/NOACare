import {useRef,useState} from 'react';
import {API_BASE_URL} from '../config/api';
import {apiFetch,bootstrapCsrf} from '../utils/apiClient';
import {FEEDBACK_MODULES,FEEDBACK_TYPES,FEEDBACK_ISSUES,EFFORT,createFeedback,MAX_DESCRIPTION_LENGTH} from '../ui/pilotUsability95.mjs';
const initial={module:'',type:'',issue:'',effort:'',description:'',syntheticConfirmed:false};
export default function PilotUsabilityPage(){
 const [form,setForm]=useState(initial),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const pending=useRef(false),submission=useRef(null);
 const update=(key,value)=>{submission.current=null;setForm(previous=>({...previous,[key]:value}));setMessage('');setError('');};
 async function sendFeedback(event){event.preventDefault();if(pending.current)return;pending.current=true;setBusy(true);setError('');setMessage('');try{
  const checked=createFeedback(form);
  if(!submission.current)submission.current=crypto.randomUUID();
  await bootstrapCsrf(API_BASE_URL);
  const response=await apiFetch(`${API_BASE_URL}/pilot/feedback`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({module:checked.module,type:checked.type,issue:checked.issue,effort:checked.effort,syntheticConfirmed:checked.syntheticOnly,description:checked.description||'',submissionId:submission.current})});
  const data=await response.json().catch(()=>({}));
  if(response.status!==202||data.success!==true)throw Error(data.message||'Feedback email could not be confirmed.');
  setMessage(data.message);setForm(initial);submission.current=null;
 }catch(e){setError(e.message||'Unable to send feedback.');}finally{pending.current=false;setBusy(false);}}
 return <div className="nc95-help nc-ref">
  <aside className="nc-ref-notice"><strong>Support and safety</strong><p>Use fictional cases. Do not enter patient identifiers, credentials or real clinical data. No clinical decision or treatment is authorized by this workspace.</p></aside>
  <div className="nc-ref-grid"><section className="nc-ref-panel"><h2>Quick start</h2><ol><li>Use New Patient to create a synthetic case.</li><li>Save each assessment step before leaving the page.</li><li>Resume saved drafts from Patient List or NOAC Assessment.</li><li>Review the clinical safety findings and evidence limitations before recording the assessment.</li><li>Use reference tools independently; a reference result is not prescribing clearance.</li></ol><h3>Unexpected clinical result?</h3><p>Do not act on the result. Notify the authorized clinical review contact promptly and use the approved synthetic discrepancy review process. This form is not an urgent reporting channel.</p></section>
  <section className="nc-ref-panel"><h2>Product feedback</h2><p>Send product feedback directly to NOACare Support by email. You can describe a software issue in your own words. Do not include patient details, contact information or credentials.</p><form className="nc95-feedback-form" onSubmit={sendFeedback} aria-busy={busy}>
  {[["module","Page or workflow",FEEDBACK_MODULES],["type","Feedback type",FEEDBACK_TYPES],["issue","Issue category",FEEDBACK_ISSUES],["effort","Ease of use",EFFORT]].map(([key,label,options])=><label key={key}>{label}<select disabled={busy} required value={form[key]} onChange={e=>update(key,e.target.value)}><option value="">Select</option>{options.map(value=><option key={value}>{value}</option>)}</select></label>)}
  <label htmlFor="nc-feedback-description">Describe your issue (optional)<textarea id="nc-feedback-description" rows={6} maxLength={MAX_DESCRIPTION_LENGTH} disabled={busy} value={form.description} onChange={e=>update('description',e.target.value)} placeholder="Example: The risk score remains incomplete after I select all required fields. Steps to reproduce: ..." aria-describedby="nc-feedback-description-help nc-feedback-description-count"/></label>
  <div className="nc95-description-meta"><small id="nc-feedback-description-help">Describe software behavior only. Never include patient names, IDs, real clinical details, contact information, links or passwords. Your description will be emailed to support.</small><small id="nc-feedback-description-count">{form.description.length}/{MAX_DESCRIPTION_LENGTH}</small></div>
  <label className="nc95-confirm"><input type="checkbox" disabled={busy} required checked={form.syntheticConfirmed} onChange={e=>update('syntheticConfirmed',e.target.checked)}/>I confirm this feedback concerns synthetic evaluation only and contains no patient information, personal identifiers or credentials.</label>
  <div className="module-actions"><button type="submit" disabled={busy}>{busy?'Sending…':'Send feedback'}</button><button type="button" disabled={busy} onClick={()=>{submission.current=null;setForm(initial);setError('');setMessage('');}}>Reset</button></div>
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
  </form></section></div>
 </div>;
}
