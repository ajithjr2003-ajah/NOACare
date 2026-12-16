# Local verification performed while assembling this update

- Rivaroxaban India provenance regression: PASS.
- 24 of 25 discovered `.mjs` test files passed when run in the isolated package.
- One integration test (`test-noacClinicalRuleAdapter.mjs`) could not execute in this isolated environment because the package dependency `vite` was not installed in the extraction environment (`ERR_MODULE_NOT_FOUND`). This is an environment/dependency limitation, not a test assertion failure.
- The user's previous local run reported 25/25 test files passing and a successful Vite production build before this source-provenance-only patch.
- A fresh Vite build was not run on this modified package because dependencies were not installed in the isolated environment.

After applying the patch in the user's local project (where `npm install` has already been completed), rerun:
```powershell
cd E:\NOACare\frontend
node .\src\components\test-rivaroxabanIndiaSourceGuard.mjs
npm run build
```
Then rerun the full 25-file test loop.
