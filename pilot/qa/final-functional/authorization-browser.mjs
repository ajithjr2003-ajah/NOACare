import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import binary from '@sparticuz/chromium';
const browser = await chromium.launch({ executablePath: await binary.executablePath(), args: binary.args });
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    const patient = { id: '7', patient_code: 'SYNTH-7', created_at: '2026-01-01T00:00:00Z', latest_assessment_status: 'completed' };
    let status = 'unreviewed';
    let version = 4;
    let canDecide = true;
    const events = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/**', async route => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      const reply = (json, code = 200) => route.fulfill({ status: code, json });
      if (path === '/api/patients') return reply({ patients: [patient] });
      if (path === '/api/patients/profile/7') return reply({ patient, corrections: [], assessments: [
        { id: '9', version: 4, status: 'completed', current_step: 5, patient_data: {}, updated_at: patient.created_at },
        { id: '10', version: 1, status: 'draft', current_step: 1, patient_data: {}, updated_at: patient.created_at }
      ] });
      if (path === '/api/patients/assessment/9/authorization') {
        if (req.method() === 'POST') {
          assert.equal(req.headers()['x-csrf-token'], 'synthetic-csrf-fixture');
          const body = req.postDataJSON();
          assert.equal(body.expectedVersion, 4);
          assert.ok(['approve','revoke','reject'].includes(body.decision));
          assert.equal(body.rationale, 'Synthetic reviewed clinical record.');
          status = { approve: 'approved', reject: 'rejected', revoke: 'revoked' }[body.decision];
          events.push({ sequence: events.length + 1, actorId: '123', version, decision: body.decision,
            rationale: body.rationale, recordedAt: '2026-01-01T00:00:00.000Z' });
        }
        return reply({ success: true, authorization: { status, version, canDecide,
          allowedDecisions: status === 'approved' ? ['revoke'] : ['approve','reject'] }, events });
      }
      return reply({ allowed: false },403);
    });
    await page.goto('http://127.0.0.1:5177/.pilot-fixture.html');
    await page.getByText('Patient List',{exact:true}).first().click();
    await page.getByRole('button',{name:/View Profile/i}).click();
    const load = page.getByRole('button',{name:'Load authorization history'});
    await load.waitFor();
    assert.equal(await load.count(),1);
    await load.click();
    for (const [decision, resulting] of [['approve','approved'],['revoke','revoked'],['reject','rejected']]) {
      await page.getByLabel('Decision',{exact:true}).selectOption(decision);
      await page.getByLabel('Clinical rationale',{exact:true}).fill('Synthetic reviewed clinical record.');
      await page.getByRole('button',{name:'Record clinician decision'}).click();
      await page.getByText('Authorization status: '+resulting,{exact:true}).waitFor();
    }
    assert.equal(await page.getByRole('list',{name:'Recorded clinician decisions'}).getByRole('listitem').count(),3);
    canDecide=false;
    await page.getByRole('button',{name:'Refresh authorization history'}).click();
    await page.getByRole('button',{name:'Record clinician decision'}).waitFor({state:'hidden'});
    version=5;
    await page.getByRole('button',{name:'Refresh authorization history'}).click();
    await page.getByText(/saved assessment version changed/).waitFor();
    assert.deepEqual(errors,[]);
    console.log(`PASS ${width}px authorization fixture: owner view, approval, revocation, rejection, history, read-only, stale version`);
    await page.close();
  }
} finally { await browser.close(); }
