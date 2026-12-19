import {useState} from 'react';
import {API_BASE_URL} from '../config/api';
import {apiFetch,bootstrapCsrf} from '../utils/apiClient';
import {HeldRecoveryReset} from './MigrationRehearsal.jsx';
import {migrationRehearsalEnabled} from './migrationRehearsal.mjs';
export default function PasswordRecovery({pilotMode,initialToken='',onBack,onReset}) {
 const [username,setUsername]=useState(''),[code,setCode]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [emailOrUsername,setEmailOrUsername]=useState('');
 const [resetToken,setResetToken]=useState(initialToken||'');
 const [standardStep,setStandardStep]=useState(initialToken?'reset':'request');
 const [held,setHeld]=useState(false);
 const migrationRehearsal=migrationRehearsalEnabled(import.meta.env.VITE_NOACARE_MIGRATION_REHEARSAL,window.location.hostname,API_BASE_URL);
 if(migrationRehearsal&&held)return <main className="access-page"><section className="register-card"><HeldRecoveryReset onBack={()=>setHeld(false)} onReset={onBack}/></section></main>;
 async function submit(e){e.preventDefault();if(busy)return;setError('');setNotice('');if(password!==confirm){setError('Passwords do not match.');return;}setBusy(true);try{await bootstrapCsrf(API_BASE_URL);const response=await apiFetch(`${API_BASE_URL}/auth/reset-password`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:username.trim(),code:code.trim(),newPassword:password})});const data=await response.json().catch(()=>({}));if(!response.ok||!data.success)throw Error(data.message||'Recovery service unavailable. Check the local backend.');setCode('');setPassword('');setConfirm('');onReset();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function requestStandardReset(e){e.preventDefault();if(busy)return;setError('');setNotice('');setBusy(true);try{await bootstrapCsrf(API_BASE_URL);const response=await apiFetch(`${API_BASE_URL}/auth/forgot-password`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({emailOrUsername:emailOrUsername.trim()})});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.message||'Unable to request password reset.');setNotice(data.message||'If a matching active account exists, password reset instructions have been processed.');setStandardStep('reset');}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function submitStandardReset(e){e.preventDefault();if(busy)return;setError('');setNotice('');if(password!==confirm){setError('Passwords do not match.');return;}setBusy(true);try{await bootstrapCsrf(API_BASE_URL);const response=await apiFetch(`${API_BASE_URL}/auth/reset-password`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:resetToken.trim(),newPassword:password})});const data=await response.json().catch(()=>({}));if(!response.ok||!data.success)throw Error(data.message||'Password reset failed.');setResetToken('');setPassword('');setConfirm('');onReset();}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <main className="access-page"><section className="register-card"><div className="register-heading"><img className="login-logo" src="/assets/noacare-logo.png" alt="NOACare"/><h1>Reset your password</h1><p>Account recovery</p></div>{pilotMode?<><p>Contact the Super Admin through the authorized support channel. After verifying your identity, they can provide a single-use recovery code valid for 15 minutes. No email or SMS is sent. The Super Admin account cannot be reset here.</p>{error&&<div className="auth-error" role="alert">{error}</div>}<form className="auth-form" onSubmit={submit}><label htmlFor="recovery-user">Username</label><input id="recovery-user" autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} required maxLength={30}/><label htmlFor="recovery-code">Recovery code</label><input id="recovery-code" type="password" autoComplete="off" value={code} onChange={e=>setCode(e.target.value)} required maxLength={111}/><label htmlFor="recovery-password">New password</label><input id="recovery-password" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={10} maxLength={72}/><label htmlFor="recovery-confirm">Confirm new password</label><input id="recovery-confirm" type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required minLength={10} maxLength={72}/><button type="submit" className="login-button" disabled={busy}>{busy?'Resetting…':'Reset password'}</button></form></>:<>
   {error&&<div className="auth-error" role="alert">{error}</div>}
   {notice&&<div className="auth-success" role="status">{notice}</div>}
   {standardStep==='request'?<form className="auth-form" onSubmit={requestStandardReset}>
     <p>Enter your username or professional email to request a single-use password reset token.</p>
     <label htmlFor="forgot-identifier">Username or professional email</label>
     <input id="forgot-identifier" value={emailOrUsername} onChange={e=>setEmailOrUsername(e.target.value)} required maxLength={255}/>
     <button type="submit" className="login-button" disabled={busy}>{busy?'Submitting…':'Send password reset request'}</button>
     <button type="button" className="text-link" disabled={busy} onClick={()=>setStandardStep('reset')}>Already have a reset token?</button>
   </form>:<form className="auth-form" onSubmit={submitStandardReset}>
     <label htmlFor="reset-token">Reset token</label>
     <input id="reset-token" autoComplete="off" value={resetToken} onChange={e=>setResetToken(e.target.value)} required maxLength={128}/>
     <label htmlFor="recovery-password">New password</label>
     <input id="recovery-password" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={10} maxLength={72}/>
     <label htmlFor="recovery-confirm">Confirm new password</label>
     <input id="recovery-confirm" type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required minLength={10} maxLength={72}/>
     <button type="submit" className="login-button" disabled={busy}>{busy?'Resetting…':'Reset password'}</button>
     <button type="button" className="text-link" disabled={busy} onClick={()=>setStandardStep('request')}>Request another reset token</button>
   </form>}
 </>}<>{migrationRehearsal&&<button type="button" className="text-link" disabled={busy} onClick={()=>{setCode('');setPassword('');setConfirm('');setHeld(true);}}>Migrated account recovery (fictional)</button>}<button type="button" className="text-link" disabled={busy} onClick={onBack}>Back to login</button></></section></main>;
}
