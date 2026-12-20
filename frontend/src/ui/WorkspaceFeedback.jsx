export function LoadingStatus({ children = 'Loading…' }) {
  return <div className="nc104-loading" role="status" aria-live="polite">
    <span className="nc104-spinner" aria-hidden="true" /> <span>{children}</span>
  </div>;
}

export function Notice({ kind = 'info', children, onDismiss }) {
  return <aside className={`nc104-notice nc104-notice--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
    <span>{children}</span>
    {onDismiss && <button type="button" onClick={onDismiss} aria-label="Dismiss notification">Dismiss</button>}
  </aside>;
}
