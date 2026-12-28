# NOACare 1.23 — Outstanding Blockers

1. **`BLK-119-ISOLATED-DB` (`BLOCKED`):**
   - Verified in this session: no local `psql`/`postgres` binary, no listeners on ports `5432`, `5433`, `55433`, and no independently confirmed isolated Neon branch hostname.
   - Blocks real authenticated live-database E2E workflows (registration, login/logout, patient CRUD, drafts, conflict detection, analytics, PDF exports, password recovery, feedback submission).
2. **Four Indian Primary PI Evidence Gaps (`BLOCKED` / `NOT_ESTABLISHED`):**
   - `EDOXABAN_INDIA_SUPEXA_OD_CONTROLLED_PI_PDF_UNAVAILABLE`
   - `RIVAROXABAN_INDIA_BAYER_VS_RIVAXA_ACUTE_PE_CONFLICT`
   - `ACENOCOUMAROL_ACITROM_NOAC_TRANSITION_TIMING_UNSPECIFIED_IN_INDIA_PI`
   - `FONDAPARINUX_ARIXTRA_NOAC_OVERLAP_WASHOUT_UNSPECIFIED_IN_INDIA_PI`
3. **Live Brevo Inbox Delivery (`NOT_EXECUTED`):**
   - Mocked Brevo v3 HTTPS tests pass (`636/636`). Live email delivery requires explicit approval to send to an authorized recipient.
4. **Independent Clinical Validation & Commercial Release Authorization (`NOT_ESTABLISHED`):**
   - Automated matrices validate software safety invariants only, not independent clinical accuracy or regulatory clearance.
5. **Untracked `clinical engine/` Directory (Preserved):**
   - `545` files, `34.46 MB`, historical snapshot (`17–18 Dec 2026`), zero active imports; retained untouched.
