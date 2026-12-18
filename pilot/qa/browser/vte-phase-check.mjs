import { chromium } from 'playwright-core';
import chromiumBinary from '@sparticuz/chromium';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: await chromiumBinary.executablePath(), args: chromiumBinary.args, headless: true });
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.goto('http://127.0.0.1:5177/.pilot-fixture.html?vte-phase');
    await page.locator('#ci-treatmentPhase').selectOption('TREATMENT');
    await page.locator('#ci-apixabanTreatmentDay').fill('7');
    await page.locator('#ci-rivaroxabanTreatmentDay').fill('22');
    await page.locator('.ci-next-button').click();
    const active = await page.evaluate(() => window.result);
    assert.equal(active.indication, 'DVT');
    assert.equal(active.treatmentPhase, 'TREATMENT');
    assert.equal(active.apixabanTreatmentDay, '7');
    assert.equal(active.rivaroxabanTreatmentDay, '22');
    assert.equal(active.completedTreatmentMonths, '');

    await page.locator('#ci-treatmentPhase').selectOption('EXTENDED');
    assert.equal(await page.locator('#ci-apixabanTreatmentDay').count(), 0);
    await page.locator('#ci-completedTreatmentMonths').fill('6');
    await page.locator('#ci-extendedVteRecurrenceRisk').selectOption('NOT_HIGH');
    await page.locator('.ci-next-button').click();
    const extended = await page.evaluate(() => window.result);
    assert.equal(extended.treatmentPhase, 'EXTENDED');
    assert.equal(extended.completedTreatmentMonths, '6');
    assert.equal(extended.extendedVteRecurrenceRisk, 'NOT_HIGH');
    assert.equal(extended.apixabanTreatmentDay, '');
    assert.equal(extended.rivaroxabanTreatmentDay, '');
    console.log(`PASS Chromium ${width}px active and extended VTE form payloads`);
    await page.close();
  }
} finally {
  await browser.close();
}
