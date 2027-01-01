import {riskDisplay} from './components/clinicalWorkspaceOverview.mjs';
import { REPORT_FILTERS } from './components/workspaceReference.mjs';
import { LegalLinks, LegalReader } from './components/AccountDialogs.jsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DashboardAnalytics from './ui/DashboardAnalytics.jsx';
import PatientReport from './components/PatientReport.jsx';
import { LoadingStatus, Notice } from './ui/WorkspaceFeedback.jsx';
import './Dashboard.css';
import './ui/workbench80.css';
import { API_BASE_URL } from './config/api';
import { apiFetch } from './utils/apiClient';
import ClinicianAuthorization from './components/ClinicianAuthorization';
import GeneralDdiChecker from './components/GeneralDdiChecker.jsx';
import BleedingRiskChecker from './components/BleedingRiskChecker.jsx';
import { GuidelinesPage, ReportsPage, SettingsPage } from './components/WorkspaceReferencePages.jsx';
import SwitchingReference from './components/SwitchingReference.jsx';
import PilotAdminPage from './components/PilotAdminPage.jsx';
import AdminMfaPanel from './components/AdminMfaPanel.jsx';
import PilotUsabilityPage from './components/PilotUsabilityPage.jsx';
import { indiaRiskReview } from './components/indiaRiskReview.mjs';
import { isIndiaRegion } from './components/indiaIndicationScope.mjs';
import { filterPatientRows } from './ui/pilotUsability95.mjs';
import { LegacyHistory, HeldRecoveryIssue } from './components/MigrationRehearsal.jsx';
import { migrationRehearsalEnabled } from './components/migrationRehearsal.mjs';
const PILOT_MODE = import.meta.env.VITE_NOACARE_PILOT_MODE === 'true';

function WorkspaceIcon({ name }) {
  const paths = {
    Home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z',
    'New Patient': 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M3 21v-2a6 6 0 0 1 6-6h3m5 1v8m-4-4h8',
    'Patient List': 'M4 5h16v14H4zM8 9h8M8 13h8M8 16h5',
    'NOAC Assessment': 'M8 4h8v3h4v14H4V7h4zM8 12h8m-8 4h8',
    'Drug Interactions': 'M4 8h16l-4-4m4 12H4l4 4',
    'Bleeding Risk': 'M12 3c-3 5-7 9-7 12a7 7 0 0 0 14 0c0-3-4-7-7-12z',
    'Anticoagulant Switching': 'M3 7h18l-5-5M21 17H3l5 5',
    Guidelines: 'M3 5h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 7v15',
    Reports: 'M4 3h16v18H4zM8 16v-3m4 3V8m4 8v-5',
    Settings: 'M12 3v3m0 12v3M3 12h3m12 0h3M6 6l2 2m8 8 2 2M18 6l-2 2M8 16l-2 2M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
    'Help & Support': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9 9a3 3 0 1 1 4 3v2m0 3h.01',
    'Super Admin': 'M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6zM8 12l3 3 5-6',
    'Account Verification': 'M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6zM8 12l3 3 5-6',
    'Safety Tools': 'M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6zM12 8v5m0 3h.01'
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] || paths.Reports} /></svg>;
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

