import { useEffect, useMemo, useState } from 'react';
import { evaluateNoacareOffline } from '../utils/offlineEngineVersion.mjs';
import {
  encryptVaultPayload,
  decryptVaultPayload,
  createLocalLockController,
} from '../utils/offlineEncryptedVault.mjs';
import {
  indexedDbVaultAdapter,
  createMemoryVaultAdapter,
  isIndexedDbAvailable,
} from '../utils/offlineIndexedDbStore.mjs';
import {
  createSyncQueueItem,
  deduplicateSyncQueue,
} from '../utils/offlineSyncQueue.mjs';
import {
  buildOfflineClinicalReportHtml,
  openOfflineReportPrintPreview,
  downloadOfflineReportHtml,
} from '../utils/offlineReportGenerator.mjs';
import { clearNoacareStaticCaches } from '../utils/pwaRegistration.mjs';
import { searchIndianMedications, detectDuplicateActiveIngredients } from './indianMedicationSearch113.mjs';
import { listAllNoacCounselling as listAllNoacareCounselling } from './noacCounselling113.mjs';
import { queryEvidenceLibrary } from './evidenceLibraryIndex113.mjs';
import { classifyFollowUpStatus, buildLongitudinalTimeline } from './longitudinalMonitoring113.mjs';
import './OfflineWorkspacePanel.css';

const DEFAULT_FORM = {
  draftId: 'SYN-OFFLINE-001',
  age: '64',
  sex: 'Male',
  weight: '72',
  height: '170',
  serumCreatinine: '0.9',
  indication: 'NVAF',
  activeBleeding: 'No',
  childPugh: 'A',
  medicationsText: '',
  reconciliationStatus: 'EMPTY_CONFIRMED',
  isSwitching: 'No',
  currentAnticoagulant: 'None',
  inr: '',
};

const WORKSPACE_TABS = [
  { id: 'assessment', label: 'Assessment' },
  { id: 'medications', label: 'Medications' },
  { id: 'evidence', label: 'Counselling & Evidence' },
  { id: 'history', label: 'Follow-up & History' },
  { id: 'vault', label: 'Vault & Reports' },
];

function statusTone(statusText) {
  const s = String(statusText || '').toUpperCase();
  if (s === 'EVIDENCE_SUPPORTED') return { cls: 'is-success', icon: '✓' };
  if (s.includes('CONTRAINDICAT') || s.includes('HOLD') || s.includes('AVOID')) return { cls: 'is-danger', icon: '!' };
  if (s.includes('GAP') || s.includes('REFERENCE') || s.includes('REVIEW') || s.includes('MISSING')) return { cls: 'is-warning', icon: '▲' };
  return { cls: 'is-info', icon: 'i' };
}

