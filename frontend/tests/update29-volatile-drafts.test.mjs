import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createVolatileDraftStore, draftKeyForUser, purgeLegacyAssessmentDrafts } from '../src/utils/volatileAssessmentDraft.mjs';
const key = draftKeyForUser({id:'1'});
const otherKey = draftKeyForUser({id:'2'});
const value = JSON.stringify({assessmentData:{patient:{patientId:'SYNTHETIC_ONLY'}}});
const read = relative => readFileSync(new URL(relative, import.meta.url),'utf8');
function fakeStorage(entries) {
  const data = new Map(entries);
  return { get length(){return data.size;}, key:i=>[...data.keys()][i]??null,
    removeItem:k=>data.delete(k), getItem(){throw new Error('Legacy contents must never be read');},
    setItem(){throw new Error('No durable writes');}, data };
}
test('Update29: unsaved draft is recoverable in the same active runtime',()=>{
  const s=createVolatileDraftStore();s.activate({id:1});assert.equal(s.setItem(key,value),true);assert.equal(s.getItem(key),value);
});
test('Update29: a new page runtime never recovers an unsaved draft',()=>{
  const s=createVolatileDraftStore();s.activate({id:1});s.setItem(key,value);
  const newPage=createVolatileDraftStore();newPage.activate({id:1});assert.equal(newPage.getItem(key),null);
});
test('Update29: another account cannot access or replace the active draft',()=>{
  const s=createVolatileDraftStore();s.activate({id:1});s.setItem(key,value);assert.equal(s.getItem(otherKey),null);assert.equal(s.setItem(otherKey,'other'),false);assert.equal(s.getItem(key),value);
});
test('Update29: activating another account clears old clinical data and denies old writers',()=>{
  const s=createVolatileDraftStore();s.activate({id:1});s.setItem(key,value);s.activate({id:2});assert.equal(s.getItem(key),null);assert.equal(s.setItem(key,value),false);assert.equal(s.getItem(otherKey),null);
});
test('Update29: signing out clears and disables the memory store',()=>{
  const s=createVolatileDraftStore();s.activate({id:1});s.setItem(key,value);s.clear();assert.equal(s.getItem(key),null);assert.equal(s.setItem(key,value),false);s.activate({id:1});assert.equal(s.getItem(key),null);
});
test('Update29: completion removes only the active draft',()=>{
  const s=createVolatileDraftStore();s.activate({id:1});s.setItem(key,value);s.removeItem(otherKey);assert.equal(s.getItem(key),value);s.removeItem(key);assert.equal(s.getItem(key),null);
});
test('Update29: account keys reject coercion and preserve exact PostgreSQL BIGINT IDs',()=>{
  assert.equal(draftKeyForUser({id:'9223372036854775807'}),'noacare_assessment_draft_9223372036854775807');
  for(const id of [null,undefined,0,-1,1.2,[],['1'],{},'01','9223372036854775808',Number.MAX_SAFE_INTEGER+1,'user@example.test'])assert.equal(draftKeyForUser({id}),null);
});
test('Update29: legacy drafts from all accounts are purged without reading values',()=>{
  const a=fakeStorage([[key,value],[otherKey,value],['noacare_access_confirmed','true']]);const b=fakeStorage([[key,value],['unrelated','keep']]);
  assert.equal(purgeLegacyAssessmentDrafts({sessionStorage:a,localStorage:b}),true);assert.deepEqual([...a.data.keys()],['noacare_access_confirmed']);assert.deepEqual([...b.data.keys()],['unrelated']);
});
test('Update29: denied storage access does not stop independent cleanup of the other store',()=>{
  const b=fakeStorage([[key,value]]);assert.equal(purgeLegacyAssessmentDrafts({get sessionStorage(){throw Error('denied');},localStorage:b}),false);assert.equal(b.data.size,0);
});
test('Update29: a failed removal is reported and later keys still get removed',()=>{
  const a=fakeStorage([[key,value],[otherKey,value]]);const remove=a.removeItem;a.removeItem=k=>{if(k===key)throw Error('denied');remove(k);};
  assert.equal(purgeLegacyAssessmentDrafts({sessionStorage:a,localStorage:fakeStorage([])}),false);assert.equal(a.data.has(key),true);assert.equal(a.data.has(otherKey),false);
});
test('Update29: app uses memory for every draft read/write and keeps only nonclinical access preference in Web Storage',()=>{
  const app=read('../src/App.jsx');assert.match(app,/const getDraftStorageKey = \(\) => draftKeyForUser\(currentUser\)/);
  assert.equal((app.match(/assessmentDraftMemory\.setItem\(key/g)||[]).length,3);
  assert.equal((app.match(/assessmentDraftMemory\.getItem\(key/g)||[]).length,5);
  assert.match(app,/assessmentDraftMemory\.removeItem\(key\)/);
  for(const match of app.matchAll(/(?:sessionStorage|localStorage)\.(getItem|setItem|removeItem)\(([^\n]*)/g))assert.match(match[2],/^'noacare_(?:access_confirmed|current_user)'/);
});
test('Update29: login/session restoration and confirmed logout wire account activation, clear and legacy cleanup',()=>{
  const app=read('../src/App.jsx');assert.match(app,/assessmentDraftMemory\.activate\(data\.user\)/);assert.match(app,/assessmentDraftMemory\.activate\(user\)/);
  const logout=app.slice(app.indexOf('const handleLogout ='),app.indexOf('// PROFESSIONAL ACCESS CONFIRMATION'));
  assert.match(logout,/assessmentDraftMemory\.clear\(\)/);assert.match(logout,/purgeLegacyAssessmentDrafts\(window\)/);assert.match(logout,/setAssessmentData\(\{ patient: null/);
  assert.ok(logout.indexOf('if (!response.ok)')<logout.indexOf('assessmentDraftMemory.clear()'));
});
test('Update29: persistent user warning distinguishes unsaved memory and server-saved drafts',()=>{
  const frame=read('../src/components/AssessmentFrame.jsx');assert.match(frame,/Unsaved edits are kept only in this open page/);assert.match(frame,/Save each step before refreshing, closing or signing out/);assert.match(frame,/Patient List/);assert.match(frame,/Do not enter real patient data/);
});
