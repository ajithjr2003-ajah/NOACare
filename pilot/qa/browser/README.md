# Reproduce Chromium component verification

The fixture mounts the patient, labs, and clinical assessment components with synthetic patients. It avoids the database and test credentials.

1. In a disposable checkout, copy `fixture.html` and `fixture.jsx` to the frontend directory as `.pilot-fixture.html` and `.pilot-fixture.jsx`.
2. In the frontend, with dependencies installed, run `npm run dev -- --host 127.0.0.1 --port 5177 --strictPort`.
3. In a separate Linux temporary directory copy `check.mjs` and `vte-phase-check.mjs`, install `@sparticuz/chromium` and `playwright-core` there with `npm install --no-save @sparticuz/chromium@158.0.1 playwright-core@1.66.0`, and run `node check.mjs` and `node vte-phase-check.mjs`. See the recorded versions in the QA report.
4. Remove the two temporary fixture files from the frontend before packaging.

For the advanced India product checks, copy `india-product-fixture.jsx` as `.pilot-fixture.jsx` instead of the original fixture and run `india-product-check.mjs` from the temporary directory after installing test dependencies. The test uses a synthetic draft and verifies the confirmation gate, candidate payload, product change and viewport at 390, 768 and 1440 CSS pixels.
