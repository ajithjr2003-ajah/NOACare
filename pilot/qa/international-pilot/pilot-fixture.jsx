import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import LaboratoryVitals from './src/components/LaboratoryVitals.jsx';
import MedicationDetails from './src/components/MedicationDetails.jsx';
import './src/index.css';

const spec = new URLSearchParams(location.search);
const region = spec.get('region');
const duplicated = spec.get('scenario') === 'duplicate';
const patient = { age: 68, sex: 'male', weight: 72 };
const clinical = { indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' };
const meds = duplicated ? ['aspirin', 'acetylsalicylic acid'].map((name,i) => ({
  id: String(i), name, dose: '81 mg', route: 'Oral', routeConfirmed: true, frequency: 'Once daily'
})) : [];
export function Fixture() {
  const [labs,setLabs] = useState(null);
  return labs
    ? <MedicationDetails patient={patient} clinicalInfo={clinical} regulatoryRegion={region} laboratoryVitals={labs}
      initialData={{ noacUnderAssessment: 'Apixaban', apixabanProfile: 'PFIZER_INDIA_PI', medications: meds,
        medicationReconciliationStatus: duplicated ? 'COMPLETE' : 'EMPTY_CONFIRMED',
        severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }}
      onDraftChange={value => { window.result = value; }} />
    : <LaboratoryVitals patient={patient} clinicalInfo={clinical}
      initialData={{ serumCreatinine: '1.1', liverDisease: 'No', cirrhosis: 'No', activeBleeding: 'No' }} onNext={setLabs} />;
}
createRoot(document.querySelector('#root')).render(<Fixture />);
