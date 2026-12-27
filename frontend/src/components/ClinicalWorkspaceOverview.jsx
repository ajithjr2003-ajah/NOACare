import {clinicalWorkspaceOverview} from './clinicalWorkspaceOverview.mjs';
import './ClinicalWorkspaceOverview.css';

export default function ClinicalWorkspaceOverview({integrated,riskRows,switchRequested,onJump}){
 const modules=clinicalWorkspaceOverview(integrated,riskRows,{switchRequested});
 if(!modules.length)return null;
 return <section className="nc-clinical-overview" aria-labelledby="nc-clinical-overview-title">
  <header>
   <div><h2 id="nc-clinical-overview-title">Clinical assessment overview</h2><p>Review all five clinical modules. A calculated score or recorded review is not clinical clearance; server verification and independent clinical approval are required.</p></div>
   <span className="nc-clinical-overview-tag">{integrated.currentWorkflowRecorded===true?'Current review records present':'Repeat current medication review'}</span>
  </header>
  <div className="nc-clinical-module-grid">
   {modules.map(module=><article className="nc-clinical-module" key={module.key}>
    <h3>{module.label}</h3>
    <strong className="nc-clinical-module-status">{module.displayStatus}</strong>
    {!!module.scores.length&&<dl>{module.scores.map(score=><div className="nc-clinical-score" key={score.key}><dt>{score.label}</dt><dd><strong>{score.value}</strong><small>{score.note}</small></dd></div>)}</dl>}
    {module.destination&&onJump&&<button className="nc-clinical-review-link" type="button" onClick={()=>onJump(module.destination)}>Review details <span aria-hidden="true">→</span></button>}
   </article>)}
  </div>
 </section>;
}
