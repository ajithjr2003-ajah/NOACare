import {createRoot} from 'react-dom/client';
import LaboratoryVitals from './src/components/LaboratoryVitals.jsx';
import './src/index.css';
createRoot(document.querySelector('#root')).render(<LaboratoryVitals
 patient={{age:'68',sex:'male',weight:'75',creatinine:'1.5',creatinineUnit:'µmol/L',creatinineRaw:'132.6'}}
 initialData={{renalSpecialistReviewStatus:'DOCUMENTED'}}
 onNext={v=>{window.payload=v;}} onBack={()=>{}} />);
