import DoseCorrectionLink from './DoseCorrectionLink.jsx';
import { indiaDoseResolutionGuide } from './indiaDoseResolutionGuide.mjs';

export default function IndiaDoseResolutionGuide({ input, outcome, onCorrect }) {
  const guide=indiaDoseResolutionGuide({...input,outcome});
  if(outcome?.candidate)return null;
  const editable=typeof onCorrect==='function';
  if(!guide)return editable?<div className="review-dose-candidate-note"><button type="button" className="nc-dose-correction-link" onClick={()=>onCorrect('product')}>Review NOAC selection and evidence · Step 4</button></div>:null;
  return <div className="review-dose-candidate-note">
    {outcome?.status==='BLOCKED'&&<p role="alert"><strong>Clinical hold:</strong> Review actual findings with the treating clinician. Do not change accurate positive findings to obtain a dose.</p>}
    {guide.tasks.length>0&&<>
      <strong>Information to verify before a dose can be assessed</strong>
      <ul className="nc-dose-correction-list">{guide.tasks.map(({section,message,target,kind,destination})=><li key={target+':'+message}>
        <strong>{section}:</strong> {message}
        {editable&&destination&&<DoseCorrectionLink target={target} onCorrect={onCorrect} verb={kind==='CLINICAL_REVIEW'?'Review':'Open'}/>}
      </li>)}</ul>
      <p>{editable?'Enter verified information only, then use Next through Medication Details to recalculate.':'Review the original assessment with the treating clinician.'} Missing information is not a negative safety finding. Accurate positive findings must remain recorded.</p>
    </>}
    {editable&&<button type="button" className="nc-dose-correction-link" onClick={()=>onCorrect('product')}>Review NOAC selection and evidence · Step 4</button>}
    <details>
      <summary>Indian prescribing information — reference library, not a patient dose</summary>
      <p>No dose or frequency has been selected for this patient. These documents require independent confirmation of the actual product, indication and individual risks.</p>
      {guide.documentaryOptions.length>0?<ul>{guide.documentaryOptions.map(line=><li key={line}>{line}</li>)}</ul>:<p>Numerical examples are not displayed for this incomplete, blocked or separately reviewed clinical context. Consult the original documents with the treating clinician.</p>}
      <ul>{guide.sources.map(({name,url})=><li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{name}</a></li>)}</ul>
      <small>Do not initiate, change, administer or switch anticoagulants from this section.</small>
    </details>
  </div>;
}
