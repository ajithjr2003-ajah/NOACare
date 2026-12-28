import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../config/api';
import { apiFetch } from '../utils/apiClient';
import { LoadingStatus, Notice } from './WorkspaceFeedback.jsx';

function Distribution({ title, rows }) {
  const safeRows = Array.isArray(rows) ? rows.filter(row => row && Number.isFinite(row.count) && row.count >= 0) : [];
  const max = Math.max(1, ...safeRows.map(row => row.count));
  return <section className="nc104-distribution" aria-label={title}>
    <h3>{title}</h3>
    {!safeRows.length ? <p>No recorded assessments in this period.</p> :
      <ul>{safeRows.map(({ label, count }) => <li key={label}>
        <span>{label}</span><strong>{count}</strong>
        <div className="nc104-track" aria-hidden="true"><span style={{width: `${Math.min(100, (count / max) * 100)}%`}} /></div>
      </li>)}</ul>}
  </section>;
}

export default function DashboardAnalytics({ refresh, userId }) {
  const [days, setDays] = useState(90);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const key = `${userId}:${days}:${refresh}:${revision}`;
  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`${API_BASE_URL}/patients/analytics?days=${days}`, { signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.rows)) throw new Error(data.message || 'Unable to retrieve analytics.');
        if (!controller.signal.aborted) setResult({ key, rows: data.rows });
      })
      .catch(error => { if (!controller.signal.aborted) setResult({ key, error: error.message || 'Analytics unavailable.' }); });
    return () => controller.abort();
  }, [key, days]);
  const current = result?.key === key ? result : null;
  const rows = current?.rows || [];
  const group = name => rows.filter(row => row.group_name === name);
  const total = group('status').reduce((sum, row) => sum + row.count, 0);
  const statusCount = name => group('status').find(row => row.label === name)?.count || 0;
  return <section className="nc104-analytics" aria-label="Assessment analytics" aria-busy={!current}>
    <header><div><h2>Assessment analytics</h2><p>Assessments created during the selected period. Includes drafts and completed records.</p></div>
      <label>Reporting period <select aria-label="Analytics reporting period" value={days} onChange={e => setDays(Number(e.target.value))}>
        <option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last 365 days</option>
      </select></label>
      {days !== 90 && <button type="button" onClick={() => setDays(90)}>Reset period</button>}
      <button type="button" onClick={() => setRevision(n => n + 1)}>Refresh analytics</button>
    </header>
    {!current ? <LoadingStatus>Loading assessment analytics…</LoadingStatus> : current.error ? <Notice kind="error">{current.error}</Notice> : <>
      <div className="nc104-stats">
        <div><span>Total assessments</span><strong>{total}</strong></div>
        <div><span>Drafts</span><strong>{statusCount('draft')}</strong></div>
        <div><span>Completed</span><strong>{statusCount('completed')}</strong></div>
      </div>
      <div className="nc104-chart-grid">
        <Distribution title="Monthly assessment activity (UTC)" rows={group('month')} />
        <Distribution title="NOAC selected for assessment" rows={group('drug')} />
        <Distribution title="Recorded indication" rows={group('indication')} />
        <Distribution title="Recorded interaction alerts" rows={group('alerts')} />
      </div>
      <p className="nc104-analytics-note">Selected NOACs do not establish medication use. An empty or unavailable alert record does not indicate clinical safety. Counts exclude archived patients, archived assessments and unsubmitted form changes.</p>
    </>}
  </section>;
}