export default function OfflineWorkspacePanel({ onClose }) {
  const [activeTab, setActiveTab] = useState('assessment');
  const [form, setForm] = useState(DEFAULT_FORM);
  const [passphrase, setPassphrase] = useState('');
  const [status, setStatus] = useState('');
  const [savedDrafts, setSavedDrafts] = useState([]);
  const [syncItems, setSyncItems] = useState([]);
  const [vaultLocked, setVaultLocked] = useState(true);
  const [medQuery, setMedQuery] = useState('');
  const [evidenceSearch, setEvidenceSearch] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpCompleted, setFollowUpCompleted] = useState(false);
  const [adapter] = useState(() => (isIndexedDbAvailable() ? indexedDbVaultAdapter : createMemoryVaultAdapter()));
  const [locker] = useState(() => createLocalLockController());

  const engineInput = useMemo(() => {
    const meds = form.medicationsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      patient: {
        age: form.age,
        sex: form.sex,
        weight: form.weight,
        weightUnit: 'kg',
        height: form.height,
        heightUnit: 'cm',
        creatinine: form.serumCreatinine,
        creatinineUnit: 'mg/dL',
        liverStatus: form.childPugh === 'A' ? 'Normal' : 'Severe',
      },
      clinicalInfo: {
        indication: form.indication,
        activeMajorBleeding: form.activeBleeding,
        mechanicalValve: 'No',
        rheumaticMitralStenosis: 'No',
        pregnancy: 'No',
        currentAnticoagulant: form.currentAnticoagulant,
        treatmentStatus: form.isSwitching === 'Yes' ? 'Switching anticoagulant' : 'Initiating new anticoagulant',
      },
      laboratoryVitals: {
        serumCreatinine: form.serumCreatinine,
        serumCreatinineUnit: 'mg/dL',
        activeBleeding: form.activeBleeding,
        renalFunctionStability: 'STABLE',
        childPughCategory: form.childPugh,
      },
      medications: meds,
      medicationReconciliationStatus: meds.length === 0 ? form.reconciliationStatus : 'COMPLETE',
      isSwitching: form.isSwitching,
      currentAnticoagulant: form.currentAnticoagulant,
      inr: form.inr || null,
    };
  }, [form]);

  const offlineResult = useMemo(() => evaluateNoacareOffline(engineInput), [engineInput]);
  const medSearchResult = useMemo(() => searchIndianMedications(medQuery, { limit: 6 }), [medQuery]);
  const duplicateIngredients = useMemo(
    () => detectDuplicateActiveIngredients(engineInput.medications),
    [engineInput.medications]
  );
  const counsellingCards = useMemo(() => listAllNoacareCounselling(), []);
  const evidenceView = useMemo(() => queryEvidenceLibrary({ search: evidenceSearch }), [evidenceSearch]);
  const followUpStatus = useMemo(
    () => classifyFollowUpStatus({ scheduledDate: followUpDate || undefined, completed: followUpCompleted }),
    [followUpDate, followUpCompleted]
  );
  const timelineEntries = useMemo(() => {
    const items = savedDrafts.map((d) => ({
      id: d.id,
      date: d.updatedAt || new Date().toISOString(),
      indication: 'SAVED_ENCRYPTED_DRAFT',
      engineVersion: d.engineVersion,
      crclMlMin: null,
      weightKg: null,
    }));
    items.push({
      id: `${form.draftId || 'SYN-OFFLINE-001'} (current)`,
      date: new Date().toISOString(),
      indication: form.indication,
      engineVersion: offlineResult.engineVersion,
      crclMlMin: offlineResult.evaluation?.normalizedUnits?.crclMlMin ?? null,
      weightKg: form.weight ? Number(form.weight) : null,
    });
    return buildLongitudinalTimeline(items);
  }, [savedDrafts, form.draftId, form.indication, form.weight, offlineResult]);

  useEffect(() => {
    let active = true;
    Promise.all([adapter.listEncryptedDrafts(), adapter.listSyncItems()])
      .then(([drafts, items]) => {
        if (!active) return;
        setSavedDrafts(drafts);
        setSyncItems(items);
      })
      .catch(() => {
        if (active) setStatus('Local encrypted storage is unavailable in this browser context.');
      });
    return () => { active = false; };
  }, [adapter]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const updateField = (key, value) => {
    locker.touch();
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleEncryptedSave = async () => {
    if (passphrase.length < 8) {
      setStatus('Enter a vault passphrase of at least 8 characters to encrypt this synthetic draft.');
      return;
    }
    try {
      const envelope = await encryptVaultPayload(
        { form, inputDigest: offlineResult.evaluation.inputDigest, fictional: true },
        passphrase
      );
      await adapter.saveEncryptedDraft({
        id: form.draftId.trim() || 'SYN-OFFLINE-001',
        step: 5,
        engineVersion: offlineResult.engineVersion,
        envelope,
      });
      const queued = createSyncQueueItem({
        idempotencyKey: `sync-${form.draftId.trim() || 'SYN-OFFLINE-001'}`,
        ownerId: 'local-device',
        assessmentId: form.draftId.trim() || 'SYN-OFFLINE-001',
        baseVersion: 0,
        localVersion: Date.now(),
        engineVersion: offlineResult.engineVersion,
        expectedEngineVersion: offlineResult.engineVersion,
        payload: { draftId: form.draftId, inputDigest: offlineResult.evaluation.inputDigest, fictional: true },
        isFictional: true,
      });
      await adapter.putSyncItem(queued);
      locker.unlock();
      setVaultLocked(false);
      const [drafts, items] = await Promise.all([adapter.listEncryptedDrafts(), adapter.listSyncItems()]);
      setSavedDrafts(drafts);
      setSyncItems(deduplicateSyncQueue(items));
      setStatus('Saved locally (AES-GCM encrypted). Sync queued for synthetic record only.');
    } catch (err) {
      setStatus(`Save failed safely (no plaintext written): ${err.message}`);
    }
  };

  const handleRestoreDraft = async (id) => {
    if (passphrase.length < 8) {
      setStatus('Enter the vault passphrase (8+ characters) to unlock and restore this draft.');
      return;
    }
    try {
      const record = await adapter.getEncryptedDraft(id);
      if (!record) {
        setStatus('Draft record not found.');
        return;
      }
      const decrypted = await decryptVaultPayload(record.envelope, passphrase);
      if (decrypted?.form) {
        setForm(decrypted.form);
        locker.unlock();
        setVaultLocked(false);
        setActiveTab('assessment');
        setStatus(`Restored encrypted draft "${id}" cleanly.`);
      }
    } catch {
      setStatus('Wrong passphrase or corrupted encrypted record.');
    }
  };

  const handleDeleteDraft = async (id) => {
    await adapter.deleteEncryptedDraft(id);
    setSavedDrafts(await adapter.listEncryptedDrafts());
    setStatus(`Deleted encrypted local draft "${id}".`);
  };

  const handleLockVault = () => {
    locker.lock();
    setPassphrase('');
    setVaultLocked(true);
    setStatus('Local vault locked and passphrase cleared from memory.');
  };

  const handlePrintReport = () => {
    const html = buildOfflineClinicalReportHtml({
      offlineResult,
      label: form.draftId || 'SYN-OFFLINE-001',
      isFictional: true,
      counsellingCards,
    });
    const opened = openOfflineReportPrintPreview(html);
    setStatus(opened ? 'Opened offline printable report preview (use Print → Save as PDF).' : 'Pop-up blocked; use Download Report instead.');
  };

  const handleDownloadReport = () => {
    const html = buildOfflineClinicalReportHtml({
      offlineResult,
      label: form.draftId || 'SYN-OFFLINE-001',
      isFictional: true,
      counsellingCards,
    });
    downloadOfflineReportHtml(html, `${(form.draftId || 'noacare-offline').replace(/[^A-Za-z0-9_-]/g, '-')}.html`);
    setStatus('Downloaded offline clinical report (synthetic watermark included).');
  };

  const handleClearCaches = async () => {
    const count = await clearNoacareStaticCaches();
    setStatus(`Cleared ${count} static service-worker cache(s). Encrypted drafts were preserved.`);
  };

  const recordedMeds = engineInput.medications;

  return (
    <div className="nc-offline-backdrop" role="dialog" aria-modal="true" aria-labelledby="nc-offline-title">
      <div className="nc-offline-dialog">
        <header className="nc-offline-header">
          <div>
            <h2 id="nc-offline-title">NOACare Offline Synthetic Workspace</h2>
            <p>
              Shared engine {offlineResult.engineVersion} · Storage: {adapter.backend} ·
              Vault: {vaultLocked ? 'Locked' : 'Unlocked'} · clinicalReleaseAuthorization: {offlineResult.clinicalReleaseAuthorization}
            </p>
          </div>
          <button type="button" className="nc-offline-close" onClick={onClose} aria-label="Close Offline Workspace">
            Close
          </button>
        </header>

        <div className="nc-offline-banner" role="note">
          <strong>Synthetic / Research Mode Only:</strong> Do not enter real patient identifiers.
          Offline evaluations use the exact same clinical rules as online NOACare and never fabricate evidence-gap doses.
        </div>

        <div className="nc-offline-summary" aria-label="Clinical summary">
          <div className="nc-offline-stat"><span>Indication</span><strong>{form.indication}</strong></div>
          <div className="nc-offline-stat"><span>Age / Weight</span><strong>{form.age || '—'} y · {form.weight || '—'} kg</strong></div>
          <div className="nc-offline-stat"><span>CrCl (C-G)</span><strong>{offlineResult.evaluation?.crcl ? `${offlineResult.evaluation.crcl} mL/min` : 'Review'}</strong></div>
          <div className="nc-offline-stat"><span>Child-Pugh</span><strong>{form.childPugh}</strong></div>
          <div className="nc-offline-stat"><span>Active Bleeding</span><strong>{form.activeBleeding}</strong></div>
        </div>

        <nav className="nc-offline-tabs" role="tablist" aria-label="Offline workspace sections">
          {WORKSPACE_TABS.map((tab) => {
            const count =
              tab.id === 'medications' && recordedMeds.length > 0 ? ` (${recordedMeds.length})` :
                tab.id === 'vault' && savedDrafts.length > 0 ? ` (${savedDrafts.length})` : '';
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`nc-offline-tab-${tab.id}`}
                aria-selected={activeTab === tab.id}
                aria-controls={`nc-offline-panel-${tab.id}`}
                className={`nc-offline-tab ${activeTab === tab.id ? 'is-active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}{count}
              </button>
            );
          })}
        </nav>

        {duplicateIngredients.length > 0 && (
          <div className="nc-offline-alert" role="alert">
            <strong>! Duplicate active ingredient detected:</strong>{' '}
            {duplicateIngredients.map((d) => `${d.ingredient} (${d.recordedEntries.join(', ')})`).join('; ')}
          </div>
        )}

        {activeTab === 'assessment' && (
          <div role="tabpanel" id="nc-offline-panel-assessment" aria-labelledby="nc-offline-tab-assessment">
            <div className="nc-offline-grid">
              <label className="nc-offline-field">
                Draft ID (Synthetic)
                <input type="text" value={form.draftId} onChange={(e) => updateField('draftId', e.target.value)} />
              </label>
              <label className="nc-offline-field">
                Age (years)
                <input type="number" value={form.age} onChange={(e) => updateField('age', e.target.value)} />
              </label>
              <label className="nc-offline-field">
                Sex
                <select value={form.sex} onChange={(e) => updateField('sex', e.target.value)}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </label>
              <label className="nc-offline-field">
                Weight (kg)
                <input type="number" value={form.weight} onChange={(e) => updateField('weight', e.target.value)} />
              </label>
              <label className="nc-offline-field">
                Serum Creatinine (mg/dL)
                <input type="number" step="0.1" value={form.serumCreatinine} onChange={(e) => updateField('serumCreatinine', e.target.value)} />
              </label>
              <label className="nc-offline-field">
                Indication
                <select value={form.indication} onChange={(e) => updateField('indication', e.target.value)}>
                  <option value="NVAF">NVAF</option>
                  <option value="DVT">DVT</option>
                  <option value="PE">PE</option>
                  <option value="EXTENDED_VTE">EXTENDED_VTE</option>
                  <option value="LVT">LVT</option>
                </select>
              </label>
              <label className="nc-offline-field">
                Active Bleeding
                <select value={form.activeBleeding} onChange={(e) => updateField('activeBleeding', e.target.value)}>
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                  <option value="Unknown">Unknown</option>
                </select>
              </label>
              <label className="nc-offline-field">
                Child-Pugh
                <select value={form.childPugh} onChange={(e) => updateField('childPugh', e.target.value)}>
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                </select>
              </label>
              <label className="nc-offline-field">
                Switching?
                <select value={form.isSwitching} onChange={(e) => updateField('isSwitching', e.target.value)}>
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                </select>
              </label>
              {form.isSwitching === 'Yes' && (
                <>
                  <label className="nc-offline-field">
                    Current Anticoagulant
                    <select value={form.currentAnticoagulant} onChange={(e) => updateField('currentAnticoagulant', e.target.value)}>
                      <option value="Warfarin">Warfarin</option>
                      <option value="Acitrom">Acitrom (Acenocoumarol)</option>
                      <option value="Arixtra">Arixtra (Fondaparinux)</option>
                      <option value="Enoxaparin">Enoxaparin (LMWH)</option>
                      <option value="UFH">UFH</option>
                      <option value="Rivaroxaban">Rivaroxaban</option>
                    </select>
                  </label>
                  <label className="nc-offline-field">
                    INR (if VKA)
                    <input type="number" step="0.1" value={form.inr} onChange={(e) => updateField('inr', e.target.value)} />
                  </label>
                </>
              )}
            </div>

            <div className="nc-offline-table-wrap">
              <table className="nc-offline-table" aria-label="Offline four-NOAC evaluation">
                <thead>
                  <tr>
                    <th>Drug</th>
                    <th>Status</th>
                    <th>Regimen</th>
                    <th>DDI</th>
                    <th>Switching</th>
                  </tr>
                </thead>
                <tbody>
                  {offlineResult.evaluation.cards.map((card) => {
                    const tone = statusTone(card.status);
                    return (
                      <tr key={card.drug}>
                        <td><strong>{card.drug}</strong></td>
                        <td>
                          <span className={`nc-offline-pill ${tone.cls}`}>
                            <span aria-hidden="true">{tone.icon}</span> {card.status}
                          </span>
                        </td>
                        <td>{card.status === 'EVIDENCE_SUPPORTED' && card.dose ? `${card.dose} — ${card.frequency}` : 'No numerical dose'}</td>
                        <td>{card.ddiSummary?.highestSeverity || 'N/A'}</td>
                        <td>{card.switchingSummary?.status || 'NOT_REQUESTED'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {offlineResult.inputValidation.issues.length > 0 && (
              <div className="nc-offline-section">
                <h3>Validation Issues ({offlineResult.inputValidation.issues.length})</h3>
                <ul className="nc-offline-list">
                  {offlineResult.inputValidation.issues.map((i, idx) => (
                    <li key={`${i.code}-${idx}`}>
                      <strong>{i.label} (Step {i.stepNumber}):</strong> {i.message}{' '}
                      <button
                        type="button"
                        className="nc-offline-btn"
                        style={{ padding: '2px 8px', marginLeft: '6px' }}
                        onClick={() => setActiveTab(i.stepNumber === 4 ? 'medications' : 'assessment')}
                      >
                        Go to fix
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {activeTab === 'medications' && (
          <div role="tabpanel" id="nc-offline-panel-medications" aria-labelledby="nc-offline-tab-medications">
            <div className="nc-offline-section">
              <h3>Intelligent Indian Medication Search</h3>
              <div className="nc-offline-grid">
                <label className="nc-offline-field">
                  Concomitant Meds (comma-separated)
                  <input
                    type="text"
                    placeholder="e.g. Ecosprin, Naprosyn"
                    value={form.medicationsText}
                    onChange={(e) => updateField('medicationsText', e.target.value)}
                  />
                </label>
                <label className="nc-offline-field">
                  Search brand or generic (typo-tolerant)
                  <input
                    type="text"
                    placeholder="e.g. Ecosprin, Arixtra, Eliquis, ketokonazole"
                    value={medQuery}
                    onChange={(e) => setMedQuery(e.target.value)}
                  />
                </label>
              </div>
              {medQuery.trim() && (
                medSearchResult.matches.length > 0 ? (
                  <div className="nc-offline-actions">
                    {medSearchResult.matches.map((m, idx) => (
                      <button
                        key={`${m.displayName}-${idx}`}
                        type="button"
                        className="nc-offline-btn"
                        onClick={() => {
                          const next = form.medicationsText.trim()
                            ? `${form.medicationsText.trim()}, ${m.displayName}`
                            : m.displayName;
                          updateField('medicationsText', next);
                          setMedQuery('');
                        }}
                      >
                        + {m.displayName} ({m.activeIngredient})
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="nc-offline-status" role="status">{medSearchResult.note}</p>
                )
              )}
              <div className="nc-offline-saved-list" style={{ marginTop: '10px' }}>
                {recordedMeds.length === 0 ? (
                  <p className="nc-offline-muted">No concomitant medications recorded (EMPTY_CONFIRMED).</p>
                ) : (
                  recordedMeds.map((med, idx) => (
                    <div className="nc-offline-saved-item" key={`${med}-${idx}`}>
                      <span><strong>{med}</strong></span>
                      <button
                        type="button"
                        className="nc-offline-btn nc-offline-btn--danger"
                        onClick={() => {
                          const next = recordedMeds.filter((_, i) => i !== idx).join(', ');
                          updateField('medicationsText', next);
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'evidence' && (
          <div role="tabpanel" id="nc-offline-panel-evidence" aria-labelledby="nc-offline-tab-evidence">
            <div className="nc-offline-section">
              <h3>Drug-Specific Patient Counselling ({counsellingCards.length} NOACs)</h3>
              <div className="nc-offline-counselling-grid">
                {counsellingCards.map((c) => (
                  <article className="nc-offline-card" key={c.drug}>
                    <h4>{c.drug}</h4>
                    <p className="nc-offline-meta">{c.source}</p>
                    <p><strong>Food:</strong> {c.foodRequirement}</p>
                    <p><strong>Missed dose:</strong> {c.missedDose}</p>
                    <p className="nc-offline-muted"><em>{c.disclaimer}</em></p>
                  </article>
                ))}
              </div>
            </div>

            <div className="nc-offline-section">
              <h3>Clinical Evidence Library ({evidenceView.totalCatalogRules} rules · {evidenceView.evidenceGaps.length} gaps)</h3>
              <div className="nc-offline-grid">
                <label className="nc-offline-field">
                  Filter evidence by drug, rule ID, or source
                  <input
                    type="text"
                    placeholder="e.g. apixaban, NVAF, Pradaxa"
                    value={evidenceSearch}
                    onChange={(e) => setEvidenceSearch(e.target.value)}
                  />
                </label>
              </div>
              <p className="nc-offline-muted">
                Matched rules: {evidenceView.matchedCount} of {evidenceView.totalCatalogRules}
              </p>
              <ul className="nc-offline-list">
                {evidenceView.rules.slice(0, 8).map((r) => (
                  <li key={r.ruleId}>
                    <strong>{r.ruleId}</strong> ({r.activeIngredient}, {r.indication}, {r.treatmentPhase}) — {r.sourceDocument}
                  </li>
                ))}
              </ul>
              <h4 className="nc-offline-subhead">Retained Indian Evidence Gaps</h4>
              <ul className="nc-offline-list">
                {evidenceView.evidenceGaps.map((g) => (
                  <li key={g.gapId || g.id}>
                    <strong>{g.gapId || g.id}</strong>: {g.summary || g.description || g.reason}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div role="tabpanel" id="nc-offline-panel-history" aria-labelledby="nc-offline-tab-history">
            <div className="nc-offline-section">
              <h3>Follow-Up Review Status (Synthetic / Clinician-Selected)</h3>
              <div className="nc-offline-grid">
                <label className="nc-offline-field">
                  Clinician-Selected Follow-Up Date
                  <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
                </label>
                <label className="nc-offline-field">
                  Review Completed?
                  <select value={followUpCompleted ? 'Yes' : 'No'} onChange={(e) => setFollowUpCompleted(e.target.value === 'Yes')}>
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </label>
              </div>
              <p className="nc-offline-muted">
                Status:{' '}
                <span className={`nc-offline-pill ${followUpStatus === 'COMPLETED' ? 'is-success' : followUpStatus === 'OVERDUE' ? 'is-danger' : 'is-info'}`}>
                  {followUpStatus}
                </span>{' '}
                (Intervals are clinician-selected — NOACare never invents universal monitoring intervals.)
              </p>
            </div>

            <div className="nc-offline-section">
              <h3>Longitudinal Assessment Timeline ({timelineEntries.length})</h3>
              <div className="nc-offline-table-wrap">
                <table className="nc-offline-table" aria-label="Longitudinal assessment timeline">
                  <thead>
                    <tr>
                      <th>Assessment</th>
                      <th>Date</th>
                      <th>Indication</th>
                      <th>Engine</th>
                      <th>CrCl Trend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {timelineEntries.map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.id}</strong></td>
                        <td>{String(item.date).slice(0, 10)}</td>
                        <td>{item.indication}</td>
                        <td>{item.engineVersion}</td>
                        <td>{item.crclTrend.comparable ? `${item.crclTrend.direction} (${item.crclTrend.delta} mL/min)` : item.crclTrend.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'vault' && (
          <div role="tabpanel" id="nc-offline-panel-vault" aria-labelledby="nc-offline-tab-vault">
            <div className="nc-offline-section">
              <h3>Encrypted Local Storage (AES-GCM 256-bit) &amp; Offline Report</h3>
              <div className="nc-offline-grid">
                <label className="nc-offline-field">
                  Vault Passphrase (8+ chars, never stored)
                  <input
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Enter passphrase"
                    autoComplete="new-password"
                  />
                </label>
              </div>
              <div className="nc-offline-actions">
                <button type="button" className="nc-offline-btn nc-offline-btn--primary" onClick={handleEncryptedSave}>Save Encrypted Draft</button>
                <button type="button" className="nc-offline-btn" onClick={handleLockVault}>Lock Vault</button>
                <button type="button" className="nc-offline-btn" onClick={handlePrintReport}>Preview / Print PDF</button>
                <button type="button" className="nc-offline-btn" onClick={handleDownloadReport}>Download Report</button>
                <button type="button" className="nc-offline-btn" onClick={handleClearCaches}>Recover Static Cache</button>
              </div>
            </div>

            <div className="nc-offline-section">
              <h3>Saved Encrypted Drafts ({savedDrafts.length}) · Pending Sync Queue ({syncItems.length})</h3>
              {savedDrafts.length === 0 ? (
                <p className="nc-offline-muted">No encrypted drafts saved on this device.</p>
              ) : (
                <div className="nc-offline-saved-list">
                  {savedDrafts.map((d) => (
                    <div className="nc-offline-saved-item" key={d.id}>
                      <span><strong>{d.id}</strong> · Encrypted ({d.engineVersion}) · {d.updatedAt}</span>
                      <span>
                        <button type="button" className="nc-offline-btn" onClick={() => handleRestoreDraft(d.id)}>Restore</button>{' '}
                        <button type="button" className="nc-offline-btn nc-offline-btn--danger" onClick={() => handleDeleteDraft(d.id)}>Delete</button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {status && <div className="nc-offline-status" role="status">{status}</div>}
      </div>
    </div>
  );
}
