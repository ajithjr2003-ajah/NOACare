import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL(p, import.meta.url),'utf8');
const app=read('../App.jsx'), dashboard=read('../Dashboard.jsx'), style=read('./pilot94-ui.css');
test('dashboard assessment route links to authenticated existing workflow, not placeholder',()=>{
 const view=dashboard.slice(dashboard.indexOf('{/* NOAC ASSESSMENT MODULE'),dashboard.indexOf('{PILOT_MODE && activePage === \'Super Admin\''));
 assert.match(view,/onResumeAssessment\(patient\)/);assert.match(view,/openPatientProfile\(patient.id\)/);assert.match(view,/onClick=\{startNewAssessment\}/);assert.doesNotMatch(view,/next development stage|setNoacAssessmentStage/);assert.match(view,/filteredPatients.map/);
});
test('all dashboard reference modules retained and switching resolves explicit JSX',()=>{
 for(const name of ['GeneralDdiChecker','BleedingRiskChecker','SwitchingReference','GuidelinesPage','ReportsPage','SettingsPage','PilotAdminPage']) assert.ok(dashboard.includes('<'+name));
 assert.match(dashboard,/import SwitchingReference from '\.\/components\/SwitchingReference\.jsx'/);assert.match(dashboard,/PILOT_MODE && activePage === 'Super Admin' && isAdministrator/);
});
test('pilot registration feedback and open enrollment gate remain consistent',()=>{
 assert.match(app,/Account created\. Sign in with your restricted workspace access/);assert.match(app,/disabled=\{loading \|\| \(PILOT_MODE && \(!pilotInfo\?\.enabled \|\| !pilotInfo\?\.registrationOpen\)\)\}/);assert.match(app,/pilotInfo\.wards\?\.includes\(register\.pilotWard\)/);
});
test('registration input labels have matching IDs',()=>{
 for(const field of ['fullName','email','username','professionRole','hospital','registrationNumber','country','password','confirmPassword']){assert.ok(app.includes('htmlFor="nc94-reg-'+field+'"'));assert.ok(app.includes('id="nc94-reg-'+field+'"'));}
});
test('pilot presentation is scoped and keeps safety text visible',()=>{
 assert.match(app,/import '\.\/ui\/pilot94-ui.css'/);assert.match(style,/\.nc94-pilot-safety/);assert.match(style,/:focus-visible/);assert.doesNotMatch(style,/display\s*:\s*none|visibility\s*:\s*hidden|pointer-events\s*:\s*none/);
});
