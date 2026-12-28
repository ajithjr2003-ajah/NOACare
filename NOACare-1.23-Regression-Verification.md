# NOACare 1.23 — Regression Verification Report

| Suite / Check | Command | Result | Duration |
|---|---|---|---|
| Frontend full regression (clean LF clone `lf-122`) | `npm --prefix <lf-122>/frontend test` | **3,848 / 3,848 PASSED** (`0` fail, `0` cancelled, `0` skipped, `0` todo) | Updated post-`Retry-After` fix |
| Historical Master 30 & Abbott Successor chain | Included in LF frontend suite | **PASSED** (`59/59` frozen + `NOACare-1.23` chained cleanly) | — |
| Backend full regression | `npm --prefix backend test` | **636 / 636 PASSED** (`0` fail, `0` cancelled, `0` skipped, `0` todo) | `25.48s` |
| Clinical 12,600-scenario safety matrix | `node frontend/scripts/india-master-12600-validation.mjs` | **PASSED** (`12,600` scenarios / `50,400` evals / `0` failures) | `40s` |
| Frontend production build | `npm --prefix frontend run build` | **PASSED** (`219` modules; `index` `599.85 kB` / `167.55 kB` gzip + `vendor-react` `217.84 kB` / `67.88 kB` gzip) | `1.77s` |
| Source manifest (`NOACare-1.23-Source-Manifest.json`) | Exact LF-checkout chain vs `1.22` | **VERIFIED** (`1,035` entries: `2` changed, `1` added) | — |
| Production dependency audit | Verified at `1.22` (no deps changed in `1.23`) | **PASSED** (`0` FE / `0` BE vulnerabilities) | — |
