# Candidate `0b30ab6` Verification Manifest

Research, regression, and deployment-compatibility verification manifest for commit `0b30ab6` (`Integrate clinical rule adapter, continuity engine, and regimen reconciliation engine`).

> [!IMPORTANT]
> This manifest verifies file integrity only (`VERIFIED_TECHNICAL_CANDIDATE_NOT_CLINICALLY_AUTHORIZED`). It does **not** grant clinical approval, regulatory clearance, or permission to bypass authentication or clinical authorization safeguards.

## Scope (`79` tracked files)

- All `59` file paths from the historical `frontend/verification/master30/engine-source-lock.json` schema (recorded at commit `0b30ab6` byte values without modifying `master30/`).
- All `20` newly added clinical-engine, DDI dependency, UI component, test, and backend validation files introduced in commit `0b30ab6` across `frontend/` and `backend/`.

## Independent Verification

1. Verify `candidate-manifest.json` integrity with PowerShell:

```powershell
Get-FileHash -LiteralPath .\frontend\verification\candidate-0b30ab6\candidate-manifest.json -Algorithm SHA256
```

Expected lowercase SHA-256:

`c35273bd0c6ce44254ea171174f7b01232b8e9da5f13acd52708ea0b40963249`

2. Verify every tracked file size and SHA-256 digest against disk:

```powershell
node .\frontend\verification\candidate-0b30ab6\verify-candidate-manifest.mjs
```

3. Spot-check any individual file directly with PowerShell (`Get-FileHash -LiteralPath <path> -Algorithm SHA256`) and compare against its `sha256` field in `candidate-manifest.json`.
