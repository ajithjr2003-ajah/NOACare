import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import ClinicalInfo from './src/components/ClinicalInfo.jsx';
import MedicationDetails from './src/components/MedicationDetails.jsx';
import './src/index.css';

const params = new URLSearchParams(location.search);
const region = params.get('region');
const mode = params.get('mode');
const meds = mode === 'vascular' ? [{ id: 'aspirin', name: 'aspirin', route: 'Oral', routeConfirmed: true,
  dose: '81 mg', frequency: 'Once daily' }] : [];
const patient = { age: 65, sex: 'male', weight: 78 };
const details = { indication: 'DVT', rivaroxabanTreatmentDay: '22', treatmentPhase: 'TREATMENT',
  activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' };
function Fixture() {
  const [clinical, setClinical] = useState(details);
  const [medication, setMedication] = useState(mode === 'renal');
  return medication ? <MedicationDetails
    regulatoryRegion={region} patient={patient} clinicalInfo={clinical}
    laboratoryVitals={{ crcl: mode === 'renal' ? 15 : 65, serumCreatinine: 1.2, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' }}
    initialData={{ noacUnderAssessment: 'Rivaroxaban', medicationReconciliationStatus: meds.length ? 'COMPLETE' : 'EMPTY_CONFIRMED',
      medications: meds, severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No' }}
    onDraftChange={value => { window.result = value; }} />
    : <><ClinicalInfo regulatoryRegion={region} patientData={patient} initialData={details} onDraftChange={setClinical} />
      <button onClick={() => setMedication(true)}>Open dosing assessment</button></>;
}
createRoot(document.querySelector('#root')).render(<Fixture />);
