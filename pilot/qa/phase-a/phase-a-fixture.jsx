import { createRoot } from 'react-dom/client';
import MedicationDetails from './src/components/MedicationDetails.jsx';
import './src/index.css';

const region = new URLSearchParams(location.search).get('region');
createRoot(document.querySelector('#root')).render(<MedicationDetails
  regulatoryRegion={region}
  patient={{ age: 67, sex: 'male', weight: 75 }}
  laboratoryVitals={{ crcl: region === 'USA' ? 15 : 30, serumCreatinine: 1.6, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' }}
  clinicalInfo={{ indication: 'DVT', treatmentPhase: 'TREATMENT', rivaroxabanTreatmentDay: 22, activeMajorBleeding: 'No',
    mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' }}
  initialData={{ noacUnderAssessment: 'Rivaroxaban', medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    medications: [], severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }}
  onDraftChange={result => { window.result = result; }}
/>);
