// Presentation-only utilities. Feedback permits optional bounded, non-identifying issue descriptions.
const MAX_DESCRIPTION_LENGTH=1000;
function normalizeDescription(value='') {
 if(typeof value!=='string'||value.length>MAX_DESCRIPTION_LENGTH||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value))return null;
 const text=value.replace(/\r\n?/g,'\n').trim();
 // Block common obvious identifier/secret patterns. This cannot detect every private detail.
 const screened=text.normalize('NFKC');
 if(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(screened)||/(?:\d[\s().+-]*){10,}/u.test(screened)||/\b(?:re_[A-Za-z0-9_-]{8,}|sk[-_][A-Za-z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._~-]{8,})\b/i.test(screened)||/\b(?:patient\s*(?:name|id|identifier|number)|MRN|UHID|aadhaar|aadhar|password|passcode|api\s*key|access\s*token|secret|date\s*of\s*birth|DOB)\s*[:=]\s*\S/i.test(screened)||/https?:\/\/|www\./i.test(screened))return null;
 return text;
}
export {MAX_DESCRIPTION_LENGTH,normalizeDescription};
export const FEEDBACK_MODULES = Object.freeze(['Access and registration','Dashboard','Patient selection','NOAC assessment','Clinical report','Drug interactions','Stroke and bleeding risk','Switching','Guidelines','Reports','Settings','Super Admin']);
export const FEEDBACK_TYPES = Object.freeze(['Usability feedback','Technical issue','Potential clinical discrepancy']);
export const FEEDBACK_ISSUES = Object.freeze(['Navigation or layout','Input or validation','Missing or unclear information','Unexpected result','Performance or availability','Accessibility','Other']);
export const EFFORT = Object.freeze(['Very easy','Easy','Neutral','Difficult','Very difficult']);
export function createFeedback({module,type,issue,effort,syntheticConfirmed,description=''}) {
 if (!FEEDBACK_MODULES.includes(module)||!FEEDBACK_TYPES.includes(type)||!FEEDBACK_ISSUES.includes(issue)||!EFFORT.includes(effort)||syntheticConfirmed!==true) throw new Error('Complete all selections and confirm synthetic-only evaluation.');
 const clean=normalizeDescription(description);
 if(clean===null)throw new Error('Use up to 1,000 characters and remove identifiers, contact details, links and credentials.');
 return {schema:'noacare-pilot-feedback-v1',source:'U95',module,type,issue,effort,syntheticOnly:true,...(clean?{description:clean}:{})};
}
export function filterPatientRows(rows, search='', status='') {
 const query=String(search).trim().toLowerCase();
 return rows.filter(row=>String(row.patient_code||'').toLowerCase().includes(query) && (!status||(status==='unknown'?!['draft','completed'].includes(row.latest_assessment_status):row.latest_assessment_status===status)));
}
export function filterParticipantRows(rows, search='', status='') {
 const query=String(search).trim().toLowerCase();
 return rows.filter(row=>[row.full_name,row.username,row.hospital_or_organization].some(value=>String(value||'').toLowerCase().includes(query))&&(!status||row.account_status===status));
}
