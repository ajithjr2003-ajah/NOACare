import { doseCorrectionRoute } from './doseCorrectionNavigation.mjs';
export default function DoseCorrectionLink({target,onCorrect,verb='Review'}){
 const route=doseCorrectionRoute(target);
 if(!route||typeof onCorrect!=='function')return null;
 return <button type="button" className="nc-dose-correction-link" onClick={()=>onCorrect(target)}>{verb} {route.label} · Step {route.step}</button>;
}
