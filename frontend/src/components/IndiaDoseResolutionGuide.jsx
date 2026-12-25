import { indiaDoseResolutionGuide } from './indiaDoseResolutionGuide.mjs';

export default function IndiaDoseResolutionGuide({ input, outcome }) {
  const guide=indiaDoseResolutionGuide({...input,outcome});
  if(!guide||outcome?.candidate)return null;
  return <div className="review-dose-candidate-note">
    {guide.tasks.length>0&&<>
      <strong>Information to verify before a dose can be assessed</strong>
      <ul>{guide.tasks.map(({section,message})=><li key={message}><strong>{section}:</strong> {message}</li>)}</ul>
      <p>Correct the relevant assessment step and recalculate. Missing information is not a negative safety finding.</p>
    </>}
    <details>
      <summary>Indian prescribing information — reference library, not a patient dose</summary>
      <p>No dose or frequency has been selected for this patient. These documents require independent confirmation of the actual product, indication and individual risks.</p>
      {guide.documentaryOptions.length>0?<ul>{guide.documentaryOptions.map(line=><li key={line}>{line}</li>)}</ul>:<p>Numerical examples are not displayed for this incomplete, blocked or separately reviewed clinical context. Consult the original documents with the treating clinician.</p>}
      <ul>{guide.sources.map(({name,url})=><li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{name}</a></li>)}</ul>
      <small>Do not initiate, change, administer or switch anticoagulants from this section.</small>
    </details>
  </div>;
}
