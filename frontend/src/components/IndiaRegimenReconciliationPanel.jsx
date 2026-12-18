import { useState } from 'react';
import IndiaAdministrationReviewPanel from './IndiaAdministrationReviewPanel.jsx';
import { reconcileIndiaRegimen } from './indiaRegimenReconciliation.mjs';
function Comparison({context,continuityObservations}){
 const [confirmed,setConfirmed]=useState(false);
 const result=reconcileIndiaRegimen({...context,confirmed});
 if(!result)return null;
 return <div className="md-candidate-callout" role="note">
  <strong>Recorded regimen reconciliation — clinician review only</strong>
  <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I checked the medication chart for the current dose per administration, frequency, indication and treatment phase, not just the pack strength.</label>
  <p>{result.reason}</p>
  {result.differences.length>0&&<ul>{result.differences.map(value=><li key={value}>{value==='DOSE_PER_ADMINISTRATION'?'Dose per administration differs':'Number of administrations per day differs'}</li>)}</ul>}
  {result.kind&&<p>{result.kind==='DOCUMENTARY_FIELDS_ONLY'?'Comparison is against a limited product-document reference; actual product and regimen remain unapproved.':'Comparison is against the existing gated candidate; it does not approve the prescription.'} Timing, adherence, dose deliverability and administration instructions still require independent review.</p>}
  <IndiaAdministrationReviewPanel context={context} confirmed={confirmed} observations={continuityObservations}/>
 </div>;
}
export default function IndiaRegimenReconciliationPanel({context,continuityObservations}){
 // Changing any comparison input remounts the attestation. No persistence or API writes.
 return <Comparison key={JSON.stringify(context)} context={context} continuityObservations={continuityObservations}/>;
}
