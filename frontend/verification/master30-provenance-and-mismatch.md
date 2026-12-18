# Master-30 Provenance and Unresolved Mismatch Record

## 1. Provenance

- Historical lock file preserved untouched: `frontend/verification/master30/engine-source-lock.json` (`schemaVersion: 1`, `59` locked entries) paired with `frontend/verification/master30/README.md`.
- Repository baseline: both files were committed unchanged at the repository's initial commit (`6851fe5 Initial commit`) as the frozen Update 30 synthetic clinical-review handoff (`NOT_AUTHORIZED` / `NOT_ESTABLISHED`).
- Blinded intake validator: `frontend/scripts/unified-review-intake.mjs` (`verifySourceLock`) and `frontend/tests/update30-unified-review.test.mjs` require byte-exact SHA-256 equality for every entry in `verification/master30/engine-source-lock.json` before permitting any Master-30 intake comparison.

## 2. Unresolved Mismatch Root Cause (Untouched by Design)

On commit `0b30ab6` (Windows workspace `E:\NOACare`), `npm test` in `frontend/` reports `3013` passing tests and `1` failure (`tests/update30-unified-review.test.mjs`), halting on the first lock entry (`package-lock.json`):

```text
Frozen review source differs from Master 30 lock: package-lock.json
```

Inspection across git history (`6851fe5` -> `381da00` -> `origin/main` (`e7aa4cb`) -> `0b30ab6`) confirms **22 of the 59** Master-30 lock entries differ on disk today, while **37 of 59** match exact disk SHA-256 digests:

- **18 pre-existing drifted files** were already altered before `0b30ab6` (verified identical LF-normalized content to `origin/main` commit `e7aa4cb`):
  - `package.json` and `package-lock.json` were modified in commit `381da00` (`@18`), bumping `@vitejs/plugin-react` (`^6.1.2` -> `^6.3.1`) and `vite` (`^8.3.6` -> `^8.4.4`).
  - `src/App.jsx` was modified between `6851fe5` and `origin/main` (`e7aa4cb`).
  - 15 other frontend clinical/UI files in `master30/engine-source-lock.json` already differed from their Master-30 SHA-256 digests at `6851fe5` / `origin/main`.
- **4 files intentionally updated in commit `0b30ab6`** to integrate the Clinical Rule Adapter, Clinical Continuity Engine, and Regimen Reconciliation Engine:
  - `src/components/AssessmentReviewResult.jsx`
  - `src/components/MedicationDetails.jsx`
  - `src/components/medicationInteractionChecker.js`
  - `src/components/noacClinicalRuleAdapter.js`
- **Line-ending note:** `src/components/childPughCalculator.mjs` matches its Master-30 digest on Windows disk checkout (CRLF) while the raw LF git blob differs.

In accordance with `verification/master30/README.md` ("If the frozen source changes, issue a new reviewed release"), `verification/master30/engine-source-lock.json` and `verifySourceLock` are preserved unmodified, and an independent candidate manifest for commit `0b30ab6` is provided at `frontend/verification/candidate-0b30ab6/candidate-manifest.json`.

## 3. Exact Master-30 Mismatch Inventory (`22 / 59` Disk Entries)

### A. Pre-existing Drift Already Present on `origin/main` (`18` files)

