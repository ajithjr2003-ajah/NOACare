# NOACare 1.19 — Authenticated E2E Test Matrix

| Workflow | Unit / Contract | Mocked BE Integration | Live Isolated Auth Browser | DB Persistence |
|---|---|---|---|---|
| Access Confirmation (3 checkboxes) | **PASS** | N/A | **PASS (CDP unauth)** | N/A |
| Login / Logout / Session expiry | **PASS** | **PASS (`636/636`)** | **BLOCKED (no isolated DB)** | **BLOCKED** |
| Synthetic patient create / edit / search | **PASS** | **PASS** | **BLOCKED (no isolated DB)** | **BLOCKED** |
| 5-step clinical assessment + `Go to fix` | **PASS** | **PASS** | **BLOCKED (no isolated DB)** | **BLOCKED** |
| Logo navigation + save-before-exit | **PASS (`noacare117Nav`)** | N/A | **BLOCKED (no isolated DB)** | **BLOCKED** |
| Dashboard analytics & filters | **PASS (`noacare116`)** | N/A | **BLOCKED (no isolated DB)** | **BLOCKED** |
| Online PDF report export | **PASS (offline A4)** | **PASS** | **BLOCKED (no isolated DB)** | **BLOCKED** |
| Follow-up & longitudinal history | **PASS (`noacare113`/`115`)** | N/A | **BLOCKED (no isolated DB)** | **BLOCKED** |
| Cross-account ownership (User A vs B) | N/A | **PASS (`636/636`)** | **BLOCKED (no isolated DB)** | **BLOCKED** |
| Offline Workspace (5 tabs + vault + cold reopen) | **PASS** | N/A | **PASS (Chrome & Edge CDP)** | **PASS (IndexedDB)** |

**No test result was fabricated.** Every workflow depending on an isolated PostgreSQL connection is explicitly marked **`BLOCKED`**.
