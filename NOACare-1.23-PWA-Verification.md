# NOACare 1.23 — PWA Verification Report

- **Service Worker Cache:** `noacare-static-v1.17` (unchanged static-shell precache policy; Vite hashed chunks load dynamically and remain immutable).
- **Sensitive Cache Protection:** `apiCached: []` verified in both Windows Chrome & Edge CDP — zero `/api/*` responses, cookies, tokens, or patient records cached in SW Cache Storage.
- **Upgrade Compatibility (1.21 → 1.22 → 1.23):** `index.html` is served network-first with `Cache-Control: public, max-age=0, must-revalidate` from Vercel, ensuring clients always resolve the matching hashed `index-*.js` and `vendor-react-*.js` chunk graph.
- **Offline Vault & Cold Reopen:** `noacare-offline-vault-v1` persists across offline reload, browser close + server stop, cold reopen, and reconnection.
- **Real Browser Validation (`verify-offline-browsers.mjs`):** Executed against freshly built `E:\NOACare\frontend\dist` in both Windows Chrome and Windows Edge (`0` errors, `0` pageExceptions).
