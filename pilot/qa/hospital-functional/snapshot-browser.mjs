import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import binary from '@sparticuz/chromium';

const browser = await chromium.launch({ executablePath: await binary.executablePath(), args: binary.args });
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, acceptDownloads: true });
    const errors = [];
    const patient = { id: '7', patient_code: 'SYNTH-7', created_at: '2026-01-01T00:00:00Z', latest_assessment_status: 'completed' };
    let stale = false;
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      const reply = (json, status = 200) => route.fulfill({ status, json });
      if (url.pathname === '/api/patients') return reply({ patients: [patient] });
      if (url.pathname === '/api/patients/profile/7') return reply({ patient, corrections: [], assessments: [
        { id: '9', version: 4, status: 'completed', current_step: 5, patient_data: {}, updated_at: patient.created_at },
        { id: '10', version: 1, status: 'draft', current_step: 1, patient_data: {}, updated_at: patient.created_at }
      ] });
      if (url.pathname === '/api/patients/assessment/9/export') {
        assert.equal(url.searchParams.get('version'), '4');
        return stale ? reply({ message: 'Refresh and select a completed assessment at its saved version.' }, 409)
          : reply({ format: 'noacare-signed-snapshot.v1', fixture: true });
      }
      return reply({ allowed: false }, 403);
    });
    await page.goto('http://127.0.0.1:5177/.pilot-fixture.html');
    await page.getByText('Patient List',{exact:true}).first().click();
    await page.getByRole('button',{ name:/View Profile/i }).click();
    const button = page.getByRole('button',{name:'Export signed snapshot'});
    await button.waitFor();
    assert.equal(await button.count(),1);
    const event = page.waitForEvent('download');
    await button.click();
    const download = await event;
    assert.equal(download.suggestedFilename(),'noacare-assessment-9-v4.json');
    stale=true;
    await button.click();
    await page.getByRole('alert').filter({hasText:'Refresh and select a completed assessment at its saved version.'}).waitFor();
    assert.deepEqual(errors,[]);
    console.log(`PASS ${width}px fixture: profile, completed-only versioned download, stale version feedback`);
    await page.close();
  }
} finally {
  await browser.close();
}
