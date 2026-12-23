import { archivedSource } from '../scripts/archived-source.mjs';
import { loadAbbottSuccessorManifest, readSuccessorSource } from '../scripts/abbott-successor-manifest.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {unifiedInputs,unifiedTemplate,verifySourceLock,validateIntake,compareIntake} from '../scripts/unified-review-intake.mjs';
test('Historical Master 30 matches all 59 frozen sources and refuses the changed workspace', () => {
  assert.equal(verifySourceLock(undefined,archivedSource('master30/engine-source-lock.json')).files,59);
  assert.throws(()=>verifySourceLock(),/Frozen review source differs/);
});
// Comparator observations execute the current code, so bind them to the
// successor manifest, never to the old Master 30 digest.
const {successor: release}=loadAbbottSuccessorManifest();
const current={schemaVersion:1,files:release.files.filter(f=>f.path.startsWith('frontend/src/') && /\.(js|jsx|mjs|json)$/.test(f.path) || /^frontend\/(scripts\/[A-Za-z0-9_-]+\.mjs|package(-lock)?\.json)$/.test(f.path)).map(f=>({path:f.path.slice(9),sha256:f.sha256}))};
const lock=verifySourceLock(Buffer.from(JSON.stringify(current)),path=>readSuccessorSource('frontend/'+path)).sourceLockSha256;
const dummy={engineStatus:'SYNTHETIC_TEST_PLACEHOLDER',doseText:null,frequencyText:null,ddiStatus:null,switchStatus:null,holdCodes:[]};
const filled=()=>{const t=unifiedTemplate(lock);for(const c of t.cases){c.clinicianExpected=structuredClone(dummy);c.sourceRevisionId='TEST-SOURCE-NOT-CLINICAL';c.expectedReviewReference='TEST-REVIEW-NOT-APPROVAL';}return t;};
const bytes=t=>Buffer.from(JSON.stringify(t));const hash=b=>createHash('sha256').update(b).digest('hex');
const mock=()=>unifiedTemplate(lock).cases.map(c=>({caseId:c.caseId,drug:c.drug,region:c.region,indication:c.indication,observedInputSha256:c.syntheticInputSha256,softwareObserved:structuredClone(dummy)}));
const compare=(t,observe=mock)=>{const b=bytes(t);return compareIntake(b,hash(b),lock,observe);};
test('Update30: one blinded intake, 144 unique cases, 12 profiles, no expectations or observations',()=>{const t=unifiedTemplate(lock);assert.equal(t.cases.length,144);assert.equal(new Set(t.cases.map(c=>c.caseId)).size,144);assert.equal(new Set(t.cases.map(c=>c.region+'/'+c.drug)).size,12);assert.ok(t.cases.every(c=>c.clinicianExpected===null&&c.softwareObserved===null));assert.equal(unifiedInputs().cases.length,144);});
test('Update30: all 144 complete mock cases stay technical only',()=>{const r=compare(filled());assert.equal(r.technicalMatches,144);assert.equal(r.clinicalRelease,'NOT_AUTHORIZED');assert.equal(r.independentClinicalValidation,'NOT_ESTABLISHED');assert.equal(Object.keys(r.profiles).length,12);assert.ok(Object.values(r.profiles).every(p=>p.cases===12));});
test('Update30: mismatches report field names and profile counts',()=>{const t=filled();t.cases[0].clinicianExpected.engineStatus='DIFFERENT';const r=compare(t);assert.equal(r.discrepancies,1);assert.deepEqual(r.details[0].differentFields,['engineStatus']);assert.equal(r.profiles['USA/apixaban'].discrepancies,1);});
test('Update30: incomplete intake rejected before observations',()=>{const t=filled();t.cases[0].clinicianExpected=null;assert.throws(()=>compare(t,()=>assert.fail('must not execute')),/Complete source-cited/);});
test('Update30: missing source revision rejected',()=>{const t=filled();t.cases[0].sourceRevisionId=null;assert.throws(()=>validateIntake(t,lock),/Complete source-cited/);});
test('Update30: missing reviewer reference rejected',()=>{const t=filled();t.cases[0].expectedReviewReference=null;assert.throws(()=>validateIntake(t,lock),/Complete source-cited/);});
test('Update30: omitted or duplicated cases rejected',()=>{const t=filled();t.cases.pop();assert.throws(()=>validateIntake(t,lock),/All 144/);t.cases.push(t.cases[0]);assert.throws(()=>validateIntake(t,lock),/duplicate/);});
test('Update30: altered input digest rejected',()=>{const t=filled();t.cases[0].syntheticInputSha256='a'.repeat(64);assert.throws(()=>validateIntake(t,lock),/digest mismatch/);});
test('Update30: prefilled observed values rejected',()=>{const t=filled();t.cases[0].softwareObserved=dummy;assert.throws(()=>validateIntake(t,lock),/Prefilled/);});
test('Update30: wrong source fingerprint and intake checksum rejected',()=>{const t=filled();t.sourceLockSha256='a'.repeat(64);assert.throws(()=>validateIntake(t,lock),/frozen source/);assert.throws(()=>compareIntake(bytes(filled()),'a'.repeat(64),lock),/retained SHA256/);});
test('Update30: runtime observation drift rejected',()=>{assert.throws(()=>compare(filled(),()=>{const a=mock();a[0].observedInputSha256='a'.repeat(64);return a;}),/Runtime observation identity/);});
test('Update30: altered source bytes rejected',()=>{assert.throws(()=>verifySourceLock(undefined,()=>Buffer.from('modified')),/Frozen review source differs/);});
test('Update30: actual engine comparisons execute without generating approval',()=>{const b=bytes(filled());const r=compareIntake(b,hash(b),lock);assert.equal(r.cases,144);assert.equal(r.technicalMatches+r.discrepancies,144);assert.equal(r.clinicalRelease,'NOT_AUTHORIZED');});
