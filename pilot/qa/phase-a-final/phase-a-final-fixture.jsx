import { createRoot } from 'react-dom/client';
import MedicationDetails from './src/components/MedicationDetails.jsx';
import './src/index.css';

const region = new URLSearchParams(location.search).get('region');
createRoot(document.querySelector('#root')).render(<MedicationDetails
  regulatoryRegion={region}
  patient={{ age: 67, sex: 'male', weight: 75 }}
  laboratoryVitals={{ crcl: 15, serumCreatinine: 1.6, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' }}
  clinicalInfo={{ indication: 'ORTHO_VTEP', orthopaedicProcedure: 'HIP', orthopaedicHours: 12, orthopaedicHaemostasis: 'Yes', orthopaedicNeuraxialSafety: 'Yes', orthopaedicFirstDose: 'Yes', activeMajorBleeding: 'No',
    mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' }}
  initialData={{ noacUnderAssessment: 'Apixaban', apixabanProfile: 'PFIZER_INDIA_PI', medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    medications: [], severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }}
  onDraftChange={result => { window.result = result; }}
/>);
