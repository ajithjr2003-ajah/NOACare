import { useEffect, useRef, useState } from 'react';
import { LEGAL_DOCUMENTS, LEGAL_DOCUMENT_ORDER } from './legalDocuments.mjs';
import './SettingsWorkspace.css';

function Dialog({ title, children, close, busy = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    const previous = document.activeElement;
    node.showModal();
    return () => { node.close(); previous?.focus(); };
  }, []);
  return (
    <dialog className="nc-reader" ref={ref} aria-label={title}
      onCancel={e => { e.preventDefault(); if (!busy) close(); }}
      onClick={e => { if (!busy && e.target === e.currentTarget) close(); }}>
      <div className="nc-reader-panel">
        <div className="nc-reader-head">
          <h2>{title}</h2>
          <button type="button" className="nc-btn-secondary" disabled={busy} onClick={close}>Close</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function LegalReader({ selected, onSelect }) {
  const doc = LEGAL_DOCUMENTS[selected];
  if (!doc) return null;
  return (
    <Dialog title={doc.title} close={() => onSelect('')}>
      <nav className="nc-reader-nav" aria-label="Legal documents">
        {LEGAL_DOCUMENT_ORDER.map(key => <button key={key} type="button"
          aria-current={selected === key ? 'page' : undefined}
          onClick={() => onSelect(key)}>{LEGAL_DOCUMENTS[key].title}</button>)}
      </nav>
      <div className="nc-reader-body" key={selected} tabIndex={0}>
        <p>Document date {doc.effectiveDate} · Pending final review</p>
        <p><strong>This deployment is not authorized for clinical use. Do not enter real patient data.</strong></p>
        {doc.sections.map(section => <section key={section.heading}>
          <h3>{section.heading}</h3>
          {section.paragraphs.map((p,i) => <p key={i}>{p}</p>)}
        </section>)}
      </div>
    </Dialog>
  );
}

export function LegalLinks({ onSelect }) {
  return <nav className="nc-public-links" aria-label="Policies">
    {LEGAL_DOCUMENT_ORDER.map(key => <button type="button" className="text-link" key={key}
      onClick={() => onSelect(key)}>{LEGAL_DOCUMENTS[key].title}</button>)}
  </nav>;
}

export function EmailCodeDialog({ address, busy, error, submit, close }) {
  const [code, setCode] = useState('');
  const [deadline] = useState(() => Date.now() + 60000);
  const [seconds, setSeconds] = useState(60);
  const input = useRef(null);
  useEffect(() => {
    input.current?.focus();
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  return (
    <Dialog title="Verify your email" close={close} busy={busy}>
      <form className="nc-reader-body nc-code-form" onSubmit={e=>{e.preventDefault();submit(code);}}>
        <p>Enter the six-digit code sent to <strong>{address}</strong>. It expires in five minutes.</p>
        <label>Verification code
          <input ref={input} inputMode="numeric" autoComplete="one-time-code" required
            pattern="[0-9]{6}" maxLength={6} value={code}
            onChange={e=>setCode(e.target.value.replace(/[^0-9]/g,'').slice(0,6))}/>
        </label>
        {error && <p role="alert" className="auth-error">{error}</p>}
        <button type="submit" className="nc-btn-primary" disabled={busy || code.length !== 6}>
          {busy ? 'Please wait…' : 'Verify and save'}
        </button>
        <button type="button" className="nc-btn-secondary" disabled={busy || seconds > 0}
          onClick={()=>submit('')}>{seconds ? 'Resend in '+seconds+'s' : 'Resend code'}</button>
      </form>
    </Dialog>
  );
}
