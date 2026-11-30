import { useEffect, useMemo, useState } from 'react';
import './Dashboard.css';
import dashboardBackground from './assets/dashboard-bg.png';
import heroImage from './assets/hero.png';

function renderProfileDetails(details) {
  const labels = {
    patientId: 'Patient ID',
    patientCode: 'Patient Code',
    age: 'Age',
    sex: 'Sex',
    height: 'Height',
    weight: 'Weight',
    bmi: 'Body Mass Index (BMI)',
    bmiStatus: 'BMI Category',
    crcl: 'Creatinine Clearance (CrCl)',
    cockcroftGaultCrCl: 'Cockcroft–Gault CrCl',
    creatinine: 'Serum Creatinine',
    serumCreatinine: 'Serum Creatinine',
    liverStatus: 'Liver Status',
    indication: 'Clinical Indication',
    afType: 'Atrial Fibrillation Type',
    vteType: 'VTE Type',
    lvtCause: 'LVT Cause',
    lvef: 'Left Ventricular Ejection Fraction',
    diagnosisDate: 'Diagnosis Date',
    treatmentStatus: 'Treatment Status',
    heartFailure: 'Heart Failure',
    hypertension: 'Hypertension',
    diabetes: 'Diabetes',
    strokeHistory: 'Stroke History',
    vascularDisease: 'Vascular Disease',
    anemia: 'Anemia',
    bleedingHistory: 'Bleeding History',
    activeCancer: 'Active Cancer',
    renalDysfunction: 'Renal Dysfunction',
    chronicCardiopulmonary: 'Chronic Cardiopulmonary Disease',
    oxygenSaturation: 'Oxygen Saturation',
    thrombusLocation: 'Thrombus Location',
    thrombusMorphology: 'Thrombus Morphology',
    imagingMethod: 'Imaging Method',
    previousEmbolism: 'Previous Embolism',
    followUpImaging: 'Follow-up Imaging',
    activeMajorBleeding: 'Active Major Bleeding',
    mechanicalValve: 'Mechanical Heart Valve',
    rheumaticMitralStenosis: 'Rheumatic Mitral Stenosis',
    antiphospholipidSyndrome: 'Antiphospholipid Syndrome',
    hemoglobin: 'Haemoglobin',
    hematocrit: 'Haematocrit',
    platelets: 'Platelets',
    egfr: 'eGFR',
    ast: 'AST',
    alt: 'ALT',
    bilirubin: 'Total Bilirubin',
    albumin: 'Albumin',
    inr: 'INR',
    pt: 'Prothrombin Time',
    aptt: 'aPTT',
    systolic: 'Systolic Blood Pressure',
    systolicBloodPressure: 'Systolic Blood Pressure',
    diastolic: 'Diastolic Blood Pressure',
    diastolicBloodPressure: 'Diastolic Blood Pressure',
    heartRate: 'Heart Rate',
    respiratoryRate: 'Respiratory Rate',
    spo2: 'SpO₂',
    temperature: 'Temperature',
    cirrhosis: 'Cirrhosis',
    liverDisease: 'Liver Disease',
    encephalopathy: 'Encephalopathy',
    ascites: 'Ascites',
    childPugh: 'Child–Pugh Assessment',
    interpretation: 'Laboratory Interpretation',
    assessments: 'Clinical Risk Assessments',
    assessmentInputs: 'Assessment Inputs',
    safetyWarnings: 'Safety Warnings',
    currentAnticoagulant: 'Current Anticoagulant',
    currentDose: 'Current Dose',
    currentFrequency: 'Current Frequency',
    isSwitching: 'Switching Anticoagulant',
    newAnticoagulant: 'New Anticoagulant',
    switchReason: 'Reason for Switching',
    medications: 'Concomitant Medicines',
    medicationEntry: 'Medication Entry',
    interactionReview: 'Drug Interaction Review',
    medicationReviewCompleted: 'Medication Review Completed',
    missedDoses: 'Missed Doses',
    adherence: 'Medication Adherence',
    lastDoseDate: 'Last Dose Date',
    lastDoseTime: 'Last Dose Time',
    score: 'Score',
    status: 'Status',
    complete: 'Assessment Completed',
    completed: 'Completed',
    total: 'Total Score',
    message: 'Clinical Message',
    recommendations: 'Recommendations',
    alerts: 'Interaction Alerts',
    alertCount: 'Number of Alerts',
    reviewStatus: 'Review Status',
    name: 'Name',
    value: 'Value',
    unit: 'Unit',
    range: 'Reference Range',
    severity: 'Severity',
    detail: 'Clinical Interpretation',
    criteria: 'Scoring Criteria',
    points: 'Points',
    components: 'Components',
    route: 'Route',
    dose: 'Dose',
    frequency: 'Frequency',
    strength: 'Strength',
    category: 'Category',
    purpose: 'Purpose',
    notes: 'Notes',
    items: 'Assessment Components',
    totalScore: 'Total Score',
    clinicalMessage: 'Clinical Message',
    recommendations: 'Recommendations'
  };

  const units = {
    age: 'years',
    height: 'cm',
    weight: 'kg',
    bmi: 'kg/m²',
    crcl: 'mL/min',
    cockcroftGaultCrCl: 'mL/min',
    creatinine: 'mg/dL',
    serumCreatinine: 'mg/dL',
    hemoglobin: 'g/dL',
    hematocrit: '%',
    platelets: '/µL',
    egfr: 'mL/min/1.73 m²',
    ast: 'U/L',
    alt: 'U/L',
    bilirubin: 'mg/dL',
    albumin: 'g/dL',
    systolic: 'mmHg',
    systolicBloodPressure: 'mmHg',
    diastolic: 'mmHg',
    diastolicBloodPressure: 'mmHg',
    heartRate: 'bpm',
    respiratoryRate: '/min',
    spo2: '%',
    temperature: '°C',
    lvef: '%'
  };

  const getLabel = (key) => {
    if (labels[key]) return labels[key];

    return String(key)
      .replace(/([A-Z])/g, ' $1')
      .replace(/[_-]/g, ' ')
      .replace(/\b\w/g, letter => letter.toUpperCase())
      .trim();
  };

  // Convert JSON-formatted strings into real objects or arrays.
  const parseValue = (value) => {
    if (typeof value !== 'string') return value;

    const trimmed = value.trim();

    if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return value;
      }
    }

    return value;
  };

  const renderValue = (key, originalValue) => {
    const value = parseValue(originalValue);

    if (
      value === null ||
      value === undefined ||
      value === ''
    ) {
      return <span className="profile-not-recorded">Not recorded</span>;
    }

    if (typeof value === 'boolean') {
      return <span>{value ? 'Yes' : 'No'}</span>;
    }

    if (Array.isArray(value)) {
      if (value.length === 0) {
        return <span>None recorded</span>;
      }

      return (
        <div className="profile-array-list">
          {value.map((item, index) => (
            <div className="profile-array-card" key={`${key}-${index}`}>
              {typeof parseValue(item) === 'object' && item !== null
                ? renderObject(parseValue(item))
                : <span>{String(item)}</span>}
            </div>
          ))}
        </div>
      );
    }

    if (typeof value === 'object') {
      return renderObject(value);
    }

    const displayValue = String(value);
    const unit = units[key];

    return (
      <span>
        {displayValue}
        {unit && !displayValue.includes(unit) ? ` ${unit}` : ''}
      </span>
    );
  };

  const renderObject = (object) => {
    if (!object || typeof object !== 'object') {
      return <span>Not recorded</span>;
    }

    const entries = Object.entries(object).filter(
      ([, value]) =>
        value !== undefined &&
        value !== null &&
        value !== ''
    );

    if (entries.length === 0) {
      return <span>Not recorded</span>;
    }

    return (
      <div className="profile-nested-grid">
        {entries.map(([key, value]) => (
          <div className="profile-nested-item" key={key}>
            <span>{getLabel(key)}</span>
            <div className="profile-detail-value">
  {renderValue(key, value)}
</div>
          </div>
        ))}
      </div>
    );
  };

  const parsedDetails = parseValue(details);

  if (
    !parsedDetails ||
    typeof parsedDetails !== 'object'
  ) {
    return <p className="profile-empty">No information recorded.</p>;
  }

  const entries = Object.entries(parsedDetails).filter(
    ([, value]) =>
      value !== undefined &&
      value !== null &&
      value !== ''
  );

  if (entries.length === 0) {
    return <p className="profile-empty">No information recorded.</p>;
  }

  return (
    <div className="profile-detail-grid">
      {entries.map(([key, value]) => (
        <div className="profile-detail-item" key={key}>
          <span>{getLabel(key)}</span>
          <div className="profile-nested-value">
  {renderValue(key, value)}
</div>
        </div>
      ))}
    </div>
  );
}

