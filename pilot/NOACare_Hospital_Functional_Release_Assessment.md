# Hospital pilot functional release assessment

**Acceptance remains open.** This candidate contains source and software tests for specific workflow improvements. There is no new result from an initialized canonical database, and authenticated end-to-end persistence through logout, login, amendment and export remains unverified.

## Verified work

- Completed assessment snapshots can be exported from the patient profile. The API checks authentication, active patient ownership, completion and exact saved version, then signs the stored bytes with a separately configured Ed25519 deployment key. The response is a signed JSON snapshot. The signature covers the snapshot bytes and does not certify the clinician's decision. The existing print view and correction workflow remain available.
- Route tests use real request handling and JWT validation with injected SQL results. They exercise version mismatches, ownership, draft rejection, missing signing configuration, and cryptographic integrity. Synthetic Chromium fixtures tested the dashboard download and stale-version feedback at 390 and 1280 px. No browser login, persistence or amendment round trip is claimed.
- Ambiguous repeated local times now hold switching chronology, including half-hour changes. Existing switching thresholds and the 168-direction inventory are unchanged. EMA Xarelto review now explicitly flags erythromycin and fluconazole; malformed or incomplete Child–Pugh data no longer clear known liver disease, and B/C remains blocked.
- The 208-entry register retains original scopes. The remaining dosing/DDI denominator and comprehensive per-direction evidence audit are unverified. Prior India product, severe renal scenarios and ticlopidine restrictions remain active.

## Installation and operating notes

Follow Install-NOACare-Pilot.ps1 and Rollback-NOACare.ps1 in the release. Verify the external ZIP checksum and the internal checksum list. Keep clinical trial use restricted to appropriately authorized synthetic environments until hospital scope and approval are documented.

For signed snapshot export, a deployment custodian supplies a separate Ed25519 PKCS#8 PEM through NOACARE_EXPORT_ED25519_PRIVATE_KEY using the approved secret storage workflow. Never reuse the session-signing key or include a private key in a release. Provision the trusted SHA-256 fingerprint of the signing public key through an independent trust channel. Run node backend/scripts/verify-assessment-snapshot.cjs <snapshot.json> <trusted fingerprint> to check integrity. Treat JSON exports as sensitive clinical data and protect them accordingly.

The project owner's authorization is limited to synthetic isolated testing. Independent schema approval remains pending, under the existing installer requirement. The reviewer-ready packet identifies the pinned manifest, comparison procedure, isolation controls and signature fields. No live or isolated canonical schema was applied. Next acceptance work is signed independent approval, approved isolated schema application and catalog parity, followed by synthetic two-owner/role and clinician-authorization/audit lifecycle verification.

## Acceptance checklist

| Requirement | Result |
| --- | --- |
| Installed dependency regression and build | See raw logs and release summary |
| Completed report signature, scoped access, stale version and failure behavior | Verified through synthetic route and browser fixture tests |
| Authenticated browser workflow including persistence after relogin and refresh | Pending canonical-schema approval and full lifecycle execution |
| Persisted clinician authorization and institutional audit | Not established; system snapshot signature and current completion status do not assert clinician authorization |
| Governing-label inventory and exhaustive DDI/switching evidence closure | Open |
| Independent hospital clinical approval | Pending |
