import { useCallback, useEffect, useMemo, useState } from 'react';
import './Dashboard.css';
import dashboardBackground from './assets/dashboard-bg.png';
import heroImage from './assets/hero.png';
import { API_BASE_URL } from './config/api';
import { apiFetch } from './utils/apiClient';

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

function Dashboard({ user, onLogout, onStartAssessment, onResumeAssessment, onCreateNewAssessment }) {
  const API_URL = API_BASE_URL;

  // Dashboard states
  const [activePage, setActivePage] = useState('Home');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);

  // Administrator access is determined by the backend allowlist, never by client-side role labels.
  const [adminAccessAllowed, setAdminAccessAllowed] = useState(false);
  const [adminVerifiedUserId, setAdminVerifiedUserId] = useState(null);
  const isAdministrator = Boolean(user?.id && adminVerifiedUserId === user.id && adminAccessAllowed);
  const [adminAccounts, setAdminAccounts] = useState([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminReason, setAdminReason] = useState('');
  const [adminDecisionBusy, setAdminDecisionBusy] = useState(null);
  const [adminNotice, setAdminNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!user?.id) {
      return () => { cancelled = true; };
    }

    apiFetch(`${API_URL}/admin/access`, {
      headers: {}
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return false;
        return data.isAdministrator === true;
      })
      .then((allowed) => {
        if (!cancelled) {
          setAdminAccessAllowed(allowed);
          setAdminVerifiedUserId(user.id);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAdminAccessAllowed(false);
          setAdminVerifiedUserId(user.id);
        }
      });

    return () => { cancelled = true; };
  }, [user?.id, API_URL]);

  const loadPendingAccounts = useCallback(async () => {
    // Yield before changing state so callers from effects do not trigger
    // synchronous state updates during the effect's execution.
    await Promise.resolve();
    if (!user?.id || !isAdministrator) return;
    setAdminLoading(true);
    setAdminError('');
    try {
      const response = await apiFetch(`${API_URL}/admin/accounts/pending`, {
        headers: {}
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to load pending accounts.');
      setAdminAccounts(Array.isArray(data.accounts) ? data.accounts : []);
    } catch (error) {
      setAdminError(error.message || 'Unable to load pending accounts.');
    } finally {
      setAdminLoading(false);
    }
  }, [API_URL, isAdministrator, user?.id]);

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
  const [correctionSourceAssessmentId, setCorrectionSourceAssessmentId] = useState(null);
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionDetails, setCorrectionDetails] = useState('');
  const [correctionSaving, setCorrectionSaving] = useState(false);
  const [correctionMessage, setCorrectionMessage] = useState('');


const [dashboardSummary, setDashboardSummary] = useState({
  draft_assessments: 0,
  completed_assessments: 0,
  total_assessments: 0
});

  // Retrieve patients from the authenticated backend
  useEffect(() => {
     if (!['Patient List', 'NOAC Assessment'].includes(activePage)) return;

    const fetchPatients = async () => {
      if (!user?.id) {
        setPatientsError('Authentication token is missing. Please log in again.');
        return;
      }

      setPatientsLoading(true);
      setPatientsError('');

      try {
        const response = await apiFetch(`${API_URL}/patients`, {
          method: 'GET',
          headers: {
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
 }, [activePage, user?.id, API_URL]);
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
  if (!user?.id) {
    setProfileError('Login session missing. Please log in again.');
    return;
  }

  setProfileLoading(true);
  setProfileError('');
  setSelectedPatientProfile(null);
  setActivePage('Patient Profile');

  try {
    const response = await apiFetch(
      `${API_URL}/patients/profile/${patientDatabaseId}`,
      {
        method: 'GET',
        headers: {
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

  const submitPatientCorrection = async () => {
    const patientId = selectedPatientProfile?.patient?.id;
    if (!patientId || !correctionSourceAssessmentId || !user?.id) {
      setCorrectionMessage('Patient, source assessment or login session is missing.');
      return;
    }
    if (!correctionReason.trim() || !correctionDetails.trim()) {
      setCorrectionMessage('Enter both the reason and correction details.');
      return;
    }

    setCorrectionSaving(true);
    setCorrectionMessage('');
    try {
      const response = await apiFetch(`${API_URL}/patients/${patientId}/corrections`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',},
        body: JSON.stringify({
          sourceAssessmentId: correctionSourceAssessmentId,
          reason: correctionReason,
          details: correctionDetails
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to record correction.');

      setCorrectionMessage('Correction recorded. The original assessment remains unchanged.');
      setCorrectionReason('');
      setCorrectionDetails('');
      setCorrectionSourceAssessmentId(null);
      await openPatientProfile(patientId);
    } catch (error) {
      setCorrectionMessage(error.message || 'Unable to record correction.');
    } finally {
      setCorrectionSaving(false);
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
    { name: 'Settings', icon: '⚙' },
    ...(isAdministrator ? [{ name: 'Account Verification', icon: '✓' }] : [])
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
    // Load administrator data directly from the navigation interaction, not
    // from an effect. The backend remains the authority for every request.
    if (name === 'Account Verification' && isAdministrator) {
      void loadPendingAccounts();
    }
  };

  const submitAccountDecision = async (accountId, decision) => {
    const reason = adminReason.trim();
    if (reason.length < 10 || reason.length > 1000) {
      setAdminError('Enter a review reason between 10 and 1000 characters.');
      return;
    }
    if (!user?.id || !isAdministrator) {
      setAdminError('Administrator authorization is unavailable.');
      return;
    }

    setAdminDecisionBusy(accountId);
    setAdminError('');
    setAdminNotice('');
    try {
      const response = await apiFetch(`${API_URL}/admin/accounts/${accountId}/decision`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',},
        body: JSON.stringify({ decision, reason })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Account decision failed.');
      setAdminNotice(data.message || 'Account decision recorded.');
      setAdminReason('');
      await loadPendingAccounts();
    } catch (error) {
      setAdminError(error.message || 'Account decision failed.');
    } finally {
      setAdminDecisionBusy(null);
    }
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

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', margin: '18px 0' }}>
          <button
            type="button"
            onClick={() => {
              if (typeof onCreateNewAssessment === 'function') {
                onCreateNewAssessment(selectedPatientProfile.patient);
              } else {
                alert('New assessment action is not connected. Please check App.jsx.');
              }
            }}
            style={{ padding: '10px 16px', borderRadius: '8px', border: '1px solid #1769c9', background: '#1769c9', color: '#fff', cursor: 'pointer', fontWeight: 650 }}
          >
            + Create New Assessment
          </button>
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

              {assessment.status === 'completed' && (
                <button
                  type="button"
                  onClick={() => {
                    setCorrectionSourceAssessmentId(assessment.id);
                    setCorrectionReason('');
                    setCorrectionDetails('');
                    setCorrectionMessage('');
                  }}
                  style={{ padding: '8px 13px', margin: '4px 0 14px', borderRadius: '7px', border: '1px solid #9a6700', background: '#fffaf0', color: '#805500', cursor: 'pointer', fontWeight: 600 }}
                >
                  Record Correction / Amendment
                </button>
              )}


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

        {correctionSourceAssessmentId && (
          <div className="patient-table-container" style={{ marginTop: '20px', padding: '20px' }}>
            <h3>Record Correction / Amendment</h3>
            <p>
              This creates a separate amendment linked to Assessment ID {correctionSourceAssessmentId}.
              It does not edit or replace the original completed assessment.
            </p>
            <label style={{ display: 'block', fontWeight: 600, margin: '12px 0 6px' }}>
              Reason for correction
            </label>
            <input
              value={correctionReason}
              onChange={event => setCorrectionReason(event.target.value)}
              maxLength={500}
              placeholder="e.g. Demographic entry correction"
              style={{ width: '100%', padding: '10px', border: '1px solid #cbd5e1', borderRadius: '7px' }}
            />
            <label style={{ display: 'block', fontWeight: 600, margin: '12px 0 6px' }}>
              Correction details
            </label>
            <textarea
              value={correctionDetails}
              onChange={event => setCorrectionDetails(event.target.value)}
              maxLength={5000}
              rows={4}
              placeholder="Describe what was recorded incorrectly and the corrected information. Do not enter unnecessary identifying information."
              style={{ width: '100%', padding: '10px', border: '1px solid #cbd5e1', borderRadius: '7px', resize: 'vertical' }}
            />
            {correctionMessage && <p role="status" style={{ marginTop: '10px' }}>{correctionMessage}</p>}
            <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
              <button type="button" disabled={correctionSaving} onClick={submitPatientCorrection}
                style={{ padding: '9px 14px', border: 0, borderRadius: '7px', background: '#1769c9', color: '#fff', cursor: 'pointer' }}>
                {correctionSaving ? 'Saving...' : 'Save Correction'}
              </button>
              <button type="button" disabled={correctionSaving} onClick={() => setCorrectionSourceAssessmentId(null)}
                style={{ padding: '9px 14px', border: '1px solid #94a3b8', borderRadius: '7px', background: '#fff', cursor: 'pointer' }}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {Array.isArray(selectedPatientProfile.corrections) && selectedPatientProfile.corrections.length > 0 && (
          <section className="patient-table-container" style={{ marginTop: '20px', padding: '20px' }}>
            <h2>Correction / Amendment History</h2>
            {selectedPatientProfile.corrections.map(correction => (
              <article key={correction.id} style={{ borderTop: '1px solid #e2e8f0', padding: '12px 0' }}>
                <strong>Amendment #{correction.id}</strong>
                <p>Source Assessment ID: {correction.source_assessment_id}</p>
                <p>Reason: {correction.reason}</p>
                <p>Details: {correction.correction_data?.details || 'Not recorded'}</p>
                <small>Recorded: {new Date(correction.created_at).toLocaleString('en-IN')}</small>
              </article>
            ))}
          </section>
        )}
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

          {/* ADMINISTRATOR ACCOUNT VERIFICATION */}
          {activePage === 'Account Verification' && (
            <section className="module-page">
              <button type="button" className="back-link" onClick={() => openPage('Home')}>
                <span aria-hidden="true">←</span><span>BACK</span>
              </button>
              <span className="eyebrow">ADMINISTRATOR WORKSPACE</span>
              <h1>Professional Account Verification</h1>
              <p className="module-description">
                Review professional registration details before granting NOACare access.
                Verify credentials independently using the appropriate professional register.
              </p>
              {adminError && <p role="alert" className="error-message">{adminError}</p>}
              {adminNotice && <p role="status" className="success-message">{adminNotice}</p>}
              <label htmlFor="admin-review-reason">Review reason (10–1000 characters)</label>
              <textarea
                id="admin-review-reason"
                value={adminReason}
                onChange={(event) => setAdminReason(event.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Record the registry checked, reference and verification outcome."
              />
              <div className="module-actions">
                <button type="button" onClick={loadPendingAccounts} disabled={adminLoading}>
                  {adminLoading ? 'Refreshing…' : 'Refresh pending accounts'}
                </button>
              </div>
              {adminLoading && <p>Loading pending accounts…</p>}
              {!adminLoading && adminAccounts.length === 0 && (
                <p>No pending professional accounts were returned.</p>
              )}
              <div className="patient-table-container">
                {adminAccounts.map((account) => (
                  <article className="patient-table-row" key={account.id}>
                    <h3>{account.full_name} — {account.professional_role}</h3>
                    <p>{account.professional_email} · {account.country}</p>
                    <p>Institution: {account.hospital_or_organization || 'Not provided'}</p>
                    <p>Registration number: {account.registration_number || 'Not provided'}</p>
                    <p>Submitted: {account.created_at ? new Date(account.created_at).toLocaleString() : 'Not available'}</p>
                    <p><strong>Status: {account.account_status}</strong></p>
                    <div className="module-actions">
                      <button
                        type="button"
                        disabled={adminDecisionBusy !== null || adminReason.trim().length < 10}
                        onClick={() => submitAccountDecision(account.id, 'approve')}
                      >
                        {adminDecisionBusy === account.id ? 'Saving…' : 'Approve after verification'}
                      </button>
                      <button
                        type="button"
                        disabled={adminDecisionBusy !== null || adminReason.trim().length < 10}
                        onClick={() => submitAccountDecision(account.id, 'reject')}
                      >
                        Reject
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              <p className="module-description">
                Approval is an administrative access decision, not proof that NOACare is clinically validated.
                Do not approve an account until its professional credentials have been independently verified.
              </p>
            </section>
          )}

          {/* OTHER DASHBOARD MODULES */}
          {activePage !== 'Home' &&
 activePage !== 'Patient List' &&
 activePage !== 'Patient Profile' &&
 activePage !== 'NOAC Assessment' &&
 activePage !== 'Account Verification' && (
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