| File | Master-30 Expected SHA-256 | Current Disk SHA-256 (`origin/main` / `0b30ab6`) |
| --- | --- | --- |
| `package-lock.json` | `1d5503ad4acd6f5b39da218a752296423030e2ee15e859e32cb212369aee822d` | `8f0f3c199088fd31384671aa48ed96b961f8147a80d556017e59728b07401994` |
| `package.json` | `cda932fae9a22761222cc5298ce37d0e2849e88b4efeb1c5d4b0fb336daa9413` | `f6475588b302310b3179359d83b16e3f5827e6bed476dd7888b123e3bc8b88af` |
| `src/App.jsx` | `2b192951cdccc72a82361b208594d63b3405809e454722f19d8c3f84aa866045` | `3951dc1d38c3d5681c326fbb0663641afce7d0c0ba1530912c4ee1813fc50b3b` |
| `src/Dashboard.jsx` | `b3ca14310bd1ae32645f526c7503f925bbf82a96805f50adeb56cf4ec9099945` | `9b1a16c7f09a2b82fe047fbc40ace674e232561c8365cf711701f4a10d596d1e` |
| `src/clinicalRules/apixabanRules.js` | `d7aafd8989de1c8204eca71d4b5f54a5f60b8ba87493e3abff2fbfaa7841031c` | `da3be9cf0af12a2633f5dc6ed739cb01c15d6b3922d3b5005ac9216e60ab0170` |
| `src/components/AssessmentFrame.jsx` | `1672e9c8c2504696cd750d3108bec08669111919fadb59624df4376bd957b992` | `5a068884368b5b94608f26161c666a7df5152348a9feda2f8997817652eec9d6` |
| `src/components/ClinicalInfo.jsx` | `3e53ed5da272882ef3d6aa34bea47716b65f4d06260a80833944492d7566fbbc` | `9aeb9a99d5cd1c414816ec6645f84f91e61377e1eae8c26bdd0ff06c4545e7a7` |
| `src/components/IndiaProductEvidencePanel.jsx` | `25fe8f7bfe5914112be3854a8054dc6d8b8b2bfb1c09967e11c07fed82030b85` | `0159b820db8b2b6cacbc649c652b3104739ae932318f65a7e6457225bb6daacf` |
| `src/components/anticoagulantSwitchRules.js` | `49e65602e0bdd8632b722d1baba84e781eb7cdb82f294affc0654ca6c194e9ff` | `55c06f8e11b07fc17345bb1687cb9a9c1247a0e2dc00382e2695309979bc7199` |
| `src/components/indiaProductEvidence.js` | `fb16052e41564f3221bf737ff4f8ba7d952738add765599e90fc11952e97676c` | `2d6531b00877454e3209e2cb2ffb009a3c95536e878717a19f40fe8155fb572b` |
| `src/components/integratedSwitchingReview.js` | `48100e854dd6d7d309ae05c40ee33ef9e0efacdf0e4605acb716d2ba29d32688` | `3585aae2c2b592196cc8f26a4b42b03859ef76e2fc44c7c80c94b074d9423e52` |
| `src/components/noacDoseCandidateEngine.js` | `424630c73957fdb55d7fe824f7ef80094dedc544eb43f1f05a4a1bda4fe27928` | `d2a6c7ceddbb240c778e102e4ea59a570ee26f41a6184053cd7c97d8924dc589` |
| `src/components/reviewInputBinding.mjs` | `7dc7d21fbb6555380400c4e0d6db18c8e9caaf45c597bcfa4a5c7efc5bf82dea` | `14a87dca9e980529d0733e232f010be17f5f8236e492ab580d5ea4ffe9be2ff0` |
| `src/components/switchingLabelCriteria.js` | `798f094eea9fb7d00005ef9e3075b5c6ee8a6f844716f39350502dd1ee95f593` | `7c27511ed1fe63107ed2c07d34c4dde4534f9d1570377cb6a6508733c1d1f67e` |
| `src/components/switchingSourceProfileGate.js` | `a3462ff583c6774484b81f15ee64dca0c0b6ba2bc6a3631c7ba8c43088ccddb8` | `7cf20d4e56da731a298914a681a33f3b2658c78aab54c94d642085feb0c21cac` |
| `src/components/warfarinToNoacPlanReview.js` | `c523e886ecbf26962bc14939f0ea3c414de075774bf3e69f9bff6b64ed87cb71` | `a7dbd70978a16b77d7211a4b19c57a49bbe998f770f1a499ff76702cf1e2466b` |
| `src/main.jsx` | `4b4b864dbe45253425d0c925337180ec07e204295179f80f59551216f466f618` | `079eb493aaae3cb5caece9577367fa89ad24158defe73f5331a2f890fb742326` |
| `src/utils/apiClient.js` | `bdd0212010b0ea11566850d6b6b6ef52d2ce9dd5022735f760c2d78b854ff56c` | `0dbe5bb86dc59c54509004acf90aaddefe1c41268d922bcfbafd2c0b0e955146` |

### B. Updated in Commit `0b30ab6` for Clinical Engine Integration (`4` files)

| File | Master-30 Expected SHA-256 | Current Disk SHA-256 (`0b30ab6`) |
| --- | --- | --- |
| `src/components/AssessmentReviewResult.jsx` | `93838e2fced21c4d765a2b3e8ad39f9c612512caec5bdca06778bcc0f3f872d6` | `dc609fcd85a3eb7abe8798cd7cd4f606b28505fd1a83986f78a7347a54101d0d` |
| `src/components/MedicationDetails.jsx` | `53448bc34108087fc3299f12f672cba80ff1cf97f1b0706fd31f361b3f8d3329` | `faa3ff3ee0d5e7db10e209c79632c3be68cb4756154efca165d8641bb6271575` |
| `src/components/medicationInteractionChecker.js` | `e76f0cf3b60f7830c4cd25ee98fb52d8330af1b462bbcc3a2a8557315b42f621` | `dc36ad0acfc3204bf89ae2ac2ddde30ff8a951cfaf1048d2c93530630a71752d` |
| `src/components/noacClinicalRuleAdapter.js` | `5634405a8e61cc580e0ff3286bb9dd9ffb88eb0a955f5af38016f51a1a3d4649` | `de7d6ee8792501046835be86c3e80ffd7e97de12b3f71818fbdd33416fa71af9` |
