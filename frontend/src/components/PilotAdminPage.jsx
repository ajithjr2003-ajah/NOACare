import {useCallback,useEffect,useState} from 'react';
import {API_BASE_URL} from '../config/api';
import {apiFetch,bootstrapCsrf} from '../utils/apiClient';
import './PilotAdminPage.css';
import {filterParticipantRows} from '../ui/pilotUsability95.mjs';
export default function PilotAdminPage({onBack}) {
 const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[reason,setReason]=useState('');
 const [recoveryAccount,setRecoveryAccount]=useState(null),[ownerPassword,setOwnerPassword]=useState(''),[identityVerified,setIdentityVerified]=useState(false),[recoveryCode,setRecoveryCode]=useState('');
 const [search,setSearch]=useState(''),[statusFilter,setStatusFilter]=useState('');
 const load=useCallback(async(offset=0)=>{
  setBusy(true);setError('');
  try{const r=await apiFetch(`${API_BASE_URL}/admin/pilot/accounts?offset=${offset}`);const d=await r.json();if(!r.ok)throw new Error(d.message||'Unable to load accounts.');setData(d);}catch(e){setData(null);setError(e.message);}finally{setBusy(false);}
 },[]);
 useEffect(()=>{let cancelled=false;Promise.resolve().then(()=>{if(!cancelled)void load();});return()=>{cancelled=true;};},[load]);
 async function change(account,status){
  if(busy||reason.trim().length<10)return;
  setBusy(true);setError('');setNotice('');
  try{const r=await apiFetch(`${API_BASE_URL}/admin/pilot/accounts/${account.id}/status`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({status,reason:reason.trim()})});const d=await r.json();if(!r.ok)throw new Error(d.message||'Status confirmation unavailable.');setNotice(d.message);setReason('');await load(data?.offset||0);}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function issueRecovery(e){e.preventDefault();if(busy||!recoveryAccount||!identityVerified||reason.trim().length<10)return;setBusy(true);setError('');setNotice('');setRecoveryCode('');try{await bootstrapCsrf(API_BASE_URL);const r=await apiFetch(`${API_BASE_URL}/admin/pilot/accounts/${recoveryAccount.id}/recovery-code`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword:ownerPassword,identityVerified,reason:reason.trim()})});const d=await r.json();if(!r.ok||!d.code)throw Error(d.message||'Unable to issue recovery code.');setRecoveryCode(d.code);setReason('');}catch(e){setError(e.message);}finally{setOwnerPassword('');setBusy(false);}}
 const visibleAccounts=filterParticipantRows(data?.accounts||[],search,statusFilter);
 const count=status=>data?.counts?.find(x=>x.account_status===status)?.count||0;
 return <section className="module-page pilot-admin">
  <button type="button" className="back-link" onClick={onBack}>← BACK</button>
  <span className="eyebrow">NOACARE · ACCESS MANAGEMENT</span><h1>Super Admin</h1>
  <p className="module-description">One platform administrator. No hospital or ward administrators. Restricted access only; clinical authorization and database application remain locked.</p>
  {error&&<p role="alert" className="error-message">{error}</p>}{notice&&<p role="status" className="success-message">{notice}</p>}
  <div className="pilot-admin-grid"><article><small>Hospital</small><h3>{data?.pilot?.hospital||'—'}</h3></article><article><small>Active accounts</small><h3>{data?count('active'):'—'}</h3></article><article><small>Suspended accounts</small><h3>{data?count('suspended'):'—'}</h3></article><article><small>Registration</small><h3>{data?(data.pilot.registrationOpen?'Open':'Closed'):'—'}</h3></article></div>
  {data&&<p>Departments: {data.pilot.wards.join(', ')}. Access codes are generated and rotated locally by the Super Admin, never exposed by this page.</p>}
  <label htmlFor="pilot-admin-reason">Reason for account action (10–500 characters; no patient details)</label><textarea id="pilot-admin-reason" maxLength={500} rows={3} value={reason} onChange={e=>setReason(e.target.value)}/>
  <div className="module-actions"><button type="button" disabled={busy} onClick={()=>load(data?.offset||0)}>{busy?'Loading…':'Refresh accounts'}</button></div>
  {data&&<div className="nc95-admin-filter"><label>Search this page<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, username or department"/></label><label>Account status<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All</option><option value="active">Active</option><option value="suspended">Suspended</option></select></label><p role="status">{visibleAccounts.length} matching accounts on this page</p></div>}
  <div className="pilot-admin-list">{visibleAccounts.map(a=><article key={a.id}><h3>{a.full_name}</h3><p>{a.username} · {a.professional_email}</p><p>{a.hospital_or_organization} · {a.account_status}</p><button type="button" disabled={busy||reason.trim().length<10||!['active','suspended'].includes(a.account_status)} onClick={()=>change(a,a.account_status==='active'?'suspended':'active')}>{a.account_status==='active'?'Suspend and revoke sessions':'Reactivate restricted access'}</button> <button type="button" disabled={busy||a.account_status!=='active'} onClick={()=>{setRecoveryAccount(a);setOwnerPassword('');setIdentityVerified(false);setRecoveryCode('');}}>Password recovery</button></article>)}</div>
  {recoveryAccount&&<article className="pilot-admin-recovery"><h2>Password recovery — {recoveryAccount.username}</h2><p>Verify the account holder through the authorized support contact before issuing a code. Never send a code to an unverified requester. Supply the reason above.</p><form className="auth-form" onSubmit={issueRecovery}><label><input type="checkbox" checked={identityVerified} onChange={e=>setIdentityVerified(e.target.checked)}/> Identity verified independently</label><label htmlFor="pilot-owner-password">Your Super Admin password</label><input id="pilot-owner-password" type="password" autoComplete="current-password" value={ownerPassword} onChange={e=>setOwnerPassword(e.target.value)} required/><button type="submit" disabled={busy||!identityVerified||reason.trim().length<10}>Issue 15-minute code</button></form>{recoveryCode&&<div role="status"><label htmlFor="pilot-recovery-code">Private recovery code (single use)</label><input id="pilot-recovery-code" readOnly value={recoveryCode}/><p>Deliver privately to the verified account holder, then close this panel. Other issued codes for this account become invalid after a successful reset.</p></div>}<button type="button" disabled={busy} onClick={()=>{setRecoveryAccount(null);setOwnerPassword('');setRecoveryCode('');setIdentityVerified(false);}}>Close recovery</button></article>}
  {data&&!visibleAccounts.length&&<p>{data.accounts.length?'No matching participants on this page.':'No enrolled participants returned.'}</p>}
  {data&&<div className="module-actions"><button type="button" disabled={busy||data.offset===0} onClick={()=>load(Math.max(0,data.offset-100))}>Previous</button><button type="button" disabled={busy||!data.hasMore} onClick={()=>load(data.offset+100)}>Next</button></div>}
  <p className="module-description">Registration does not verify professional credentials or grant doctor privileges. Account changes revoke previous sessions and record a local administrative audit; no patient data is listed here.</p>
 </section>;
}
