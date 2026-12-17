'use strict';
// Newly created synthetic MongoDB snapshots only. Never reconstruct imported SQL signed bytes.
const {isDeepStrictEqual}=require('node:util');
const fail=()=>{throw Object.assign(Error('EXACT_SNAPSHOT_MISMATCH'),{code:'EXACT_SNAPSHOT_MISMATCH'});};
function exactTime(date){if(!(date instanceof Date)||!Number.isFinite(date.getTime()))fail();const iso=date.toISOString();if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(iso))fail();return iso.slice(0,-1)+'000Z';}
function textFor(data){if(!data||typeof data!=='object'||Array.isArray(data))fail();const text=JSON.stringify(data);if(!isDeepStrictEqual(JSON.parse(text),data))fail();return text;}
function checkText(data,text){if(typeof text!=='string')fail();let parsed;try{parsed=JSON.parse(text);}catch{fail();}if(!isDeepStrictEqual(parsed,data))fail();}
function assessmentFields(data,date){return {patient_data_text:textFor(data),completed_at_text:exactTime(date)};}
function correctionFields(data,date){return {correction_data_text:textFor(data),correction_created_at_text:exactTime(date)};}
function checkAssessment(row){if(row?.status!=='completed')fail();checkText(row.patient_data,row.patient_data_text);if(exactTime(row.completed_at)!==row.completed_at_text)fail();}
function checkCorrection(row,source){checkAssessment(source);if(!row||row.source_assessment_id!==source.id||row.source_assessment_version!==source.version||row.patient_id!==source.patient_id||row.professional_id!==source.professional_id||typeof row.reason!=='string'||!row.reason.trim())fail();checkText(row.correction_data,row.correction_data_text);if(exactTime(row.created_at)!==row.correction_created_at_text)fail();}
module.exports={assessmentFields,correctionFields,checkAssessment,checkCorrection};
