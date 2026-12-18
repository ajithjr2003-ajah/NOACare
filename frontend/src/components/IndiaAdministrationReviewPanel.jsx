import {UNKNOWN_CONTINUITY} from './indiaContinuityRecord.mjs';
import {reviewIndiaAdministration} from './indiaAdministrationReview.mjs';
export default function IndiaAdministrationReviewPanel({context,confirmed,observations=UNKNOWN_CONTINUITY}){
 const result=reviewIndiaAdministration({context,confirmed,observations});
 if(!result)return null;
 return <section className="md-candidate-callout" aria-label="Administration and continuity review">
  <strong>Administration and continuity review — clinician review only</strong>
  <p>Observations are entered in the Administration and continuity observations section below. This product comparison is transient and is not stored as a prescribing decision.</p>
  <p role="status">{result.status==='URGENT_CLINICIAN_REVIEW'?'Urgent clinician review required.':result.status==='DOCUMENTED_FIELDS_NO_CONFIGURED_DISCREPANCY'?'No configured discrepancy in these documented fields. This is not clinical clearance.':'Administration reconciliation required.'}</p>
  {result.issues.length>0&&<ul>{result.issues.map(issue=><li key={issue.code}>{issue.message}</li>)}</ul>}
  {result.source&&<p>Documentary source: {result.source.url?<a href={result.source.url} target="_blank" rel="noreferrer">{result.source.label}</a>:result.source.label}{result.source.sha256&&<small> (supplied PI SHA-256 {result.source.sha256})</small>}</p>}
  <small>No missed-dose, extra-dose, stop, restart or administration order is generated. Follow the treating clinician's instructions.</small>
 </section>;
}
