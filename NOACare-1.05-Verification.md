# NOACare 1.05 pre-deployment verification

20 December 2026 · Local release candidate · No deployment or clinical authorization

This report supersedes the regression status in the 1.04 notes. The complete project retains the original evidence, migrations, prior notes and manifests. The runtime clinical engine, unit conversion functions, clinical validation, evidence files, database schema and dependency locks are unchanged from 1.04. No Git push, production data access, remote branch, account registration or live deployment occurred.

## What changed

- Reopening a saved editing buffer keeps the step marked for validation without writing it again. Only unacknowledged edits trigger the leave warning. Recovery and discard now distinguish local conflicts from server changes. Manual version conflicts block later writes until reload.
- Older stored centimetre and kilogram measurements appear in the patient form when raw display fields are absent. Existing unit-bearing entries keep their own units.
- Reports favour the patient code recorded at assessment time, direct readers to subsequent corrections and ignore late responses after profile navigation. The A4 layout is more compact. Reports remain unsigned browser printouts. The signed snapshot is separate.
- Saved administrator navigation starts at Home pending fresh permission checks. The regression checks now exercise the actual Settings reauthentication and OTP flow and the login fixture models session expiry and navigation key issuance.
- Historical source verification uses pinned, compressed copies of the original bytes so a ZIP can be checked without a Git repository. No historical lock or verifier was overwritten. No new test files were added.

## Local results

| Check | Observed result |
| --- | --- |
| Frontend Node suite | 3,084 passed, zero failed or skipped |
| Backend Node suite | 620 passed, zero failed or skipped |
| Static analysis and production bundle | ESLint with zero warnings passed. Vite built the default configuration. |
| Historical checks | Master 30 and Stages 3 through 7 and the Settings and Units manifest matched their respective original bytes. Stages 3 through 6 also passed against local Git commit history. |
| Session | Browser login, HTTP-only cookie, session restore, protected API, missing CSRF denial, other-owner and archived patient denial, keyboard menu dismissal, logout and old session rejection passed. |
| Server | Liveness, readiness, authenticated database check and permitted and denied local origins behaved as expected. |
| Autosave | Debounce, no change to submitted data, unchanged version after reload, offline request interruption and retry, stale editor recovery, simultaneous write conflict, invalid step, wrong region, completed record and ownership protection passed. A concurrent pair produced HTTP 200 and 409. |
| Step handling | Browser Next saved the first step. Authenticated API calls saved steps 2 through 4. Each submission cleared its own buffer. A pending edit blocked completion. Discard retained validated fields. |
| Completion | An incomplete review was rejected. A separate current India review fixture completed, updated the dashboard and generated the matching version 2 report. Duplicate completion was refused. |
| PDF | Chromium printed two reports to memory, 12 and 16 A4 pages. Text extraction checked patient, assessment, version and review content. No blank pages or horizontal text overflow were detected. A simulated stale response was refused. Draft export was unavailable. |
| Analytics | Filters for 30, 90 and 365 days returned 2, 3 and 4 assessments in the fixture data. Status, month, drug, indication and alert totals reconciled. A failed refresh recovered, another user's records and archived patients were excluded, and an invalid period was rejected. |

## Scope and reproducibility

Node 24.24.0, installed project dependencies, headless Chromium, the Express server and disposable local PostgreSQL were used. An isolated fixture view supplied existing test identities and a token-version table enabled session revocation. Only the required schema subset and existing fixture data were loaded. The tests used real local password verification, cookies, middleware and database queries. No patient data or generated PDFs are packaged. No new test accounts or hosted database branches were created.

The interactive checks were run in memory. The Node suites do not replay the browser checks. To rerun the packaged regression suites, extract the entire NOACare folder and install each package with npm ci using the supplied lockfiles in an isolated environment. Run these commands from the project root with no production credentials.

```sh
cd frontend
node --test --test-concurrency=4
npm run lint
npm run build
cd ../backend
node --test --test-concurrency=4 ./tests/*.test.cjs
```

NOACare-1.05-Source-Manifest.json covers 917 frontend and backend files. It records the supplied 1.04 ZIP hash and the exact paths changed in 1.05. The historical checks verify the archived bytes independently. Standalone historical verification of today's source still reports expected differences. The two engine and unit files that differ from Stage 7 already matched the later Settings and Units release in 1.04 and remain byte-identical to that release. The current regression also requires all 60 unaffected predecessor files to match that later manifest. This is an integrity comparison, not a signature or clinical approval.

## Remaining production checks

Use an authorized non-production environment to verify the actual frontend and backend origins, HTTPS cookies, production proxy policy, complete database migrations, professional account lifecycle and email delivery. Exercise the full workflow with approved test data, check the reports visually in supported browsers and review the clinical release status separately. Local success does not grant permission for clinical use.

No new database migration is required for 1.05 relative to 1.04. Keep the frontend and backend compatible. Before rolling back to a version older than 1.04, resolve outstanding workspace buffers using the current application and retain patient history.
