import { useEffect, useState } from 'react';
import { registerNoacareServiceWorker, applyPendingServiceWorkerUpdate } from '../utils/pwaRegistration.mjs';
import OfflineWorkspacePanel from './OfflineWorkspacePanel.jsx';
import './ConnectionStatusBadge.css';

export default function ConnectionStatusBadge() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  const [offlineReady, setOfflineReady] = useState(false);
  const [pendingRegistration, setPendingRegistration] = useState(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    registerNoacareServiceWorker({
      onOfflineReady: () => setOfflineReady(true),
      onUpdateAvailable: (reg) => setPendingRegistration(reg),
    });
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (pendingRegistration) {
    return (
      <>
        <button
          type="button"
          className="nc-conn-badge nc-conn-badge--update"
          onClick={() => {
            applyPendingServiceWorkerUpdate(pendingRegistration);
            window.location.reload();
          }}
        >
          <span className="nc-conn-dot" aria-hidden="true" />
          Update available
        </button>
        {workspaceOpen && <OfflineWorkspacePanel onClose={() => setWorkspaceOpen(false)} />}
      </>
    );
  }

  const label = online ? (offlineReady ? 'Online · Offline ready' : 'Online') : 'Offline';
  return (
    <>
      <button
        type="button"
        className={`nc-conn-badge ${online ? 'nc-conn-badge--online' : 'nc-conn-badge--offline'}`}
        onClick={() => setWorkspaceOpen(true)}
        title="Open Offline Synthetic Workspace"
      >
        <span className="nc-conn-dot" aria-hidden="true" />
        {label}
      </button>
      {workspaceOpen && <OfflineWorkspacePanel onClose={() => setWorkspaceOpen(false)} />}
    </>
  );
}
