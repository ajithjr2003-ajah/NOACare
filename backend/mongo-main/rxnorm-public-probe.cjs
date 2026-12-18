'use strict';
// Explicit standalone public-catalogue probe. No database, session, patient, or credential input.
const {createTransport}=require('./guarded-rxnorm-transport.cjs');
const terms=Object.freeze(['apixaban','rivaroxaban','dabigatran','edoxaban']);
async function probe(fetchImpl=globalThis.fetch){const transport=createTransport(fetchImpl);const results=[];for(const term of terms){try{const q=new URLSearchParams({term,maxEntries:'15',option:'1'});const r=await transport('https://rxnav.nlm.nih.gov/REST/Prescribe/approximateTerm.json?'+q);if(!r.ok){results.push({term,status:'UPSTREAM_UNAVAILABLE'});continue;}const body=await r.json();const rows=body?.approximateGroup?.candidate;if(!Array.isArray(rows)||!rows.length||!rows.some(x=>typeof x.rxcui==='string'&&/^\d+$/.test(x.rxcui))){results.push({term,status:'NO_VALID_CONCEPTS'});continue;}results.push({term,status:'CATALOGUE_RESPONSE_RECEIVED',candidateCount:rows.length});}catch{results.push({term,status:'TRANSPORT_OR_RESPONSE_FAILURE'});}}return {scope:'PUBLIC_CATALOGUE_CONNECTIVITY_ONLY',results,allPassed:results.every(x=>x.status==='CATALOGUE_RESPONSE_RECEIVED'),clinicalEvidenceEstablished:false,productionWrites:0};}
if(require.main===module)probe().then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('PUBLIC_PROBE_FAILED');process.exitCode=1;});
module.exports={probe};
