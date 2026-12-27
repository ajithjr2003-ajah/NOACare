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

export default function OfflineWorkspacePanel({ onClose }) {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [passphrase, setPassphrase] = useState('');
  const [status, setStatus] = useState('');
  const [savedDrafts, setSavedDrafts] = useState([]);
  const [syncItems, setSyncItems] = useState([]);
  const [vaultLocked, setVaultLocked] = useState(true);
  const [medQuery, setMedQuery] = useState('');
  const [evidenceSearch, setEvidenceSearch] = useState('');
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
    });
    const opened = openOfflineReportPrintPreview(html);
    setStatus(opened ? 'Opened offline printable report preview (use Print → Save as PDF).' : 'Pop-up blocked; use Download Report instead.');
  };

  const handleDownloadReport = () => {
    const html = buildOfflineClinicalReportHtml({
      offlineResult,
      label: form.draftId || 'SYN-OFFLINE-001',
      isFictional: true,
    });
    downloadOfflineReportHtml(html, `${(form.draftId || 'noacare-offline').replace(/[^A-Za-z0-9_-]/g, '-')}.html`);
    setStatus('Downloaded offline clinical report (synthetic watermark included).');
  };

  const handleClearCaches = async () => {
    const count = await clearNoacareStaticCaches();
    setStatus(`Cleared ${count} static service-worker cache(s). Encrypted drafts were preserved.`);
  };

  return (
    <div className="nc-offline-backdrop" role="dialog" aria-modal="true" aria-labelledby="nc-offline-title">
      <div className="nc-offline-dialog">
        <div className="nc-offline-header">
          <div>
            <h2 id="nc-offline-title">NOACare Offline Synthetic Workspace</h2>
            <p>
              Shared engine {offlineResult.engineVersion} · Storage: {adapter.backend} ·
              Vault: {vaultLocked ? 'Locked' : 'Unlocked'} · clinicalReleaseAuthorization: {offlineResult.clinicalReleaseAuthorization}
            </p>
          </div>
          <button type="button" className="nc-offline-close" onClick={onClose}>Close</button>
        </div>

        <div className="nc-offline-banner" role="note">
          <strong>Synthetic / Research Mode Only:</strong> Do not enter real patient identifiers.
          Offline evaluations use the exact same clinical rules as online NOACare and never fabricate evidence-gap doses.
        </div>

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
            Concomitant Meds (comma-separated)
            <input type="text" placeholder="e.g. Ecosprin, Naprosyn" value={form.medicationsText} onChange={(e) => updateField('medicationsText', e.target.value)} />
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
            {offlineResult.evaluation.cards.map((card) => (
              <tr key={card.drug}>
                <td><strong>{card.drug}</strong></td>
                <td>{card.status}</td>
                <td>{card.status === 'EVIDENCE_SUPPORTED' && card.dose ? `${card.dose} — ${card.frequency}` : 'No numerical dose'}</td>
                <td>{card.ddiSummary?.highestSeverity || 'N/A'}</td>
                <td>{card.switchingSummary?.status || 'NOT_REQUESTED'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {offlineResult.inputValidation.issues.length > 0 && (
          <div className="nc-offline-section">
            <h3>Validation Issues ({offlineResult.inputValidation.issues.length})</h3>
            <ul>
              {offlineResult.inputValidation.issues.map((i, idx) => (
                <li key={`${i.code}-${idx}`}><strong>{i.label} (Step {i.stepNumber}):</strong> {i.message}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="nc-offline-section">
          <h3>Encrypted Local Storage (AES-GCM 256-bit) &amp; Offline Report</h3>
          <div className="nc-offline-grid">
            <label className="nc-offline-field">
              Vault Passphrase (8+ chars, never stored)
              <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder="Enter passphrase" autoComplete="new-password" />
            </label>
          </div>
          <div className="nc-offline-actions">
            <button type="button" className="nc-offline-btn nc-offline-btn--primary" onClick={handleEncryptedSave}>Save Encrypted Draft</button>
            <button type="button" className="nc-offline-btn" onClick={handleLockVault}>Lock Vault</button>
            <button type="button" className="nc-offline-btn" onClick={handlePrintReport}>Preview / Print PDF</button>
            <button type="button" className="nc-offline-btn" onClick={handleDownloadReport}>Download Report</button>
            <button type="button" className="nc-offline-btn" onClick={handleClearCaches}>Recover Static Cache</button>
          </div>
          {status && <div className="nc-offline-status" role="status">{status}</div>}
        </div>

        {duplicateIngredients.length > 0 && (
          <div className="nc-offline-banner" role="alert">
            <strong>Duplicate active ingredient detected:</strong>{' '}
            {duplicateIngredients.map((d) => `${d.ingredient} (${d.recordedEntries.join(', ')})`).join('; ')}
          </div>
        )}

        <div className="nc-offline-section">
          <h3>Intelligent Indian Medication Search</h3>
          <div className="nc-offline-grid">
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
        </div>

        <details className="nc-offline-section">
          <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: '13px' }}>
            Drug-Specific Patient Counselling ({counsellingCards.length} NOACs)
          </summary>
          <div className="nc-offline-saved-list" style={{ marginTop: '8px' }}>
            {counsellingCards.map((c) => (
              <div className="nc-offline-saved-item" key={c.drug} style={{ display: 'block' }}>
                <strong>{c.drug}</strong> · <small>{c.source}</small>
                <p style={{ margin: '4px 0 2px' }}><strong>Food:</strong> {c.foodRequirement}</p>
                <p style={{ margin: '2px 0' }}><strong>Missed dose:</strong> {c.missedDose}</p>
                <p style={{ margin: '2px 0', color: '#475569' }}><em>{c.disclaimer}</em></p>
              </div>
            ))}
          </div>
        </details>

        <details className="nc-offline-section">
          <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: '13px' }}>
            Clinical Evidence Library ({evidenceView.totalCatalogRules} rules · {evidenceView.evidenceGaps.length} gaps)
          </summary>
          <div className="nc-offline-grid" style={{ marginTop: '8px' }}>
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
          <p style={{ fontSize: '12px', color: '#475569', margin: '4px 0' }}>
            Matched rules: {evidenceView.matchedCount} of {evidenceView.totalCatalogRules}
          </p>
          <ul style={{ fontSize: '11px', margin: '4px 0', paddingLeft: '18px' }}>
            {evidenceView.rules.slice(0, 8).map((r) => (
              <li key={r.ruleId}>
                <strong>{r.ruleId}</strong> ({r.activeIngredient}, {r.indication}, {r.treatmentPhase}) — {r.sourceDocument}
              </li>
            ))}
          </ul>
        </details>

        <div className="nc-offline-section">
          <h3>Saved Encrypted Drafts ({savedDrafts.length}) · Pending Sync Queue ({syncItems.length})</h3>
          {savedDrafts.length === 0 ? (
            <p style={{ fontSize: '12px', color: '#475569', margin: 0 }}>No encrypted drafts saved on this device.</p>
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
    </div>
  );
}
