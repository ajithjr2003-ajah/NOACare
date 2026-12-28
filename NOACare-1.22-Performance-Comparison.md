# NOACare 1.22 — Performance Comparison

**Method:** Same `vite build` (`vite v8.4.4`, Rolldown), zero dependency additions, no chunk-warning suppression.

| Metric | Before (NOACare 1.21) | After (NOACare 1.22) | Change |
|---|---:|---:|---:|
| Main entry JS (`dist/assets/index-*.js`) | `816.76 kB` | `598.86 kB` | **-217.90 kB (-26.7%)** |
| Main entry JS (gzip) | `234.65 kB` | `167.10 kB` | **-67.55 kB (-28.8%)** |
| Separate vendor chunk (`vendor-react-*.js`) | *(bundled inside `index`)* | `217.84 kB` (`67.88 kB` gzip) | Long-term cacheable across app updates |
| Lazy workflow chunks (`Dashboard`, `MedicationDetails`, etc.) | Unchanged | Unchanged (7 lazy routes) | Preserved |
| Build duration | `1.36 s` | `0.96 s` (`964 ms`) | Faster rebuild |
| Offline clinical engine availability | Immediate | Immediate | Zero regression (verified in Chrome & Edge CDP) |

Note: `index-*.js` remains slightly above Vite's default `500 kB` warning threshold (`598.86 kB` minified / `167.10 kB` gzip) because `App.jsx` imports shared clinical/evidence/scope `.mjs` modules eagerly so offline clinical safety checks are available immediately. We deliberately did **not** suppress the warning or create fragile micro-splits.
