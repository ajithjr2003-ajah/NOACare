# NOACare 1.19 — Database Persistence Report

- **Local PostgreSQL (`psql` / `postgres`):** Not installed.
- **Process `DATABASE_URL`:** Not set.
- **`backend/.env` `DATABASE_URL` host:** `ep-nameless-queen-birhqqcn-pooler.c-5.ap-southeast-1.aws.neon.tech` (`/neondb`) — **not independently confirmed** as isolated validation branch `noacare-ui-settings-validation` (no secrets printed).
- **Database writes executed during 1.19:** **`0`** (strict fail-closed production protection).
- **Migrations / seeds executed:** **`0`**.

## Required Action to Unblock Live Isolated Persistence Testing
1. Independently confirm the exact Neon endpoint hostname of the isolated `noacare-ui-settings-validation` branch.
2. Provide it via a secure local-only session environment variable (never committed to Git).
3. Launch the backend locally against that confirmed isolated branch and run the authenticated Chrome/Edge E2E suite using synthetic test users A and B.
