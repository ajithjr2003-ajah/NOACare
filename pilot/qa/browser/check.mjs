import { chromium } from 'playwright-core';
import chromiumBinary from '@sparticuz/chromium';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: await chromiumBinary.executablePath(), args: chromiumBinary.args, headless: true });
try {
  for (const width of [320, 390, 768, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto('http://127.0.0.1:5177/.pilot-fixture.html');
    await page.locator('[name=liverStatus]').waitFor();
    assert.equal(await page.locator('[name=liverStatus]').inputValue(), 'Unknown');
    assert.match(await page.locator('.patient-workspace').innerText(), /CrCl: Not available/);
    await page.locator('[name=sex][value=male]').check();
    assert.match(await page.locator('.patient-workspace').innerText(), /CrCl: 50.0 mL\/min/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Patient page overflow at ${width}px`);
    await page.goto('http://127.0.0.1:5177/.pilot-fixture.html?labs');
    await page.locator('[name=serumCreatinine]').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Labs page overflow at ${width}px`);
    await page.locator('.lv-next-button').click();
    assert.equal(await page.evaluate(() => window.result.crcl), 50.01);
    assert.deepEqual(errors, []);
    console.log(`PASS Chromium ${width}px patient and lab screens, no horizontal overflow, no JS exception, missing-sex handling, full-precision submission`);
    await page.close();
  }
} finally {
  await browser.close();
}
