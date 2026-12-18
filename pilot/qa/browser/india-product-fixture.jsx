import { createRoot } from 'react-dom/client';
import MedicationDetails from './src/components/MedicationDetails.jsx';
import './src/index.css';

createRoot(document.querySelector('#root')).render(
  <MedicationDetails
    regulatoryRegion="INDIA"
    patient={{ age: 70, sex: 'male', weight: 75 }}
    laboratoryVitals={{ crcl: 75, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' }}
    clinicalInfo={{ indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' }}
    initialData={{
      noacUnderAssessment: 'Apixaban', apixabanProfile: 'PFIZER_INDIA_PI',
      medicationReconciliationStatus: 'EMPTY_CONFIRMED', medications: [],
      severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No'
    }}
    onDraftChange={value => { window.result = value; }}
  />
);
