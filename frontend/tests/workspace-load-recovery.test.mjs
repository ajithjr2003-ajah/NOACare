import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workspaceRecoveryState } from '../src/ui/workspaceRecovery.mjs';
const source = path => readFileSync(new URL(path,import.meta.url),'utf8');

test('dashboard failure offers a manual reload and no draft control',()=>{
 const s=workspaceRecoveryState({assessment:false,needsSave:true,canRetrySave:true,draftStatus:'not for dashboard'});
 assert.equal(s.canReload,true);assert.equal(s.canRetrySave,false);assert.equal(s.status,'');
 assert.equal(s.reloadLabel,'Reload workspace');
});
test('unsaved assessment provides save retry and explicit possible data-loss warning',()=>{
 const s=workspaceRecoveryState({assessment:true,needsSave:true,canRetrySave:true,draftStatus:'Offline'});
 assert.equal(s.canRetrySave,true);assert.equal(s.canReload,true);assert.equal(s.status,'Offline');
 assert.match(s.reloadLabel,/unsaved edits may be lost/);assert.match(s.note,/server confirmation/);
});
test('a pending save disables reload and duplicate save',()=>{
 const s=workspaceRecoveryState({assessment:true,needsSave:true,saving:true,canRetrySave:true});
 assert.equal(s.canReload,false);assert.equal(s.canRetrySave,false);
});
test('unregistered or conflicting draft cannot trigger recovery save',()=>{
 const s=workspaceRecoveryState({assessment:true,needsSave:true,canRetrySave:false});
 assert.equal(s.canRetrySave,false);assert.match(s.note,/Unsaved changes/);
});
test('saved status does not imply clinical clearance or recovery of unsaved data',()=>{
 const s=workspaceRecoveryState({assessment:true,needsSave:false,canRetrySave:true,draftStatus:'Draft saved to server'});
 assert.equal(s.canRetrySave,false);assert.match(s.note,/only information that was successfully saved/);
 assert.match(s.note,/before relying on any result/);
});
test('literal flags required for recovery controls and status must be text',()=>{
 const s=workspaceRecoveryState({assessment:true,needsSave:'true',saving:'true',canRetrySave:true,draftStatus:17});
 assert.equal(s.canRetrySave,false);assert.equal(s.status,'');
});
test('all six lazy workspace routes use a boundary inside App; existing autosave control retained',()=>{
 const s=source('../src/App.jsx');
 assert.equal((s.match(/<WorkspaceLoadBoundary key=/g)||[]).length,6);
 assert.equal((s.match(/<\/WorkspaceLoadBoundary>/g)||[]).length,6);
 assert.equal((s.match(/onRetrySave=\{\(\) => setAutoRetry\(n => n \+ 1\)\}/g)||[]).length,6);
 assert.match(s,/window.addEventListener\('beforeunload', warn\)/);
 assert.match(s,/selectedRegulatoryRegion === committedRegion && !autoState.startsWith\('Conflict'\)/);
});
test('boundary catches failures without executing reload or save automatically and without new persistence',()=>{
 const s=source('../src/ui/WorkspaceLoadBoundary.jsx');
 assert.match(s,/static getDerivedStateFromError\(\)/);
 assert.match(s,/return \{ failed: true \}/);
 assert.match(s,/onClick=\{\(\)=>window.location.reload\(\)\}/);
 assert.match(s,/onClick=\{this.props.onRetrySave\}/);
 assert.equal((s.match(/window.location.reload\(/g)||[]).length,1);
 assert.doesNotMatch(s,/localStorage|sessionStorage|fetch\(|setTimeout\(|error\.message|error\.stack/);
 assert.match(s,/No clinical result is confirmed/);
});
