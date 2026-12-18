import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import binary from '@sparticuz/chromium';
const browser = await chromium.launch({ executablePath: await binary.executablePath(), args: binary.args });
try {
  for (const width of [390, 1440]) for (const region of ['USA', 'EU', 'INDIA']) {
    const page = await browser.newPage({ viewport: { width, height: 920 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:5177/.pilot-fixture.html?region=' + region);
    if (region === 'INDIA') await page.getByRole('checkbox', { name: /verified the exact Pfizer India Eliquis pack/ }).check();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate === null);
    const confirmation = page.getByRole('checkbox', { name: /verified the exact regional Eliquis label/ });
    await confirmation.check();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate?.dose === '2.5 mg');
    await confirmation.uncheck();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate === null);
    assert.deepEqual(errors, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log(`PASS ${region} ${width}px attestation, displayed candidate and safety hold`);
    await page.close();
  }
} finally { await browser.close(); }