function Dashboard({
  user,
  onUserUpdated,
  preferences,
  theme = 'system',
  onPreferencesSaved,
  onThemeChanged,
  pilotMode = false,
  onLogout,
  onReauthenticate,
  onLogoutAll,
  onStartAssessment,
  onResumeAssessment,
  onCreateNewAssessment,
}) {
  const API_URL = API_BASE_URL;
  const migrationRehearsal = migrationRehearsalEnabled(import.meta.env.VITE_NOACARE_MIGRATION_REHEARSAL, window.location.hostname, API_URL);

  // Dashboard states
  const ALLOWED_DASHBOARD_PAGES = new Set([
    'Home',
    'Patient List',
    'NOAC Assessment',
    'Drug Interactions',
    'Bleeding Risk',
    'Anticoagulant Switching',
    'Guidelines',
    'Reports',
    'Settings',
    'Account Verification',
    'Help' + ' & Support',
  ]);
  const [policy, setPolicy] = useState('');
  const [activePage, setActivePage] = useState(() => {
    try {
      const saved = sessionStorage.getItem('noacare_active_page');
      if (saved && ALLOWED_DASHBOARD_PAGES.has(saved)) {
        if (saved === 'Account Verification' || saved === 'Super Admin') return 'Home';
        return saved;
      }
    } catch { /* ignore storage errors */ }
    return 'Home';
  });
  const [sidebarOpen, setSidebarOpen] = useState(() => !window.matchMedia('(max-width: 650px)').matches);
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
  const [patientStatus, setPatientStatus] = useState('');
  const [patientRefresh, setPatientRefresh] = useState(0);
  const [patientsLoading, setPatientsLoading] = useState(true);
  const [patientsError, setPatientsError] = useState('');
  // NOAC Assessment states

  // Patient profile states
  const [exportingSnapshot, setExportingSnapshot] = useState(false);
  const [snapshotError, setSnapshotError] = useState('');
  const [patientReport, setPatientReport] = useState(null);
  const [reportFilters, setReportFilters] = useState({...REPORT_FILTERS});
  const [profileReturnPage,setProfileReturnPage] = useState('Patient List');
  const [loadingProfile, setLoadingProfile] = useState(null);
  const reportLock = useRef(false);
  const draftDialog = useRef(null);
  const [selectedPatientProfile, setSelectedPatientProfile] = useState(null);
  const [settingsNavKey, setSettingsNavKey] = useState(0);
  const [draftPromptOpen, setDraftPromptOpen] = useState(false);
  useEffect(() => {
    if (!draftPromptOpen) return;
    const node = draftDialog.current;
    const previous = document.activeElement;
    node?.showModal();
    return () => { node?.close(); previous?.focus(); };
  }, [draftPromptOpen]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [correctionSource, setCorrectionSource] = useState(null);
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionDetails, setCorrectionDetails] = useState('');
  const [correctionSaving, setCorrectionSaving] = useState(false);
  const [correctionMessage, setCorrectionMessage] = useState('');


  const [dashboardSummary, setDashboardSummary] = useState({
    draft_assessments: 0,
    completed_assessments: 0,
    total_assessments: 0
  });

  // Retrieve owner-scoped records; ignore stale requests after navigation or logout.
  useEffect(() => {
    if (!['Home', 'Patient List', 'NOAC Assessment'].includes(activePage)) return;
    let cancelled = false;
    const fetchPatients = async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (!user?.id) { setPatientsError('Please sign in again.'); return; }
      setPatientsLoading(true);
      setPatientsError('');
      try {
        const response = await apiFetch(`${API_URL}/patients`, { method: 'GET', headers: { 'Content-Type': 'application/json' } });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Unable to retrieve patients.');
        if (cancelled) return;
        setPatients(Array.isArray(data.patients) ? data.patients : []);
        setDashboardSummary({
          draft_assessments: Number(data.summary?.draft_assessments || 0),
          completed_assessments: Number(data.summary?.completed_assessments || 0),
          total_assessments: Number(data.summary?.total_assessments || 0)
        });
      } catch (error) {
        if (!cancelled) { setPatients([]); setDashboardSummary({ draft_assessments: 0, completed_assessments: 0, total_assessments: 0 }); setPatientsError(error.message || 'Unable to connect to the backend.'); }
      } finally { if (!cancelled) setPatientsLoading(false); }
    };
    void fetchPatients();
    return () => { cancelled = true; };
  }, [activePage, user?.id, API_URL, patientRefresh]);
  const [patientSort,setPatientSort] = useState('registered');
  const byActivity = (a,b) => (Date.parse(b.latest_assessment_updated_at)||0) - (Date.parse(a.latest_assessment_updated_at)||0);
  const filteredPatients = useMemo(() => {
    const rows = [...filterPatientRows(patients, patientSearch, patientStatus)];
    if (patientSort === 'activity') rows.sort(byActivity);
    if (patientSort === 'code') rows.sort((a,b)=>String(a.patient_code).localeCompare(String(b.patient_code),'en',{numeric:true,sensitivity:'base'}));
    return rows;
  }, [patients, patientSearch, patientStatus,patientSort]);
  const patientControls = (
              <div className="patient-list-toolbar">

                <label>Patient code<input
                  type="search"
                  placeholder="Search by patient code..."
                  value={patientSearch}
                  onChange={(event) => setPatientSearch(event.target.value)}
                /></label>
                <label>Latest assessment status<select value={patientStatus} onChange={e => setPatientStatus(e.target.value)}><option value="">All</option><option value="draft">Draft</option><option value="completed">Completed</option><option value="unknown">Unknown / none</option></select></label>
                <label>Sort by<select value={patientSort} onChange={e=>setPatientSort(e.target.value)}>
                  <option value="registered">Recently registered</option>
                  <option value="activity">Latest assessment</option>
                  <option value="code">Patient code A–Z</option>
                </select></label>
                <button type="button" disabled={!patientSearch && !patientStatus && patientSort==='registered'}
                  onClick={()=>{setPatientSearch('');setPatientStatus('');setPatientSort('registered');}}>Reset</button>
                <button type="button" onClick={() => setPatientRefresh(v => v + 1)} disabled={patientsLoading}>Refresh</button>

              </div>

  );
  useEffect(() => {
    const main = document.getElementById('nc95-workspace-main');
    main?.focus({ preventScroll: true });
    main?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activePage]);

  const downloadSignedSnapshot = async (endpoint, filename) => {
    setSnapshotError('');
    setExportingSnapshot(true);
    try {
      const response = await apiFetch(endpoint);
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.message || 'Signed snapshot export failed.');
      }
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      try { anchor.click(); } finally {
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (error) {
      setSnapshotError(error.message);
    } finally {
      setExportingSnapshot(false);
    }
  };

  const exportAssessmentSnapshot = (assessment) => {
    const id = encodeURIComponent(String(assessment.id));
    const version = encodeURIComponent(String(assessment.version));
    return downloadSignedSnapshot(
      `${API_BASE_URL}/patients/assessment/${id}/export?version=${version}`,
      `noacare-assessment-${id}-v${version}.json`
    );
  };

  // Ignore a slow report response if the professional left this profile.
  useEffect(() => () => { reportLock.current = false; }, [activePage, selectedPatientProfile, user?.id]);
  const reportLoading = loadingProfile != null && loadingProfile === selectedPatientProfile;

  const openPatientReport = async (assessment, patient) => {
    if (reportLock.current) return;
    const request = Symbol();
    reportLock.current = request;
    setLoadingProfile(selectedPatientProfile);
    setSnapshotError('');
    try {
      const response = await apiFetch(`${API_BASE_URL}/patients/assessment/${encodeURIComponent(String(assessment.id))}`);
      const payload = await response.json();
      const saved = payload.assessment;
      if (!response.ok || saved?.status !== 'completed' || String(saved.id) !== String(assessment.id) ||
          String(saved.patient_id) !== String(patient.id) || Number(saved.version) !== Number(assessment.version)) {
        throw new Error(payload.message || 'Assessment version changed. Refresh this patient profile.');
      }
      if (reportLock.current === request) setPatientReport({ assessment: saved, patientCode: patient.patient_code });
    } catch (error) { if (reportLock.current === request) setSnapshotError(error.message || 'Unable to open the patient report.'); }
    finally { if (reportLock.current === request) reportLock.current = false;
      setLoadingProfile(profile => profile === selectedPatientProfile ? null : profile); }
  };

  const exportCorrectionSnapshot = (patient, correction) => {
    const patientId = encodeURIComponent(String(patient.id));
    const correctionId = encodeURIComponent(String(correction.id));
    const version = encodeURIComponent(String(correction.source_assessment_version));
    return downloadSignedSnapshot(
      `${API_BASE_URL}/patients/${patientId}/corrections/${correctionId}/export?version=${version}`,
      `noacare-correction-${correctionId}-source-v${version}.json`
    );
  };

  const openPatientProfile = async (patientDatabaseId) => {
    if (!user?.id) {
      setProfileError('Login session missing. Please log in again.');
      return;
    }

    setProfileLoading(true);
    setProfileError('');
    setSelectedPatientProfile(null);
    setCorrectionSource(null);
    setProfileReturnPage(activePage === 'Reports' ? 'Reports' : activePage === 'Patient Profile' ? profileReturnPage : 'Patient List');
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
    if (!patientId || !correctionSource || String(patientId) !== correctionSource.patientId || !user?.id) {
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
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sourceAssessmentId: correctionSource.id,
          expectedSourceVersion: correctionSource.version,
          reason: correctionReason,
          details: correctionDetails
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Unable to record correction.');

      setCorrectionMessage('Correction recorded. The original assessment remains unchanged.');
      setCorrectionReason('');
      setCorrectionDetails('');
      setCorrectionSource(null);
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
    ...(PILOT_MODE ? [{ name: 'Help & Support', icon: '?' }] : []),
    ...(isAdministrator ? [{ name: PILOT_MODE ? 'Super Admin' : 'Account Verification', icon: '✓' }] : [])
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
    user?.professional_role || user?.profession_role || 'Healthcare Professional';

  const draftPatients = patients.filter(
    (p) => String(p.latest_assessment_status || '').toLowerCase() === 'draft'
  );

  const proceedNewAssessment = () => {
    setDraftPromptOpen(false);
    if (typeof onStartAssessment === 'function') {
      onStartAssessment();
    } else {
      alert('Assessment connection is missing. Check App.jsx.');
    }
    setProfileOpen(false);
  };

  // Start a new assessment through App.jsx (alerts if unfinished server-saved drafts exist)
  const startNewAssessment = () => {
    if (draftPatients.length > 0) {
      setProfileOpen(false);
      setDraftPromptOpen(true);
      return;
    }
    proceedNewAssessment();
  };

  // Dashboard navigation
  const openPage = (name) => {
    if (name === 'Super Admin' && !isAdministrator) return;
    if (['Home', 'Patient List', 'NOAC Assessment'].includes(name) && name !== activePage) setPatientsLoading(true);
    if (name === 'Settings') {
      setSelectedPatientProfile(null);
      try { sessionStorage.removeItem('noacare_settings_tab'); } catch { /* ignore */ }
      setSettingsNavKey((v) => v + 1);
    }
    try { sessionStorage.setItem('noacare_active_page', name); } catch { /* ignore */ }
    setActivePage(name);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setPatientStatus('');
    setPatientSearch('');
    if (window.matchMedia('(max-width: 650px)').matches) setSidebarOpen(false);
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
          'Content-Type': 'application/json',
        },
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

  // The report replaces the workspace while open so printing cannot expose adjacent patient records.
  if (patientReport) return <PatientReport {...patientReport} user={user} onClose={() => {
    setPatientReport(null);
    requestAnimationFrame(() => document.getElementById('nc104-report-' + patientReport.assessment.id)?.focus());
  }} />;

  // Render
  return (
    <div
      className={`noac-dashboard dashboard-shell ${sidebarOpen ? 'sidebar-is-open' : 'sidebar-is-closed'
        }`}
    >

      <a className="nc95-skip" href="#nc95-workspace-main">Skip to main content</a>
      {/* TOP HEADER */}
      <header className="dashboard-topbar">

        <button
          type="button"
          className="menu-toggle"
          onClick={() => setSidebarOpen(prev => !prev)}
          aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
          aria-expanded={sidebarOpen}
          aria-controls="nc95-sidebar"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <button
          type="button"
          className="topbar-brand topbar-brand-button"
          onClick={() => {
            setProfileOpen(false);
            if (activePage !== 'Home') openPage('Home');
          }}
          aria-label="Go to NOACare dashboard"
          title="Return to NOACare dashboard"
        >
          <img className="nc-brand-logo-img" src="/assets/noacare-logo.png" alt="" aria-hidden="true" />
          <span className="topbar-brand-name nc-brand-wordmark">
            <span className="nc-brand-noa">NOA</span>
            <span className="nc-brand-care">Care</span>
          </span>
        </button>

        <div className="topbar-right">

          <div className="profile-wrapper" onKeyDown={e => {
            if (e.key === 'Escape' && profileOpen) {
              setProfileOpen(false);
              e.currentTarget.querySelector('.profile-button')?.focus();
            }
          }}>

            <button
              type="button"
              className="profile-button profile-button-compact"
              onClick={() => setProfileOpen(prev => !prev)}
              aria-expanded={profileOpen}
              aria-label={`Account menu for ${fullName}`}
              title={fullName}
              onKeyDown={e => { if (e.key === 'Escape') setProfileOpen(false); }}
            >
              <span className="profile-avatar">
                {fullName.charAt(0).toUpperCase()}
              </span>
            </button>

            {profileOpen && (
              <div className="profile-dropdown">

                <div className="dropdown-user">
                  <strong>{fullName}</strong>
                  <small>{profession}</small>
                  <small>
                    {user?.professional_email || ''}
                  </small>
                </div>

                <button
                  type="button"
                  onClick={() => openPage('Settings')}
                >
                  Account Settings
                </button>

                <button
                  type="button"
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
          id="nc95-sidebar"
          className={`dashboard-sidebar ${sidebarOpen ? 'sidebar-expanded' : 'sidebar-hidden'
            }`}
        >

          <div className="sidebar-section-label">
            WORKSPACE
          </div>

          <nav className="sidebar-navigation" aria-label="Workspace navigation">

            {navigation.map((item) => (
              <button
                key={item.name}
                className={`nav-item ${isNavigationActive(item.name)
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
                aria-label={item.name === 'Bleeding Risk' ? 'Stroke & Bleeding Risk' : item.name}
                aria-current={
                  isNavigationActive(item.name)
                    ? 'page'
                    : undefined
                }
              >

                <span className="nav-icon">
                  <WorkspaceIcon name={item.name} />
                </span>

                {sidebarOpen && (
                  <span>{item.name === 'Bleeding Risk' ? 'Stroke & Bleeding Risk' : item.name}</span>
                )}

              </button>
            ))}

          </nav>

        </aside>

        {/* MAIN CONTENT */}
        <main className="dashboard-main" id="nc95-workspace-main" tabIndex={-1}>
          {PILOT_MODE && <aside className="nc-pro-access-notice" role="note"><strong>Restricted access</strong><span>Synthetic cases only. Not authorized for clinical use; do not enter real patient data or act on results.</span></aside>}

          <div key={activePage} className="nc-page-transition">
          {/* HOME PAGE */}
          {activePage === 'Home' && (
            <>

              <section className="nc80-home" aria-label="Clinical workspace">
                <header className="nc80-home-header">
                  <div><p className="nc80-kicker">NOACARE · ANTICOAGULATION</p>
                    <h1>Clinical workspace</h1>
                    <p>Welcome, {String(firstName || '').replace(/\.+$/, '')}. Select a clinical workflow to continue.</p></div>
                  <button type="button" className="nc80-primary" onClick={startNewAssessment}><WorkspaceIcon name="New Patient" /> Start new assessment <span aria-hidden="true">→</span></button>
                </header>
                <section className="nc95-summary" aria-label="Your assessment activity" aria-busy={patientsLoading}>
                  <div className="nc95-summary-heading"><h2>Your assessment activity</h2><button type="button" onClick={() => setPatientRefresh(v => v + 1)} disabled={patientsLoading}>Refresh</button></div>
                  {patientsError ? <p role="alert">{patientsError}</p> : patientsLoading ? <LoadingStatus>Loading your records…</LoadingStatus> : <div className="nc95-stat-grid">
                    {[['Patient records', patients.length], ['Total assessments', dashboardSummary.total_assessments], ['Draft assessments', dashboardSummary.draft_assessments], ['Completed assessments', dashboardSummary.completed_assessments]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
                  </div>}
                  <p>Recorded assessments are not clinical approvals.</p>
                </section>
                <DashboardAnalytics userId={user?.id} refresh={patientRefresh} />
                {!patientsLoading && !patientsError && draftPatients.length > 0 && (
                  <section className="nc-recent" aria-label="Recent drafts">
                    <header><h2>Continue a draft</h2>
                      <button type="button" onClick={()=>{openPage('Patient List');setPatientStatus('draft');setPatientSort('activity');}}>View drafts</button>
                    </header>
                    <div>{[...draftPatients].sort(byActivity).slice(0,3).map(p => (
                      <button type="button" key={p.id} disabled={!p.latest_assessment_id}
                        onClick={()=>onResumeAssessment(p)}>
                        <strong>{p.patient_code}</strong>
                        <span>{[1,2,3,4,5].includes(Number(p.latest_assessment_step)) ? 'Step ' + p.latest_assessment_step + ' of 5' : 'Draft'}
                        {Date.parse(p.latest_assessment_updated_at) ? ' · ' + new Date(p.latest_assessment_updated_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}) : ''}</span>
                        <span>Resume →</span>
                      </button>
                    ))}</div>
                  </section>
                )}
                <div className="nc80-workbench-heading"><h2>Assessment workflows</h2><span>Professional access</span></div>
                <div className="nc80-module-grid">
                  {features.map(feature => <button type="button" key={feature.title} className="nc80-module" onClick={() => feature.page === 'New Patient' ? startNewAssessment() : openPage(feature.page)}>
                    <span className="nc80-module-icon"><WorkspaceIcon name={feature.title} /></span>
                    <span className="nc80-module-copy"><strong>{feature.title}</strong><small>{feature.description}</small></span><span className="nc80-arrow" aria-hidden="true">→</span>
                  </button>)}
                </div>
                <div className="nc80-workbench-heading"><h2>Clinical tools &amp; resources</h2></div>
                <div className="nc80-tool-grid">
                  {navigation.slice(4).map(item => <button type="button" key={item.name} className="nc80-tool" onClick={() => openPage(item.name)}><WorkspaceIcon name={item.name} /><span>{item.name === 'Bleeding Risk' ? 'Stroke & Bleeding Risk' : item.name}</span><span className="nc80-arrow" aria-hidden="true">→</span></button>)}
                </div>
              </section>

              <section className="dashboard-notice">

                <span>ⓘ</span>

                <div>

                  <strong>
                    Clinical Decision Support Notice
                  </strong>

                  <p>
                    NOACare is a clinical decision support application.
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
                  <strong>{patientsLoading || patientsError ? '—' : patients.length}</strong>
                </div>

                {/* Draft Assessments */}
                <div className="patient-summary-card">
                  <span>Draft Assessments</span>
                  <strong>{patientsLoading || patientsError ? '—' : dashboardSummary.draft_assessments}</strong>
                </div>

                {/* Completed Assessments */}
                <div className="patient-summary-card">
                  <span>Completed Assessments</span>
                  <strong>{patientsLoading || patientsError ? '—' : dashboardSummary.completed_assessments}</strong>
                </div>

              </div>


              {/* SEARCH */}
              {patientControls}
              {/* PATIENT TABLE */}
              <div className="patient-table-container">

                <div className="patient-table-heading">
                  <h2>Registered Patients</h2>
                  <span role="status">{filteredPatients.length} records</span>
                </div>

                {patientsLoading && (
                  <p className="patient-list-message" role="status">
                    Loading patient records...
                  </p>
                )}

                {patientsError && (
                  <p className="patient-list-error" role="alert">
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
                                  className={`patient-status ${patient.latest_assessment_status === 'completed'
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
                                    className="nc-table-btn-resume"
                                    onClick={() => {
                                      if (typeof onResumeAssessment === 'function') {
                                        onResumeAssessment(patient);
                                      } else {
                                        alert('Resume connection is not available. Please check App.jsx.');
                                      }
                                    }}
                                  >
                                    Resume Draft
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="nc-table-btn-view"
                                  onClick={() => openPatientProfile(patient.id)}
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
                onClick={() => openPage(profileReturnPage)}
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

                  {migrationRehearsal && user?.id && <LegacyHistory key={`${user.id}:${selectedPatientProfile.patient.id}`} ownerId={String(user.id)} patientId={String(selectedPatientProfile.patient.id)} />}
                  <h2 className="profile-section-heading">
                    Assessment History
                  </h2>

                  {selectedPatientProfile.assessments.length === 0 && (
                    <p>No assessments found for this patient.</p>
                  )}

                  {snapshotError && <Notice kind="error" onDismiss={() => setSnapshotError('')}>{snapshotError}</Notice>}
                  {reportLoading && <LoadingStatus>Retrieving completed assessment…</LoadingStatus>}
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
                            className={`patient-status ${assessment.status === 'completed'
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
                        {assessment.status === 'completed' && assessment.version != null && (
                          <button type="button" className="dashboard-pill" disabled={exportingSnapshot}
                            onClick={() => exportAssessmentSnapshot(assessment)}>
                            Export signed snapshot
                          </button>
                        )}
                        {assessment.status === 'completed' && assessment.version != null && (
                          <button type="button" className="dashboard-pill" id={`nc104-report-${assessment.id}`}
                            disabled={reportLoading} onClick={() => openPatientReport(assessment, selectedPatientProfile.patient)}>
                            Open patient PDF report
                          </button>
                        )}
                        {!PILOT_MODE && assessment.status === 'completed' && assessment.version != null && (
                          <ClinicianAuthorization key={`${assessment.id}:${assessment.version}`}
                            assessmentId={String(assessment.id)} version={assessment.version} />
                        )}



                        {assessment.status === 'completed' && Number.isInteger(Number(assessment.version)) && Number(assessment.version) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCorrectionSource({
                                id: assessment.id,
                                version: Number(assessment.version),
                                patientId: String(selectedPatientProfile.patient.id)
                              });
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

                          const indianRisk = isIndiaRegion(patient.regulatoryRegion);
                          const recalculatedRiskRows = indianRisk ? indiaRiskReview(patient, clinical, labs, meds) : [];
                          const risk = indianRisk ? { ...Object.fromEntries(recalculatedRiskRows.map(row => [row.key, row.result])), hestia: clinical.assessments?.hestia, lvt: clinical.assessments?.lvt } : (clinical.assessments || {});
                          const childPugh = labs.childPugh || {};
                          const interaction = meds.interactionReview || {};

                          const riskItems = [
                            { label: 'CHA₂DS₂-VASc', key: 'cha2ds2vasc', data: risk.cha2ds2vasc },
                            { label: 'CHA₂DS₂-VA', key: 'cha2ds2va', data: risk.cha2ds2va },
                            { label: 'HAS-BLED', key: 'hasbled', data: risk.hasbled },
                            { label: 'VTE-BLEED', key: 'vteBleed', data: risk.vteBleed },
                            { label: 'HESTIA', data: risk.hestia },
                            { label: 'sPESI', key: 'spesi', data: risk.spesi },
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
                                  <ProfileInfoItem label="Creatinine Clearance" value={labs.crcl ?? labs.cockcroftGaultCrCl ?? patient.crcl} unit="mL/min" />
                                  <ProfileInfoItem label="Serum Creatinine" value={labs.creatinine ?? labs.serumCreatinine ?? patient.creatinine} unit="mg/dL" />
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
                                      const recalculated = recalculatedRiskRows.find(row => row.key === item.key);
                                      const display = riskDisplay(item.data,{recalculated:!!recalculated,recordedMatches:recalculated?.recordedMatches,separateReference:recalculated?.key==='cha2ds2va'});

                                      return (
                                        <div className="profile-risk-item" key={item.label}>
                                          <span>{item.label}</span>
                                          <strong>
                                            {display.value}
                                          </strong>
                                          <small>
                                            {display.note}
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

                  {correctionSource && (
                    <div className="patient-table-container" style={{ marginTop: '20px', padding: '20px' }}>
                      <h3>Record Correction / Amendment</h3>
                      <p>
                        This creates a separate amendment linked to Assessment ID {correctionSource.id}, version {correctionSource.version}.
                        It does not edit or replace the original completed assessment.
                      </p>
                      <label htmlFor="correction-reason" style={{ display: 'block', fontWeight: 600, margin: '12px 0 6px' }}>
                        Reason for correction
                      </label>
                      <input
                        id="correction-reason"
                        value={correctionReason}
                        onChange={event => setCorrectionReason(event.target.value)}
                        maxLength={500}
                        placeholder="e.g. Demographic entry correction"
                        style={{ width: '100%', padding: '10px', border: '1px solid #cbd5e1', borderRadius: '7px' }}
                      />
                      <label htmlFor="correction-details" style={{ display: 'block', fontWeight: 600, margin: '12px 0 6px' }}>
                        Correction details
                      </label>
                      <textarea
                        id="correction-details"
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
                        <button type="button" disabled={correctionSaving} onClick={() => setCorrectionSource(null)}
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
                          {correction.source_assessment_version != null && (
                            <button type="button" className="dashboard-pill" disabled={exportingSnapshot}
                              onClick={() => exportCorrectionSnapshot(selectedPatientProfile.patient, correction)}>
                              Export signed correction
                            </button>
                          )}
                          {!PILOT_MODE && correction.source_assessment_version != null
                            ? <ClinicianAuthorization
                              key={`${correction.id}:${correction.source_assessment_version}`}
                              patientId={String(selectedPatientProfile.patient.id)}
                              correctionId={String(correction.id)}
                              version={correction.source_assessment_version} />
                            : <p>{PILOT_MODE ? "Clinical authorization is not enabled for this deployment." : "The source version is unavailable for correction authorization."}</p>}
                        </article>
                      ))}
                    </section>
                  )}
                </>
              )}

            </section>
          )}

          {/* NOAC ASSESSMENT MODULE — uses the existing authenticated assessment workflow */}
          {activePage === 'NOAC Assessment' && (
            <section className="module-page">
              <button type="button" className="back-link" onClick={() => openPage('Home')}><span aria-hidden="true">←</span><span>BACK</span></button>
              <span className="eyebrow">NOACARE CLINICAL WORKSPACE</span>
              <h1>NOAC Assessment</h1>
              <p className="module-description">Resume an existing draft or open a patient profile to create a separate assessment. {PILOT_MODE && 'Synthetic cases only.'}</p>
              <div className="module-actions"><button type="button" onClick={startNewAssessment}>Start new patient assessment</button></div>
              <div className="patient-table-container">
                <div className="patient-table-heading"><h2>Select Patient</h2><span>{patients.length} registered patients</span></div>
                {patientControls}
                {patientsLoading && <LoadingStatus>Loading patients…</LoadingStatus>}
                {patientsError && <p className="patient-list-error" role="alert">{patientsError}</p>}
                {!patientsLoading && !patientsError && filteredPatients.length === 0 && <p className="patient-list-message">{patients.length ? 'No matching records. Try resetting your filters.' : 'No registered patients found. Start a new patient assessment first.'}</p>}
                {!patientsLoading && !patientsError && filteredPatients.length > 0 && (
                  <div className="patient-table-scroll"><table className="patient-table">
                    <thead><tr><th scope="col">Patient Code</th><th scope="col">Age</th><th scope="col">Sex</th><th scope="col">Action</th></tr></thead>
                    <tbody>{filteredPatients.map(patient => <tr key={patient.id}>
                      <td><strong>{patient.patient_code}</strong></td><td>{patient.patient_data?.age ?? '—'}</td><td>{patient.patient_data?.sex ?? '—'}</td>
                      <td><div className="nc94-assessment-actions">
                        {patient.latest_assessment_status === 'draft' && patient.latest_assessment_id && <button type="button" onClick={() => onResumeAssessment(patient)}>Resume Draft</button>}
                        <button type="button" onClick={() => openPatientProfile(patient.id)}>Open Patient Profile</button>
                      </div></td>
                    </tr>)}</tbody>
                  </table></div>
                )}
              </div>
            </section>
          )}

          {PILOT_MODE && activePage === 'Super Admin' && isAdministrator && (
            <>
              <AdminMfaPanel />
              <PilotAdminPage onBack={() => openPage('Home')} />
            </>
          )}
          {/* ADMINISTRATOR ACCOUNT VERIFICATION */}
          {!PILOT_MODE && activePage === 'Account Verification' && (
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
              {isAdministrator && <AdminMfaPanel />}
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
              {adminLoading && <LoadingStatus>Loading pending accounts…</LoadingStatus>}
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
                    {migrationRehearsal && isAdministrator && <HeldRecoveryIssue key={`${user.id}:${account.id}`} accountId={String(account.id)} />}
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
            activePage !== 'Account Verification' && activePage !== 'Super Admin' && (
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

                <h1>{activePage === 'Bleeding Risk' ? 'Stroke & Bleeding Risk' : activePage}</h1>

                <p className="module-description">
                  {activePage === 'Bleeding Risk' ? 'Standalone AF stroke and bleeding risk and VTE bleeding risk calculators.' : `Clinical workspace for ${activePage.toLowerCase()}.`}
                </p>

                {activePage === 'Drug Interactions' ? <GeneralDdiChecker /> : activePage === 'Bleeding Risk' ? <BleedingRiskChecker /> : activePage === 'Anticoagulant Switching' ? <SwitchingReference /> : activePage === 'Guidelines' ? <GuidelinesPage /> : activePage === 'Reports' ? <ReportsPage key={user?.id} userId={user?.id} onOpenProfile={openPatientProfile} onResume={onResumeAssessment} onOpenReport={setPatientReport} filters={reportFilters} setFilters={setReportFilters} pilotMode={PILOT_MODE} /> : activePage === 'Help & Support' && PILOT_MODE ? <PilotUsabilityPage /> : activePage === 'Settings' ? <SettingsPage key={`settings-${settingsNavKey}`} user={user} onUserUpdated={onUserUpdated} preferences={preferences} theme={theme} onPreferencesSaved={onPreferencesSaved} onThemeChanged={onThemeChanged} onReauthenticate={onReauthenticate} onLogout={onLogout} onLogoutAll={onLogoutAll} initialSection="profile" pilotMode={pilotMode} /> : !PILOT_MODE && activePage !== 'Home' ? <SettingsPage key={`feedback-${settingsNavKey}`} user={user} onUserUpdated={onUserUpdated} preferences={preferences} theme={theme} onPreferencesSaved={onPreferencesSaved} onThemeChanged={onThemeChanged} onReauthenticate={onReauthenticate} onLogout={onLogout} onLogoutAll={onLogoutAll} initialSection="feedback" pilotMode={pilotMode} /> : null}

              </section>
            )}
          </div>

      {/* UNFINISHED DRAFT ALERT DIALOG */}
      {draftPromptOpen && (
        <dialog
          ref={draftDialog}
          className="nc-legal-overlay nc104-native-dialog"
          onCancel={e => { e.preventDefault(); setDraftPromptOpen(false); }}
          aria-labelledby="nc-draft-alert-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDraftPromptOpen(false);
          }}
        >
          <div className="nc-legal-modal">
            <div className="nc-legal-modal-header">
              <div>
                <h3 id="nc-draft-alert-title">Unfinished draft patient found</h3>
                <p className="nc-legal-effective">
                  You have {draftPatients.length} saved draft assessment{draftPatients.length === 1 ? '' : 's'}. Resume an existing draft or start a new patient.
                </p>
              </div>
              <button
                type="button"
                className="nc-btn-secondary"
                onClick={() => setDraftPromptOpen(false)}
              >
                Close
              </button>
            </div>

            <ul className="nc-draft-list">
              {draftPatients.slice(0, 5).map((p) => (
                <li key={p.id} className="nc-draft-item">
                  <div>
                    <strong className="nc-draft-title">{p.patient_code}</strong>
                    <div className="nc-draft-meta">
                      Status: Draft · Assessments: {p.assessment_count ?? 1}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="nc-btn-primary"
                    onClick={() => {
                      setDraftPromptOpen(false);
                      if (typeof onResumeAssessment === 'function' && p.latest_assessment_id) {
                        onResumeAssessment(p);
                      } else {
                        void openPatientProfile(p.id);
                      }
                    }}
                  >
                    Resume draft
                  </button>
                </li>
              ))}
            </ul>

            <div className="nc-settings-actions nc-legal-modal-footer">
              <button
                type="button"
                className="nc-btn-secondary"
                onClick={() => setDraftPromptOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="nc-btn-primary"
                onClick={proceedNewAssessment}
              >
                Start new patient anyway
              </button>
            </div>
          </div>
        </dialog>
      )}

      {/* FOOTER */}
      <footer className="dashboard-footer">

            <span>
              NOACare | This is a clinical decision support tool, not a prescribing order or clinical approval.
            </span>

            <span>
              {PILOT_MODE ? 'Restricted access · Clinical use not authorized' : 'Clinical Decision Support'}
            </span>

            <LegalLinks onSelect={setPolicy} />
          </footer>
          <LegalReader selected={policy} onSelect={setPolicy} />

        </main>

      </div>

    </div>
  );
}

export default Dashboard;
