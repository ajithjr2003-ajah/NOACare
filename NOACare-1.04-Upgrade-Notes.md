# NOACare 1.04 workspace upgrade

Baseline: NOACare 1.03 supplied by the owner. Original source archive SHA-256:
`21562492aba462ff0553a3736d84addfb018f5006e9222a273529667b19ede60`.

## Upgrades

- Automatic draft saving: after a patient is registered and its prescribing region is committed, changed steps 1–4 save an isolated editing buffer after an approximately 1.8 second pause. The owner-scoped PostgreSQL PATCH uses the same assessment version and active account checks. The buffer does not change clinical inputs or advance the workflow. Next remains the validated step save and clears the buffer atomically. Completion rejects an unsubmitted buffer. Restore uses the server's latest version. A conflict blocks further automatic writes. The user can retry a connection failure, reload a conflicted draft, discard an edit explicitly, or leave for the dashboard after acknowledging unsaved changes. An identified draft keeps at most one pending editing step to avoid overwriting it during backward navigation.
- The completed-patient report is opened from Patient List > Patient Profile > Assessment History > Open patient PDF report. The app re-fetches the exact completed version with existing authentication and ownership checks. It shows the existing clinically guarded review presentation, identity, report version, completion date and responsible account, and is formatted for A4 printing. Choose Save as PDF in the browser's print dialog. The printed report is unsigned. The existing signed snapshot remains available independently.
- Shared loading and notice components are integrated into assessment saves, navigation, dashboard analytics, patient retrieval and report opening. Existing inline form validation is retained.
- Dashboard analytics provide database-derived counts by status, selected NOAC, indication, month and recorded interaction alerts. Date filters are 30, 90 and 365 days. Selected NOAC counts are assessment selections, not confirmed prescriptions. Missing alert data is kept distinct.
- Keyboard support includes consistent visible focus, assessment step focus, native modal behavior for draft selection, keyboard dismissal of the profile menu, accessible loading and notice regions and text-labelled analytics. Full WCAG conformance has not been assessed.

## Integration and safety

No schema migration is required. The server uses the existing JSONB assessment data column and version field. Older deployment versions do not understand the reserved editing buffer. Deploy backend and frontend together after acceptance. Before rollback to old code, resolve outstanding unsubmitted editing buffers under the current version. Do not silently remove or change patient records.

Existing clinical rule modules, clinical validation modules, evidence documents, tests, package dependencies, environment configuration, database schema and Git deployment configuration are preserved. Six original production files have changed and five production files have been added. The source manifest records exact original/new SHA-256 values. Do not revise earlier manifests to claim historical identity for the new source.

No Git push, live deploy, database connection, account creation, persistent synthetic records or new test files occurred during this upgrade. Existing offline tests use their original test fixtures.

## Verification

- Production frontend build passed.
- Backend patient route syntax check passed.
- Full frontend lint passed (zero errors or warnings).
- Draft buffer restoration and isolation smoke assertions passed.
- Initial full frontend regression: 3,060 passed of 3,070. Two legacy draft UI assertions were addressed, and all 13 legacy draft checks passed on rerun. Remaining failures include the historical Settings assertion (reproduced on 1.03), Git commit history absent from the ZIP, historical source-lock mismatch, successor-release manifest mismatch for changed source, and the frozen Update30 lock. Historical locks were retained as supplied; the new source manifest identifies this successor.
- Initial backend regression: 616 passed of 620. The signed snapshot export test experienced a connection reset under concurrent execution and passed on isolated rerun. The pilot route suite had three failing results reproduced on the unmodified baseline.
- Anonymous browser smoke could not run because Chromium's executable is unavailable in this workspace. Authenticated browser flows, PostgreSQL execution of new SQL, printing to PDF, concurrent database behavior and full keyboard accessibility remain unverified. No release authorization is asserted.

Use the existing project dependency lockfiles and environment configuration. Back up the current deployment before applying the ZIP. Validate with the existing authorized development environment and deploy only when the new draft, report and analytics workflows pass acceptance.
