import DoseCorrectionLink from './DoseCorrectionLink.jsx';
import IndiaDoseResolutionGuide from './IndiaDoseResolutionGuide.jsx';
import IndiaRegimenReconciliationPanel from './IndiaRegimenReconciliationPanel.jsx';
import { indiaDoseOutcome } from './indiaDoseOutcome.mjs';
export default function IndiaDoseOutcomePanel({ assessment, regimenInput, continuityObservations, onCorrect }) {
  const outcome=indiaDoseOutcome(assessment);
  if(!outcome)return null;
  return <div className="md-candidate-callout" role="status">
    <strong>Indian dose &amp; frequency outcome — clinician review only</strong>
    <p><strong>Dose:</strong> {outcome.dose ?? 'Not safely determined'} — <strong>Frequency:</strong> {outcome.frequency ?? 'Not safely determined'}</p>
    <p>{outcome.status==='BLOCKED'?'Blocking clinical concern: urgent prescriber review.':outcome.candidate?'Provisional candidate from the existing Indian rule engine. Not an order.':'More information, evidence or clinical review is required. Do not administer or change treatment based on this result.'}</p>
    {outcome.candidate?.treatmentWindow && <div>
      <p>{outcome.candidate.treatmentWindow.duration} {outcome.candidate.treatmentWindow.administration}</p>
      <a href={outcome.candidate.treatmentWindow.source.url} target="_blank" rel="noreferrer">{outcome.candidate.treatmentWindow.source.revision}, {outcome.candidate.treatmentWindow.source.section}</a>
    </div>}
    <p><strong>DDI:</strong> {outcome.ddiStatus==='SCREENED_NO_UNRESOLVED_ALERTS'?'Screened; no unresolved configured alerts (not proof of safety).':outcome.ddiStatus==='REVIEW_REQUIRED'?'Interaction review required.':'Screening incomplete.'}</p>
    <p><strong>Switching:</strong> {outcome.switchStatus==='SUBMITTED_PLAN_REVIEWED'?'Submitted plan reviewed; prescriber sign-off required.':outcome.switchStatus==='NOT_REQUESTED'?'Not selected.':outcome.switchStatus==='INTENT_REQUIRED'?'Confirm intent.':'Transition review required; no start time or target regimen authorized.'}</p>
    {outcome.issues.length>0&&<><strong>What to complete before recalculation</strong><ul>{outcome.issues.map(issue=><li key={issue}>{issue}<DoseCorrectionLink target={outcome.issueActions?.find(item=>item.message===issue)?.target??'product'} onCorrect={onCorrect}/></li>)}</ul><p>Correct or re-enter the relevant data and repeat Medication Details. Do not assume that an unknown finding is negative.</p></>}
    {!outcome.candidate&&regimenInput&&<IndiaDoseResolutionGuide input={{...regimenInput,indication:assessment.indication,medication:regimenInput}} outcome={outcome} onCorrect={onCorrect}/>}
    <details><summary>Indian evidence and transition review</summary>
      <p><a href="https://doi.org/10.1016/j.ihj.2015.10.380" target="_blank" rel="noreferrer">Indian AF consensus (2015), sections 5.9–5.11 and Table 14</a>: assess anticoagulation continuity, INR and transition timing against the exact current product and approved hospital protocol. Do not apply a common INR threshold to every NOAC or assume overlap is safe.</p>
      <p><a href="https://doi.org/10.25259/ANAMS_TFR_01_2024" target="_blank" rel="noreferrer">NAMS VTE task force (2024)</a>: confirm indication, treatment phase, renal function and interacting drugs. International references are supportive, not Indian product authorization.</p>
      <p>Uploaded Pradaxa evidence is dated 3 January 2020; Dablexa and the uploaded MSN dabigatran insert contain conflicting renal provisions. These do not activate new regimens. The local hospital switching protocol and independent clinical sign-off remain required.</p>
    </details>
    {regimenInput&&assessment.profile&&<IndiaRegimenReconciliationPanel continuityObservations={continuityObservations} context={{input:regimenInput,mode:'exact',profile:assessment.profile,outcome}}/>}
    <small>Independent clinician approval and current Indian product verification are mandatory.</small>
  </div>;
}
