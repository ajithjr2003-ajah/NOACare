import { Component, Suspense } from 'react';
import { workspaceRecoveryState } from './workspaceRecovery.mjs';

// A rejected lazy import (for example, a stale deployment chunk) must not
// unmount App: the assessment state and existing autosave effects live there.
// Do not automatically refresh an open clinical assessment.
export default class WorkspaceLoadBoundary extends Component {
 state = { failed: false };

 static getDerivedStateFromError() {
  return { failed: true };
 }

 render() {
  if (!this.state.failed) {
   return <Suspense fallback={this.props.fallback}>{this.props.children}</Suspense>;
  }

  const recovery = workspaceRecoveryState(this.props.recovery);
  return (
   <main className="access-page">
    <section className="confirmation-card" aria-labelledby="nc-workspace-load-error">
     <h1 id="nc-workspace-load-error">NOACare workspace could not load</h1>
     <p role="alert">The screen could not be displayed. An interrupted connection or a recent application update may be responsible. No clinical result is confirmed by this screen.</p>
     {recovery.status&&<p role="status">{recovery.status}</p>}
     <p>{recovery.note}</p>
     {recovery.canRetrySave&&<button type="button" onClick={this.props.onRetrySave}>Retry draft save</button>}
     <button type="button" className="continue-button" disabled={!recovery.canReload} onClick={()=>window.location.reload()}>{recovery.reloadLabel}</button>
     <p>If the problem continues after reloading, contact NOACare support before resuming the assessment.</p>
    </section>
   </main>
  );
 }
}
