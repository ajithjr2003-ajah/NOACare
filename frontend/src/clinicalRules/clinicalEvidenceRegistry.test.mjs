import test from 'node:test';
import assert from 'node:assert/strict';
import {CLINICAL_EVIDENCE_REGISTRY,getClinicalEvidence,gateRegionalCandidate} from './clinicalEvidenceRegistry.js';
test('12 unique regional profiles; none clinically released',()=>{assert.equal(new Set(CLINICAL_EVIDENCE_REGISTRY.map(x=>x.region+x.drug)).size,12);assert.ok(CLINICAL_EVIDENCE_REGISTRY.every(x=>!x.clinicalReleaseVerified));});
for(const row of CLINICAL_EVIDENCE_REGISTRY) test(`${row.region} ${row.drug} configuration`,()=>{const result={candidate:{region:row.region,drug:row.drug,sourceProfile:row.document},flags:[]};assert.equal(Boolean(gateRegionalCandidate(result,row.region,row.drug, {profile:row.profile,currentLabelAndAuthorizationConfirmed:true}).candidate),row.configured);});
for(const [field,value] of [['region','EU'],['drug','edoxaban'],['sourceProfile','EMA_EU_PI'],['sourceProfile',null]]) test(`reject mismatched ${field} ${value}`,()=>{const result={candidate:{region:'USA',drug:'apixaban',sourceProfile:'FDA_US_PI',[field]:value},flags:[]};assert.equal(gateRegionalCandidate(result,'USA','apixaban').candidate,null);});
test('unknown region fails closed',()=>assert.equal(gateRegionalCandidate({candidate:{}},'AU','apixaban').candidate,null));
test('existing block remains unchanged',()=>assert.equal(gateRegionalCandidate({status:'BLOCK',candidate:null},'USA','apixaban').status,'BLOCK'));
test('India edoxaban remains reference only',()=>assert.equal(getClinicalEvidence('INDIA','edoxaban').status,'REFERENCE_ONLY'));
