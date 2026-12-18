import React from 'react';
import { createRoot } from 'react-dom/client';
import PatientDetails from './src/components/PatientDetails.jsx';
import LaboratoryVitals from './src/components/LaboratoryVitals.jsx';
import ClinicalInfo from './src/components/ClinicalInfo.jsx';
import './src/index.css';
const patient = { age: 68, weight: 50.01, creatinine: 1 };
createRoot(document.querySelector('#root')).render(
  location.search.includes('labs')
  ? <LaboratoryVitals patient={{ ...patient, sex: 'male' }} onNext={value => { window.result = value; }} />
  : location.search.includes('vte-phase')
  ? <ClinicalInfo
      patientData={{ ...patient, sex: 'male' }}
      initialData={{ indication: 'DVT', diagnosisDate: '2026-01-01' }}
      regulatoryRegion="EU"
      onNext={value => { window.result = value; }}
    />
  : <PatientDetails initialData={patient} />
);
