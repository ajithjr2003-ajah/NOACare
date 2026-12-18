import { createRoot } from 'react-dom/client';
import ClinicalInfo from './src/components/ClinicalInfo.jsx';
import MedicationDetails from './src/components/MedicationDetails.jsx';
import './src/index.css';

const oralOverlap = location.search.includes('oral-overlap');
const warfarin = location.search.includes('warfarin');
const edoxaban = location.search.includes('edoxaban');
const adjustment = location.search.includes('adjustment');
const switching = location.search.includes('switching');
const localDate = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0')].join('-');
const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1);
const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
window.nextDate = localDate(tomorrow);
window.previousDate = localDate(yesterday);

createRoot(document.querySelector('#root')).render(
  location.search.includes('ortho-form') ? <ClinicalInfo
    patientData={{ age: 68, sex: 'male', weight: 75 }}
    initialData={{ indication: 'ORTHO_VTEP' }}
    regulatoryRegion="EU"
    onDraftChange={value => { window.result = value; }}
  /> : <MedicationDetails
    regulatoryRegion={switching || warfarin || edoxaban || oralOverlap ? 'EU' : adjustment ? 'USA' : 'INDIA'}
    patient={{ age: 70, sex: 'male', weight: 75 }}
    laboratoryVitals={{ crcl: 75, serumCreatinine: 1.1, activeBleeding: 'No', liverDisease: 'No', cirrhosis: 'No' }}
    clinicalInfo={{ indication: 'NVAF', activeMajorBleeding: 'No', mechanicalValve: 'No', rheumaticMitralStenosis: 'No', pregnancy: 'No' }}
    initialData={{
      severeHypersensitivity: 'No', hepaticCoagulopathy: 'No', triplePositiveAPS: 'No', breastfeeding: 'No',
      ...(oralOverlap ? {
        noacUnderAssessment: 'Edoxaban', isSwitching: 'Yes', currentAnticoagulant: 'Edoxaban', newAnticoagulant: 'Warfarin',
        currentDose: '60 mg', currentFrequency: 'Once daily', lastDoseDate: localDate(yesterday), lastDoseTime: '12:00',
        switchDate: localDate(tomorrow), switchTime: '12:00',
        switchProductName: 'Lixiana', switchProductPresentation: '60 mg tablet', switchProductIdentityVerified: true,
        switchSourceRevisionVerified: true, switchIndicationMappingVerified: true,
        medicationReconciliationStatus: 'EMPTY_CONFIRMED', medications: []
      } : warfarin ? {
        noacUnderAssessment: 'Apixaban', isSwitching: 'Yes', currentAnticoagulant: 'Apixaban', newAnticoagulant: 'Warfarin',
        currentDose: '5 mg', currentFrequency: 'Twice daily', lastDoseDate: localDate(yesterday), lastDoseTime: '12:00',
        switchDate: localDate(new Date(Date.now() - 3 * 86400000)), switchTime: '08:00',
        switchProductName: 'Eliquis', switchProductPresentation: '5 mg tablet', switchProductIdentityVerified: true,
        switchSourceRevisionVerified: true, switchIndicationMappingVerified: true,
        medicationReconciliationStatus: 'EMPTY_CONFIRMED', medications: []
      } : edoxaban ? {
        noacUnderAssessment: 'Edoxaban', medicationReconciliationStatus: 'COMPLETE',
        medications: [{ id: 'k1', name: 'dronedarone', route: 'Oral', routeConfirmed: true }]
      } : switching ? {
        noacUnderAssessment: 'Edoxaban', isSwitching: 'Yes', currentAnticoagulant: 'Low-molecular-weight heparin (LMWH)', newAnticoagulant: 'Edoxaban',
        lastDoseDate: localDate(yesterday), lastDoseTime: '12:00', switchDate: localDate(tomorrow), switchTime: '12:00',
        switchProductName: 'Lixiana', switchProductPresentation: '60 mg film-coated tablets', switchProductIdentityVerified: true,
        switchSourceRevisionVerified: true, switchIndicationMappingVerified: true,
        medicationReconciliationStatus: 'EMPTY_CONFIRMED', medications: []
      } : adjustment ? {
        noacUnderAssessment: 'Apixaban', currentAnticoagulant: 'Apixaban', isSwitching: 'No',
        currentDose: '5 mg', currentFrequency: 'Twice daily', medicationReconciliationStatus: 'COMPLETE',
        medications: [{ id: 'k1', name: 'ketoconazole', route: 'Oral', routeConfirmed: true }]
      } : {
        noacUnderAssessment: 'Apixaban', apixabanProfile: 'PFIZER_INDIA_PI', medicationReconciliationStatus: 'COMPLETE',
        medications: [{ id: 'a1', name: 'atenolol', route: 'Oral', routeConfirmed: true }]
      })
    }}
    onDraftChange={value => { window.result = value; }}
  />
);
