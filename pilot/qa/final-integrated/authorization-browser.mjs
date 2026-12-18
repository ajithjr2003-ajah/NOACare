import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import binary from '@sparticuz/chromium';
const browser = await chromium.launch({ executablePath: await binary.executablePath(), args: binary.args });
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, acceptDownloads: true });
    const errors = [];
    const patient = { id: '7', patient_code: 'SYNTH-7', created_at: '2026-01-01T00:00:00Z', latest_assessment_status: 'completed' };
    let loggedIn = false;
    const corrections = [];
    const reviewedUser = { id: '123', first_name: 'Synthetic', professional_role: 'doctor' };
    await page.addInitScript(() => sessionStorage.setItem('noacare_access_confirmed', 'true'));
    let status = 'unreviewed';
    let version = 4;
    let canDecide = true;
    const events = [];
    const correctionEvents = [];
    let correctionVersion = 4;
    let correctionStatus = 'unreviewed';
    let correctionHead = null;
    let staleCorrectionExport = false;
    let staleCorrectionCreation = true;
    let rejectNextDecision = false;
    let dropNextDecisionResponse = false;
    const assessmentPanel = page.getByRole('region', { name: 'Clinician authorization' });
    const correctionPanel = page.getByRole('region', { name: 'Correction authorization' });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/**', async route => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      const reply = (json, code = 200) => route.fulfill({ status: code, json });
      if (path === '/api/auth/csrf') return reply({ csrfToken: 'synthetic-csrf-fixture' });
      if (path === '/api/auth/session') return loggedIn ? reply({ user: reviewedUser }) : reply({}, 401);
      if (path === '/api/auth/login') {
        assert.equal(req.headers()['x-csrf-token'], 'synthetic-csrf-fixture');
        assert.equal(req.postDataJSON().username, 'fixture-doctor');
        loggedIn = true;
        return reply({ user: reviewedUser, csrfToken: 'synthetic-csrf-fixture' });
      }
      if (path === '/api/auth/logout') {
        assert.equal(req.headers()['x-csrf-token'], 'synthetic-csrf-fixture');
        loggedIn = false;
        return reply({ success: true });
      }
      if (!loggedIn) return reply({}, 401);
      if (path === '/api/patients/7/corrections' && req.method() === 'POST') {
        const body = req.postDataJSON();
        assert.equal(String(body.sourceAssessmentId), '9');
        assert.equal(body.expectedSourceVersion, 4);
        if (staleCorrectionCreation) return reply({ message: 'The source assessment version changed before saving.' }, 409);
        assert.equal(req.headers()['x-csrf-token'], 'synthetic-csrf-fixture');
        corrections.push({ id: '51', reason: body.reason, source_assessment_id: '9', source_assessment_version: 4, correction_data: { details: body.details }, created_at: patient.created_at });
        return reply({ success: true }, 201);
      }
      if (path === '/api/patients/7/corrections/51/authorization') {
        if (req.method() === 'POST') {
          const body = req.postDataJSON();
          assert.equal(body.expectedVersion, 4);
          assert.equal(req.headers()['x-csrf-token'], 'synthetic-csrf-fixture');
          assert.equal(body.rationale, 'Synthetic reviewed correction.');
          assert.equal(body.expectedHeadHash, correctionHead);
          if (rejectNextDecision) {
            rejectNextDecision = false;
            correctionHead = 'f'.repeat(64);
            return reply({ success: false, code: 'AUTHORIZATION_HEAD_CONFLICT', message: 'Refresh the correction history before deciding.' }, 409);
          }
          correctionHead = String(correctionEvents.length + 1).repeat(64);
          correctionStatus = { approve: 'approved', reject: 'rejected', revoke: 'revoked' }[body.decision];
          correctionEvents.push({ sequence: correctionEvents.length + 1, version: correctionVersion,
            decision: body.decision, actorId: '123', rationale: body.rationale, recordedAt: patient.created_at });
          if (dropNextDecisionResponse) {
            dropNextDecisionResponse = false;
            return route.abort('connectionreset');
          }
        }
        return reply({ success: true, authorization: { status: correctionStatus, version: correctionVersion, canDecide: true, headHash: correctionHead,
          allowedDecisions: correctionStatus === 'approved' ? ['revoke'] : ['approve','reject'] }, events: correctionEvents });
      }
      if (path === '/api/patients/7/corrections/51/export') {
        assert.equal(new URL(req.url()).searchParams.get('version'), '4');
        if (staleCorrectionExport) return reply({ message: 'The correction source version changed.' }, 409);
        return reply({ format: 'noacare-signed-snapshot.v1', fixture: true });
      }
      if (path === '/api/patients/assessment/9/export') {
        assert.equal(new URL(req.url()).searchParams.get('version'), '4');
        return reply({ format: 'noacare-signed-snapshot.v1', fixture: true });
      }
      if (path === '/api/patients') return reply({ patients: [patient] });
      if (path === '/api/patients/profile/7') return reply({ patient, corrections, assessments: [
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
    const login = async () => {
      await page.getByPlaceholder('Enter username or email').fill('fixture-doctor');
      await page.getByPlaceholder('Enter your password').fill('synthetic-password');
      await page.getByRole('button', { name: 'Login →' }).click();
    };
    const profile = async () => {
      await page.getByText('Patient List', { exact: true }).first().click();
      await page.getByRole('button', { name: /View Profile/i }).click();
    };
    await page.goto(process.env.NOACARE_BROWSER_FIXTURE_URL || 'http://127.0.0.1:5177/');
    await login();
    await profile();
    const load = assessmentPanel.getByRole('button',{name:'Load authorization history'});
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
    const downloadReady = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export signed snapshot' }).click();
    assert.equal((await downloadReady).suggestedFilename(), 'noacare-assessment-9-v4.json');
    await page.getByRole('button', { name: 'Record Correction / Amendment' }).click();
    await page.getByLabel('Reason for correction', { exact: true }).fill('Synthetic correction');
    await page.getByLabel('Correction details', { exact: true }).fill('Synthetic record only');
    await page.getByRole('button', { name: 'Save Correction' }).click();
    await page.getByRole('status').getByText('The source assessment version changed before saving.').waitFor();
    assert.equal(corrections.length, 0);
    staleCorrectionCreation = false;
    await page.getByRole('button', { name: 'Save Correction' }).click();
    await page.getByText('Amendment #51').waitFor();
    await page.getByText('Details: Synthetic record only', { exact: true }).waitFor();
    await correctionPanel.getByRole('button', { name: 'Load authorization history' }).click();
    for (const [decision, resulting] of [['approve','approved'],['revoke','revoked'],['reject','rejected']]) {
      await correctionPanel.getByLabel('Decision', { exact: true }).selectOption(decision);
      await correctionPanel.getByLabel('Clinical rationale', { exact: true }).fill('Synthetic reviewed correction.');
      await correctionPanel.getByRole('button', { name: 'Record clinician decision' }).click();
      await correctionPanel.getByText('Authorization status: ' + resulting, { exact: true }).waitFor();
    }
    assert.equal(await correctionPanel.getByRole('listitem').count(), 3);
    const correctionDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export signed correction' }).click();
    assert.equal((await correctionDownload).suggestedFilename(), 'noacare-correction-51-source-v4.json');
    staleCorrectionExport = true;
    await page.getByRole('button', { name: 'Export signed correction' }).click();
    await page.getByRole('alert').getByText('The correction source version changed.').waitFor();
    staleCorrectionExport = false;
    await assessmentPanel.getByRole('button', { name: 'Load authorization history' }).click();
    await assessmentPanel.getByText('Authorization status: rejected', { exact: true }).waitFor();
    assert.equal(await assessmentPanel.getByRole('listitem').count(), 3);
    correctionVersion = 5;
    await correctionPanel.getByRole('button', { name: 'Refresh authorization history' }).click();
    await correctionPanel.getByText(/saved assessment version changed/).waitFor();
    assert.equal(await correctionPanel.getByRole('button', { name: 'Record clinician decision' }).count(), 0);
    correctionVersion = 4;
    await correctionPanel.getByRole('button', { name: 'Refresh authorization history' }).click();
    await correctionPanel.getByLabel('Decision', { exact: true }).selectOption('approve');
    await correctionPanel.getByLabel('Clinical rationale', { exact: true }).fill('Synthetic reviewed correction.');
    rejectNextDecision = true;
    await correctionPanel.getByRole('button', { name: 'Record clinician decision' }).click();
    await correctionPanel.getByRole('alert').getByText('Refresh the correction history before deciding.').waitFor();
    assert.equal(correctionEvents.length, 3);
    await correctionPanel.getByRole('button', { name: 'Load authorization history' }).click();
    await correctionPanel.getByLabel('Decision', { exact: true }).selectOption('approve');
    await correctionPanel.getByLabel('Clinical rationale', { exact: true }).fill('Synthetic reviewed correction.');
    dropNextDecisionResponse = true;
    await correctionPanel.getByRole('button', { name: 'Record clinician decision' }).click();
    await correctionPanel.getByRole('alert').getByText(/Load authorization history before retrying/).waitFor();
    assert.equal(await correctionPanel.getByRole('button', { name: 'Record clinician decision' }).count(), 0);
    assert.equal(correctionEvents.length, 4);
    await page.reload();
    await profile();
    await page.getByText('Amendment #51').waitFor();
    await page.getByText('Details: Synthetic record only', { exact: true }).waitFor();
    await correctionPanel.getByRole('button', { name: 'Load authorization history' }).click();
    await correctionPanel.getByText('Authorization status: approved', { exact: true }).waitFor();
    await assessmentPanel.getByRole('button', { name: 'Load authorization history' }).click();
    await assessmentPanel.getByText('Authorization status: rejected', { exact: true }).waitFor();
    canDecide=false;
    await assessmentPanel.getByRole('button',{name:'Refresh authorization history'}).click();
    await assessmentPanel.getByRole('button',{name:'Record clinician decision'}).waitFor({state:'hidden'});
    version=5;
    await assessmentPanel.getByRole('button',{name:'Refresh authorization history'}).click();
    await page.getByText(/saved assessment version changed/).waitFor();
    await page.locator('.profile-button').click();
    await page.getByRole('button', { name: 'Logout' }).click();
    await page.getByPlaceholder('Enter username or email').waitFor();
    assert.equal(loggedIn, false);
    await login();
    await profile();
    await page.getByText('Amendment #51').waitFor();
    await page.getByText('Details: Synthetic record only', { exact: true }).waitFor();
    assert.deepEqual(errors,[]);
    console.log(`PASS ${width}px app fixture: login, profile, separate assessment and correction decisions, stale correction version, versioned assessment and correction exports, lost decision response recovery, refresh, logout and re-login`);
    await page.close();
  }
} finally { await browser.close(); }