function profileHasValue(value) {
  if (value === null || value === undefined || value === '') return false;

  if (typeof value === 'string') {
    return !['unknown', 'not recorded', 'not assessed'].includes(
      value.trim().toLowerCase()
    );
  }

  return true;
}

function ProfileInfoItem({ label, value, unit = '' }) {
  if (!profileHasValue(value)) return null;

  return (
    <div className="profile-info-item">
      <span>{label}</span>
      <strong>
        {String(value)}
        {unit && !String(value).includes(unit) ? ` ${unit}` : ''}
      </strong>
    </div>
  );
}

function ProfileSection({ title, children }) {
  return (
    <section className="profile-summary-section">
      <h4>{title}</h4>
      {children}
    </section>
  );
}

function Dashboard({ user, onLogout, onStartAssessment }) {
  const API_URL = 'http://localhost:5000/api';

  // Dashboard states
  const [activePage, setActivePage] = useState('Home');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);

  // Patient list states
  const [patients, setPatients] = useState([]);
  const [patientSearch, setPatientSearch] = useState('');
  const [patientsLoading, setPatientsLoading] = useState(false);
  const [patientsError, setPatientsError] = useState('');
  // NOAC Assessment states
const [selectedNoacPatient, setSelectedNoacPatient] = useState(null);
const [noacAssessmentStage, setNoacAssessmentStage] = useState('patient-selection');
  // Patient profile states
  const [selectedPatientProfile, setSelectedPatientProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

const [dashboardSummary, setDashboardSummary] = useState({
  draft_assessments: 0,
  completed_assessments: 0,
  total_assessments: 0
});

const [refreshKey, setRefreshKey] = useState(0);
  // Retrieve patients from the authenticated backend
  useEffect(() => {
     if (!['Patient List', 'NOAC Assessment'].includes(activePage)) return;

    const fetchPatients = async () => {
      if (!user?.token) {
        setPatientsError('Authentication token is missing. Please log in again.');
        return;
      }

      setPatientsLoading(true);
      setPatientsError('');

      try {
        const response = await fetch(`${API_URL}/patients`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${user.token}`,
            'Content-Type': 'application/json'
          }
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Unable to retrieve patients.');
        }

      setPatients(Array.isArray(data.patients) ? data.patients : []);

setDashboardSummary({
  draft_assessments: Number(data.summary?.draft_assessments || 0),
  completed_assessments: Number(data.summary?.completed_assessments || 0),
  total_assessments: Number(data.summary?.total_assessments || 0)
});
      } catch (error) {
        setPatientsError(error.message || 'Unable to connect to the backend.');
      } finally {
        setPatientsLoading(false);
      }
    };

    fetchPatients();
 }, [activePage, user?.token, refreshKey]);
  // Filter patients based on the search input
  const filteredPatients = useMemo(() => {
    const search = patientSearch.trim().toLowerCase();

    if (!search) return patients;

    return patients.filter(patient =>
      String(patient.patient_code || '')
        .toLowerCase()
        .includes(search)
    );
  }, [patients, patientSearch]);

// Open an individual patient's profile
const openPatientProfile = async (patientDatabaseId) => {
  if (!user?.token) {
    setProfileError('Login session missing. Please log in again.');
    return;
  }

  setProfileLoading(true);
  setProfileError('');
  setSelectedPatientProfile(null);
  setActivePage('Patient Profile');

  try {
    const response = await fetch(
      `${API_URL}/patients/profile/${patientDatabaseId}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${user.token}`,
          'Content-Type': 'application/json'
        }
      }
    );


    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Unable to load patient profile.');
    }

    setSelectedPatientProfile(data);

  } catch (error) {
    setProfileError(
      error.message || 'Unable to retrieve patient profile.'
    );
  } finally {
    setProfileLoading(false);
  }
};

  // Dashboard navigation
  const navigation = [
    { name: 'Home', icon: '⌂' },
    { name: 'New Patient', icon: '♙' },
    { name: 'Patient List', icon: '♧' },
    { name: 'NOAC Assessment', icon: '▤' },
    { name: 'Drug Interactions', icon: '⚕' },
    { name: 'Bleeding Risk', icon: '◈' },
    { name: 'Anticoagulant Switching', icon: '⇄' },
    { name: 'Guidelines', icon: '▣' },
    { name: 'Reports', icon: '▥' },
    { name: 'Settings', icon: '⚙' }
  ];

  const features = [
    {
      title: 'New Patient',
      description: 'Register a patient and begin a NOAC assessment.',
      icon: '♙',
      color: 'blue',
      page: 'New Patient'
    },
    {
      title: 'Patient List',
      description: 'View and manage registered patients.',
      icon: '▤',
      color: 'green',
      page: 'Patient List'
    },
    {
      title: 'NOAC Assessment',
      description: 'Evaluate NOAC selection, dose and eligibility.',
      icon: '💊',
      color: 'purple',
      page: 'NOAC Assessment'
    },
    {
      title: 'Safety Tools',
      description: 'Review interactions and bleeding risks.',
      icon: '✓',
      color: 'red',
      page: 'Drug Interactions'
    }
  ];

  // User details
  const fullName =
    user?.full_name || 'Healthcare Professional';

  const firstName = fullName.split(' ')[0];

  const profession =
    user?.profession_role || 'Healthcare Professional';

  // Start a new assessment through App.jsx
  const startNewAssessment = () => {
  console.log('New Patient button clicked');
  console.log('onStartAssessment:', onStartAssessment);

  if (typeof onStartAssessment === 'function') {
    onStartAssessment();
  } else {
    alert('Assessment connection is missing. Check App.jsx.');
  }

  setProfileOpen(false);
};

  // Dashboard navigation
  const openPage = (name) => {
    setActivePage(name);
    setProfileOpen(false);
  };

  // Active navigation state
  const isNavigationActive = (name) => {
    if (name === 'New Patient') {
      return activePage === 'New Patient';
    }

    return activePage === name;
  };

  // Render
return (
  <div
  className={`noac-dashboard dashboard-shell ${
    sidebarOpen ? 'sidebar-is-open' : 'sidebar-is-closed'
  }`}
  style={{
    '--dashboard-background': `url("${dashboardBackground}")`
  }}
>

      {/* TOP HEADER */}
      <header className="dashboard-topbar">

       <button
  type="button"
  className="menu-toggle"
  onClick={() => setSidebarOpen(prev => !prev)}
  aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
  aria-expanded={sidebarOpen}
>
  ☰
</button>

        <div className="topbar-brand">
          <img src="/assets/noacare-logo.png" alt="NOACare" />
          <span className="topbar-brand-name">NOACare</span>
          <small>Clinical Decision Support</small>
        </div>

        <div className="topbar-right">

          <div className="secure-label">
            <span className="secure-dot"></span>
            Secure Clinical Workspace
          </div>

          <div className="profile-wrapper">

            <button
              className="profile-button"
              onClick={() => setProfileOpen(prev => !prev)}
              aria-expanded={profileOpen}
            >
              <span className="profile-avatar">
                {fullName.charAt(0).toUpperCase()}
              </span>

              <span className="profile-details">
                <strong>{fullName}</strong>
                <small>{profession}</small>
              </span>

              <span className="profile-arrow">⌄</span>
            </button>

            {profileOpen && (
              <div className="profile-dropdown">

                <div className="dropdown-user">
                  <strong>{fullName}</strong>
                  <small>
                    {user?.professional_email || ''}
                  </small>
                </div>

                <button
                  onClick={() => openPage('Settings')}
                >
                  Account Settings
                </button>

                <button
                  className="dropdown-logout"
                  onClick={onLogout}
                >
                  Logout
                </button>

              </div>
            )}

          </div>
        </div>
      </header>

      {/* DASHBOARD BODY */}
      <div className="dashboard-body">

        {/* SIDEBAR */}
        <aside
        className={`dashboard-sidebar ${
  sidebarOpen ? 'sidebar-expanded' : 'sidebar-hidden'
}`}
        >

          <div className="sidebar-section-label">
            WORKSPACE
          </div>

          <nav className="sidebar-navigation">

            {navigation.map((item) => (
              <button
                key={item.name}
                className={`nav-item ${
                  isNavigationActive(item.name)
                    ? 'nav-active'
                    : ''
                }`}
                onClick={() => {
                  if (item.name === 'New Patient') {
                    startNewAssessment();
                  } else {
                    openPage(item.name);
                  }
                }}
                title={item.name}
                aria-current={
                  isNavigationActive(item.name)
                    ? 'page'
                    : undefined
                }
              >

                <span className="nav-icon">
                  {item.icon}
                </span>

                {sidebarOpen && (
                  <span>{item.name}</span>
                )}

              </button>
            ))}

          </nav>

          {sidebarOpen && (
            <div className="sidebar-bottom">

              <div className="sidebar-support-icon">
                i
              </div>

              <strong>Clinical Support</strong>

              <p>
                Evidence-based anticoagulation support.
              </p>

              <small>NOACare Version 1.0</small>

            </div>
          )}

        </aside>

        {/* MAIN CONTENT */}
        <main className="dashboard-main">

          {/* HOME PAGE */}
          {activePage === 'Home' && (
            <>

              <section className="welcome-banner">

                <div>

                  <span className="eyebrow">
                    CLINICAL WORKSPACE
                  </span>

                  <h1>
                    Welcome back, {firstName}
                  </h1>

                  <p>
                    Your workspace for safer and
                    evidence-based NOAC therapy management.
                  </p>

                  <button
                    className="primary-action"
                    onClick={startNewAssessment}
                  >
                    Start New Assessment
                    <span>→</span>
                  </button>

                </div>

                <div className="welcome-art">
                  <img
                    src={heroImage}
                    alt="NOACare clinical illustration"
                  />
                </div>

              </section>

              <div className="section-heading">

                <div>
                  <h2>Clinical Workspace</h2>
                  <p>Select a module to continue.</p>
                </div>

                <span className="workspace-badge">
                  PROFESSIONAL ACCESS
                </span>

              </div>

              <section className="feature-grid">

                {features.map((feature) => (
                  <button
                    key={feature.title}
                    className={`feature-card feature-${feature.color}`}
                    onClick={() => {
                      if (feature.page === 'New Patient') {
                        startNewAssessment();
                      } else {
                        openPage(feature.page);
                      }
                    }}
                  >

                    <span className="feature-icon">
                      {feature.icon}
                    </span>

                    <strong>{feature.title}</strong>

                    <p>{feature.description}</p>

                    <span className="feature-arrow">
                      →
                    </span>

                  </button>
                ))}

              </section>

              <div className="section-heading secondary-heading">

                <div>
                  <h2>Clinical Tools</h2>
                  <p>Additional clinical modules.</p>
                </div>

              </div>

              <section className="tools-grid">

                {navigation.slice(4).map((item) => (
                  <button
                    className="tool-card"
                    key={item.name}
                    onClick={() => openPage(item.name)}
                  >

                    <span>{item.icon}</span>

                    <strong>{item.name}</strong>

                    <span className="tool-arrow">→</span>

                  </button>
                ))}

              </section>

              <section className="dashboard-notice">

                <span>ⓘ</span>

                <div>

                  <strong>
                    Clinical Decision Support Notice
                  </strong>

                  <p>
                    NOACare is a research and clinical
                    decision support application.
                    All recommendations must be reviewed
                    by an authorized healthcare professional.
                    The application does not replace clinical judgment.
                  </p>

                </div>

              </section>

            </>
          )}


          {/* PATIENT LIST MODULE */}
          {activePage === 'Patient List' && (
            <section className="patient-list-page">

              <button
  type="button"
  className="back-link"
  onClick={() => openPage('Home')}
>
  <span aria-hidden="true">←</span>
  <span>BACK</span>
</button>

              <span className="eyebrow">
                NOACARE CLINICAL WORKSPACE
              </span>

              <h1>Patient List</h1>

              <p className="module-description">
                View patients registered under your professional account.
              </p>



{/* PATIENT SUMMARY */}
<div className="patient-summary-grid">

  {/* Total Patients */}
  <div className="patient-summary-card">
    <span>Total Patients</span>
    <strong>{patients.length}</strong>
  </div>

  {/* Draft Assessments */}
  <div className="patient-summary-card">
    <span>Draft Assessments</span>
    <strong>{dashboardSummary.draft_assessments}</strong>
  </div>

  {/* Completed Assessments */}
  <div className="patient-summary-card">
    <span>Completed Assessments</span>
    <strong>{dashboardSummary.completed_assessments}</strong>
  </div>

</div>


              {/* SEARCH */}
              <div className="patient-list-toolbar">

                <input
                  type="text"
                  placeholder="Search by patient code..."
                  value={patientSearch}
                  onChange={(event) => setPatientSearch(event.target.value)}
                />

              </div>

              {/* PATIENT TABLE */}
              <div className="patient-table-container">

                <div className="patient-table-heading">
                  <h2>Registered Patients</h2>
                  <span>{filteredPatients.length} records</span>
                </div>

                {patientsLoading && (
                  <p className="patient-list-message">
                    Loading patient records...
                  </p>
                )}

                {patientsError && (
                  <p className="patient-list-error">
                    {patientsError}
                  </p>
                )}

                {!patientsLoading && !patientsError && patients.length === 0 && (
                  <p className="patient-list-message">
                    No patients registered yet.
                  </p>
                )}

                {!patientsLoading &&
                  !patientsError &&
                  patients.length > 0 &&
                  filteredPatients.length === 0 && (
                    <p className="patient-list-message">
                      No patients match your search.
                    </p>
                  )}

                {!patientsLoading &&
                  !patientsError &&
                  filteredPatients.length > 0 && (

                    <div className="patient-table-scroll">

                      <table className="patient-table">

                        <thead>
                          <tr>
                            <th>Patient Code</th>
                            <th>Age</th>
                            <th>Sex</th>
                            <th>Assessments</th>
                            <th>Latest Status</th>
                            <th>Last Updated</th>
                            <th>Action</th>
                          </tr>
                        </thead>

                        <tbody>
                          {filteredPatients.map((patient) => (

                            <tr key={patient.id}>

                              <td>
                                <strong>{patient.patient_code}</strong>
                              </td>

                              <td>
                                {patient.patient_data?.age ?? '—'}
                              </td>

                              <td>
                                {patient.patient_data?.sex ?? '—'}
                              </td>

                              <td>
                                {patient.assessment_count ?? 0}
                              </td>

                              <td>
                                <span
                                  className={`patient-status ${
                                    patient.latest_assessment_status === 'completed'
                                      ? 'status-completed'
                                      : 'status-draft'
                                  }`}
                                >
                                  {patient.latest_assessment_status || 'Unknown'}
                                </span>
                              </td>

                              <td>
                                {patient.latest_assessment_updated_at
                                  ? new Date(
                                      patient.latest_assessment_updated_at
                                    ).toLocaleDateString('en-IN')
                                  : '—'}
                              </td>
<td>
  {patient.latest_assessment_status === 'draft' && patient.latest_assessment_id && (
    <button
      type="button"
      onClick={() => {
        if (typeof onResumeAssessment === 'function') {
          onResumeAssessment(patient);
        } else {
          alert('Resume connection is not available. Please check App.jsx.');
        }
      }}
      style={{
        padding: '8px 14px',
        marginRight: '8px',
        borderRadius: '7px',
        border: '1px solid #15803d',
        background: '#ffffff',
        color: '#15803d',
        cursor: 'pointer',
        fontWeight: 600
      }}
    >
      Resume Draft
    </button>
  )}
  <button
    type="button"
    onClick={() => openPatientProfile(patient.id)}
    style={{
      padding: '8px 14px',
      borderRadius: '7px',
      border: '1px solid #244b91',
      background: '#ffffff',
      color: '#244b91',
      cursor: 'pointer',
      fontWeight: 600
    }}
  >
    View Profile
  </button>
</td>
                            </tr>

                          ))}
                        </tbody>

                      </table>

                    </div>

                  )}

              </div>

              <p className="patient-list-disclaimer">
                Patient records are displayed for the authenticated
                healthcare professional. Clinical decisions must be
                reviewed by an authorized healthcare professional.
              </p>

            </section>
          )}

{/* PATIENT PROFILE PAGE */}
{activePage === 'Patient Profile' && (
  <section className="patient-profile-page">

  <button
  type="button"
  className="back-link"
  onClick={() => openPage('Patient List')}
>
  <span aria-hidden="true">←</span>
  <span>BACK</span>
</button>

    <span className="eyebrow">NOACARE CLINICAL WORKSPACE</span>

    <h1>Patient Profile</h1>

    {profileLoading && (
      <p>Loading patient profile...</p>
    )}

    {profileError && (
      <p className="patient-list-error">{profileError}</p>
    )}

    {!profileLoading && selectedPatientProfile && (
      <>
        <div className="patient-profile-header">
          <div>
            <span>Patient Code</span>
            <h2>{selectedPatientProfile.patient.patient_code}</h2>
          </div>

          <div>
            <span>Registered On</span>
            <strong>
              {new Date(
                selectedPatientProfile.patient.created_at
              ).toLocaleDateString('en-IN')}
            </strong>
          </div>

          <div>
            <span>Total Assessments</span>
            <strong>
              {selectedPatientProfile.assessments.length}
            </strong>
          </div>
        </div>

        <h2 className="profile-section-heading">
          Assessment History
        </h2>

        {selectedPatientProfile.assessments.length === 0 && (
          <p>No assessments found for this patient.</p>
        )}

        {selectedPatientProfile.assessments.map((assessment, index) => {
          const savedData = assessment.patient_data || {};

          return (
            <div className="patient-assessment-card" key={assessment.id}>

              <div className="patient-assessment-heading">
                <div>
                  <h3>Assessment {index + 1}</h3>
                  <small>
                    Assessment ID: {assessment.id}
                  </small>
                </div>

                <span
                  className={`patient-status ${
                    assessment.status === 'completed'
                      ? 'status-completed'
                      : 'status-draft'
                  }`}
                >
                  {assessment.status}
                </span>
              </div>

              <p>
                Last updated:{' '}
                {new Date(assessment.updated_at).toLocaleString('en-IN')}
              </p>

              <p>Current step: {assessment.current_step} of 5</p>


{/* CONCISE CLINICAL PATIENT PROFILE */}

{(() => {
  const patient = savedData;
  const clinical = savedData.clinicalInfo || {};
  const labs = savedData.laboratoryVitals || {};
  const meds = savedData.medicationDetails || {};

  const risk = clinical.assessments || {};
  const childPugh = labs.childPugh || {};
  const interaction = meds.interactionReview || {};

  const riskItems = [
    { label: 'CHA₂DS₂-VASc', data: risk.cha2ds2vasc },
    { label: 'HAS-BLED', data: risk.hasbled },
    { label: 'VTE-BLEED', data: risk.vteBleed },
    { label: 'HESTIA', data: risk.hestia },
    { label: 'sPESI', data: risk.spesi },
    { label: 'LVT Assessment', data: risk.lvt }
  ].filter(item =>
    item.data &&
    typeof item.data === 'object' &&
    (item.data.score !== null && item.data.score !== undefined ||
      item.data.status)
  );

  const laboratoryItems = [
    { label: 'Serum Creatinine', value: labs.creatinine ?? labs.serumCreatinine ?? patient.creatinine, unit: 'mg/dL' },
    { label: 'Creatinine Clearance', value: labs.crcl ?? labs.cockcroftGaultCrCl ?? patient.crcl, unit: 'mL/min' },
    { label: 'Haemoglobin', value: labs.hemoglobin, unit: 'g/dL' },
    { label: 'Platelets', value: labs.platelets, unit: '/µL' },
    { label: 'AST', value: labs.ast, unit: 'U/L' },
    { label: 'ALT', value: labs.alt, unit: 'U/L' },
    { label: 'Total Bilirubin', value: labs.bilirubin, unit: 'mg/dL' },
    { label: 'Albumin', value: labs.albumin, unit: 'g/dL' },
    { label: 'INR', value: labs.inr, unit: '' }
  ].filter(item => profileHasValue(item.value));

  const currentAnticoagulant =
    meds.currentAnticoagulant ||
    clinical.currentAnticoagulant;

  const childPughComplete = childPugh.complete === true;

  return (
    <div className="profile-summary">

      <ProfileSection title="Patient Overview">
        <div className="profile-summary-grid">
          <ProfileInfoItem label="Patient ID" value={patient.patientId} />
          <ProfileInfoItem label="Age" value={patient.age} unit="years" />
          <ProfileInfoItem label="Sex" value={patient.sex} />
          <ProfileInfoItem label="Height" value={patient.height} unit="cm" />
          <ProfileInfoItem label="Weight" value={patient.weight} unit="kg" />
          <ProfileInfoItem label="BMI" value={patient.bmi} unit="kg/m²" />
          <ProfileInfoItem label="BMI Category" value={patient.bmiStatus} />
          <ProfileInfoItem label="Creatinine Clearance" value={patient.crcl} unit="mL/min" />
          <ProfileInfoItem label="Serum Creatinine" value={patient.creatinine} unit="mg/dL" />
          <ProfileInfoItem label="Liver Status" value={patient.liverStatus} />
        </div>
      </ProfileSection>

      <ProfileSection title="Clinical Overview">
        <div className="profile-summary-grid">
          <ProfileInfoItem label="Clinical Indication" value={clinical.indication} />
          <ProfileInfoItem label="Atrial Fibrillation Type" value={clinical.afType} />
          <ProfileInfoItem label="VTE Type" value={clinical.vteType} />
          <ProfileInfoItem label="LVT Cause" value={clinical.lvtCause} />
          <ProfileInfoItem label="Diagnosis Date" value={clinical.diagnosisDate} />
          <ProfileInfoItem label="Treatment Status" value={clinical.treatmentStatus} />
          <ProfileInfoItem label="Heart Failure" value={clinical.heartFailure} />
          <ProfileInfoItem label="Hypertension" value={clinical.hypertension} />
          <ProfileInfoItem label="Diabetes" value={clinical.diabetes} />
          <ProfileInfoItem label="Stroke History" value={clinical.strokeHistory} />
          <ProfileInfoItem label="Active Cancer" value={clinical.activeCancer} />
          <ProfileInfoItem label="Bleeding History" value={clinical.bleedingHistory} />
        </div>
      </ProfileSection>

      <ProfileSection title="Risk Assessment Summary">
        {riskItems.length > 0 ? (
          <div className="profile-summary-grid">
            {riskItems.map(item => {
              const complete = item.data.complete === true;
              const score = item.data.score;

              return (
                <div className="profile-risk-item" key={item.label}>
                  <span>{item.label}</span>
                  <strong>
                    {score !== null && score !== undefined
                      ? score
                      : 'Not calculated'}
                  </strong>
                  <small>
                    {complete ? 'Completed' : 'Incomplete'}
                  </small>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="profile-empty">
            No completed or initiated risk assessments recorded.
          </p>
        )}

        {childPughComplete && (
          <div className="profile-risk-item profile-child-pugh">
            <span>Child–Pugh Assessment</span>
            <strong>
              Class {childPugh.category || 'Not specified'}
              {childPugh.total !== undefined
                ? ` · ${childPugh.total} points`
                : ''}
            </strong>
            <small>Assessment completed</small>
          </div>
        )}
      </ProfileSection>

      <ProfileSection title="Laboratory & Vitals">
        <div className="profile-summary-grid">
          {laboratoryItems.map(item => (
            <ProfileInfoItem
              key={item.label}
              label={item.label}
              value={item.value}
              unit={item.unit}
            />
          ))}
        </div>

        {laboratoryItems.length === 0 && (
          <p className="profile-empty">
            No laboratory values recorded.
          </p>
        )}

        <p className="profile-summary-note">
          Only recorded values are displayed. Missing values are not
          interpreted as normal.
        </p>
      </ProfileSection>

      <ProfileSection title="Medication Review">
        <div className="profile-summary-grid">
          <ProfileInfoItem
            label="Current Anticoagulant"
            value={currentAnticoagulant}
          />
          <ProfileInfoItem label="Current Dose" value={meds.currentDose} />
          <ProfileInfoItem label="Frequency" value={meds.currentFrequency} />
          <ProfileInfoItem label="Medication Adherence" value={meds.adherence} />
          <ProfileInfoItem label="Missed Doses" value={meds.missedDoses} />
          <ProfileInfoItem
            label="Interaction Alerts"
            value={interaction.alertCount}
          />
          <ProfileInfoItem
            label="Interaction Review"
            value={interaction.reviewStatus}
          />
        </div>

        {Array.isArray(interaction.alerts) &&
          interaction.alerts.length > 0 && (
            <div className="profile-alert-list">
              <strong>Interaction Alerts</strong>
              {interaction.alerts.map((alert, index) => (
                <p key={index}>
                  {typeof alert === 'string'
                    ? alert
                    : alert.message || alert.name || 'Review alert details'}
                </p>
              ))}
            </div>
          )}
      </ProfileSection>

      <div className="profile-summary-footer">
        <strong>Assessment Record</strong>
        <span>
          {assessment.status === 'completed'
            ? 'Assessment completed and saved.'
            : 'Assessment is still in progress.'}
        </span>
        <small>
          Last updated: {new Date(assessment.updated_at).toLocaleString('en-IN')}
        </small>
      </div>

    </div>
  );
})()}


            </div>
          );
        })}
      </>
    )}

  </section>
)}

{/* NOAC ASSESSMENT MODULE */}
{activePage === 'NOAC Assessment' &&
  noacAssessmentStage === 'patient-selection' && (
  <section className="module-page">

    <button
      type="button"
      className="back-link"
      onClick={() => openPage('Home')}
    >
      ← BACK
    </button>

    <span className="eyebrow">NOACARE CLINICAL WORKSPACE</span>

    <h1>NOAC Assessment</h1>

    <p className="module-description">
      Select a registered patient to begin clinical anticoagulation assessment.
    </p>

    <div className="patient-table-container">
      <div className="patient-table-heading">
        <h2>Select Patient</h2>
        <span>{patients.length} registered patients</span>
      </div>

      {patientsLoading && <p>Loading patients...</p>}

      {patientsError && (
        <p className="patient-list-error">{patientsError}</p>
      )}

      {!patientsLoading && !patientsError && patients.length === 0 && (
        <p className="patient-list-message">
          No registered patients found. Register a patient first.
        </p>
      )}

      {!patientsLoading && !patientsError && patients.length > 0 && (
        <div className="patient-table-scroll">
          <table className="patient-table">
            <thead>
              <tr>
                <th>Patient Code</th>
                <th>Age</th>
                <th>Sex</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {patients.map(patient => (
                <tr key={patient.id}>
                  <td><strong>{patient.patient_code}</strong></td>
                  <td>{patient.patient_data?.age ?? '—'}</td>
                  <td>{patient.patient_data?.sex ?? '—'}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() => setSelectedNoacPatient(patient)}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '7px',
                        border: '1px solid #244b91',
                        background: selectedNoacPatient?.id === patient.id
                          ? '#244b91'
                          : '#ffffff',
                        color: selectedNoacPatient?.id === patient.id
                          ? '#ffffff'
                          : '#244b91',
                        cursor: 'pointer',
                        fontWeight: 600
                      }}
                    >
                      {selectedNoacPatient?.id === patient.id
                        ? 'Selected'
                        : 'Select Patient'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>


{selectedNoacPatient && (
  <div
    className="patient-table-container"
    style={{ marginTop: '24px', padding: '24px' }}
  >
    <h2>Selected Patient</h2>

    <p>
      <strong>Patient ID:</strong>{' '}
      {selectedNoacPatient.patient_code}
    </p>

    <p>
      <strong>Age:</strong>{' '}
      {selectedNoacPatient.patient_data?.age ?? 'Not recorded'}
    </p>

    <p>
      <strong>Sex:</strong>{' '}
      {selectedNoacPatient.patient_data?.sex ?? 'Not recorded'}
    </p>

    <div style={{ marginTop: '20px' }}>
      <h3>Clinical Indication</h3>

      {selectedNoacPatient.patient_data?.clinicalInfo?.indication ? (
        <p>
          <strong>
            {selectedNoacPatient.patient_data.clinicalInfo.indication}
          </strong>
        </p>
      ) : (
        <p style={{ color: '#b45309' }}>
          Clinical indication was not recorded during registration.
          Manual clinical indication selection will be required.
        </p>
      )}
    </div>

    <p style={{ color: '#244b91', marginTop: '16px' }}>
      Patient information retrieved from the registered patient record.
    </p>
    <button
  type="button"
  disabled={!selectedNoacPatient.patient_data?.clinicalInfo?.indication}
  onClick={() => setNoacAssessmentStage('clinical-assessment')}
  style={{
    marginTop: '20px',
    padding: '12px 24px',
    border: 'none',
    borderRadius: '8px',
    background: '#244b91',
    color: '#ffffff',
    fontWeight: 600,
    cursor: 'pointer',
    opacity: selectedNoacPatient.patient_data?.clinicalInfo?.indication
      ? 1
      : 0.5
  }}
>
  Continue to Assessment →
</button>
  </div>
)}


  </section>
)}

{/* NOAC CLINICAL ASSESSMENT SCREEN */}
{activePage === 'NOAC Assessment' &&
  noacAssessmentStage === 'clinical-assessment' && (
    <section className="module-page">

      <button
        type="button"
        className="back-link"
        onClick={() => setNoacAssessmentStage('patient-selection')}
      >
        ← BACK TO PATIENT SELECTION
      </button>

      <span className="eyebrow">NOACARE CLINICAL WORKSPACE</span>

      <h1>Clinical Assessment</h1>

      <div className="patient-table-container" style={{ padding: '24px' }}>
        <h2>Patient Information</h2>

        <p><strong>Patient ID:</strong> {selectedNoacPatient?.patient_code}</p>
        <p><strong>Age:</strong> {selectedNoacPatient?.patient_data?.age ?? 'Not recorded'}</p>
        <p><strong>Sex:</strong> {selectedNoacPatient?.patient_data?.sex ?? 'Not recorded'}</p>

        <h2 style={{ marginTop: '24px' }}>Clinical Indication</h2>

        <h3>
          {selectedNoacPatient?.patient_data?.clinicalInfo?.indication}
        </h3>
      </div>

      <div className="patient-table-container" style={{ padding: '24px', marginTop: '20px' }}>
        <h2>Indication-Specific Assessment</h2>

        {selectedNoacPatient?.patient_data?.clinicalInfo?.indication === 'NVAF' && (
          <ul>
            <li>CHA₂DS₂-VASc stroke-risk assessment</li>
            <li>HAS-BLED bleeding-risk assessment</li>
            <li>Renal function assessment</li>
            <li>Hepatic function and NOAC eligibility</li>
          </ul>
        )}

        {['DVT', 'PE'].includes(
          selectedNoacPatient?.patient_data?.clinicalInfo?.indication
        ) && (
          <ul>
            <li>VTE treatment phase and clinical history</li>
            <li>Indication-specific recurrence and severity assessment</li>
            <li>Bleeding-risk assessment</li>
            <li>Renal and hepatic function</li>
          </ul>
        )}

        {selectedNoacPatient?.patient_data?.clinicalInfo?.indication === 'LVT' && (
          <ul>
            <li>Thrombus location and characteristics</li>
            <li>Left ventricular ejection fraction</li>
            <li>Underlying cause and embolic history</li>
            <li>Bleeding and organ-function assessment</li>
          </ul>
        )}

        <p style={{ color: '#b45309', marginTop: '20px' }}>
          Assessment calculations and clinical recommendations will be
          implemented in the next development stage.
        </p>
      </div>

    </section>
)}

          {/* OTHER DASHBOARD MODULES */}
          {activePage !== 'Home' &&
 activePage !== 'Patient List' &&
 activePage !== 'Patient Profile' &&
 activePage !== 'NOAC Assessment' && (
            <section className="module-page">

             <button
  type="button"
  className="back-link"
  onClick={() => openPage('Home')}
>
  <span aria-hidden="true">←</span>
  <span>BACK</span>
</button>

              <span className="eyebrow">
                NOACARE CLINICAL MODULE
              </span>

              <h1>{activePage}</h1>

              <p className="module-description">
                Clinical workspace for {activePage.toLowerCase()}.
              </p>

              <div className="module-placeholder">

                <div className="module-placeholder-icon">
                  ⚕
                </div>

                <h2>{activePage}</h2>

                <p>
                  This module is under development.
                  Its clinical functions, validation logic
                  and database integration will be implemented
                  in the next development stage.
                </p>

                <span className="development-status">
                  UNDER DEVELOPMENT
                </span>

              </div>

            </section>
          )}

          {/* FOOTER */}
          <footer className="dashboard-footer">

            <span>
              NOACare | Clinical Decision Support for NOAC Therapy
            </span>

            <span>
              Research Version 1.0
            </span>

          </footer>

        </main>

      </div>

    </div>
  );
}

export default Dashboard;
