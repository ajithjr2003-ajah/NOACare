'use strict';
// Separate backend candidate, no production connection or server entry point.
const {requireScope}=require('./rehearsal-scope.cjs');
const TARGET='noacare_main_backend_candidate';
const DISABLED='!DISABLED_MAIN_MIGRATION_PENDING_RESET!';
const ROLES=new Set(['doctor','pharmacist','independent_pharmacist','clinical_pharmacist','healthcare_trainee','other_healthcare_professional']);
const userName=v=>typeof v==='string'&&/^[a-z0-9._-]{4,30}$/.test(v);
const text=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n&&!/[\u0000-\u001f\u007f]/.test(v);
function eligibleAccount(a){return !!a&&a.country==='India'&&ROLES.has(a.professional_role)&&text(a.full_name,150)&&text(a.registration_number,100)&&text(a.hospital_or_organization,200)&&text(a.professional_email,254)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.professional_email)&&a.email_normalized===a.professional_email.trim().toLowerCase()&&userName(a.username_normalized)&&typeof a.username==='string'&&a.username_normalized===a.username.trim().toLowerCase()&&a.terms_accepted===true&&a.privacy_accepted===true&&a.professional_declaration===true;}
function patientCode(v){if(!text(v,30)||v!==v.trim())throw Object.assign(Error('INVALID_PATIENT_CODE'),{code:'INVALID_PATIENT_CODE'});return v;}
function assertCandidate(db,client,env){requireScope(env);if(env.NOACARE_MAIN_BACKEND_CANDIDATE!=='true'||db?.databaseName!==TARGET||typeof db.collection!=='function'||typeof client?.startSession!=='function')throw Error('MAIN_BACKEND_CANDIDATE_ISOLATION_REQUIRED');}
module.exports={TARGET,DISABLED,eligibleAccount,patientCode,userName,assertCandidate};
