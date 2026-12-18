import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import chromiumBinary from '@sparticuz/chromium';

const browser = await chromium.launch({
  executablePath: await chromiumBinary.executablePath(), args: chromiumBinary.args, headless: true
});
try {
  for (const width of [390, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:5177/.pilot-fixture.html');
    const confirmation = page.getByRole('checkbox', { name: /I verified the exact Pfizer India Eliquis pack/ });
    await confirmation.waitFor();
    assert.equal(await confirmation.isChecked(), false);
    await confirmation.check();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate?.dose === '5 mg', { timeout: 8000 });
    await page.locator('#md-apixaban-profile').selectOption('APIGY_PI');
    assert.equal(await confirmation.count(), 0);
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate === null);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(`PASS Chromium ${width}px India product confirmation, candidate payload, profile change and viewport overflow`);
    await page.close();
  }
} finally {
  await browser.close();
}
