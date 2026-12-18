# Consolidated NOACare development build

The Update 07 baseline from Library matched SHA-256 3dce518c057e91d47e4b20eee724e37e95f1c108c746f1a95ee3b9484247ce11. New verification logs are under verification/updates08-10. Earlier reports reflect their original builds.

## Clinical changes

- U.S. Pradaxa capsules and European Pradaxa hard capsules now recognize confirmed oral digoxin using separate product labels. U.S. PI §12.3 reports little change in RE-LY trough measurements. EMA SmPC §4.5 describes a healthy-subject interaction study. See https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9 and https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=13.
- U.S. Xarelto recognizes the studied oral ranitidine pair under FDA PI §12.3. The alert asks the clinician to verify the product and its availability. See https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610#section-12.3.
- Each scope retains otherwise eligible dosing and existing clinician review and safety gates. Tests exercise uncertain route, duplicate medicine, bleeding-risk combinations and regional isolation. Xarelto also tests the renal decision boundary. The existing website uses the same screening and dose engine.

The three new product–ingredient scopes do not close any entire original backlog entry. Apixaban, edoxaban, switching and India product coverage retain their Update 07 scope. The inherited switch inventory records 46 scoped complete, 30 partial, 45 unresolved and 47 unsupported. Comprehensive label denominators, additional renal and DDI combinations, missing or conflicting Indian product information and incomplete switching paths remain open. The supplied evidence archives were not exhaustively re-adjudicated.

## Installation and rollback

Extract the archive to a separate short path. Use Node 24 and npm registry access. Run Install-NOACare.ps1 with -InstallDirectory and the chosen source destination. Add -ReplaceExisting only to replace an existing NOACare source directory. Stop processes using that directory first. The installer verifies staged files, installs dependencies, runs software checks and builds the frontend before publishing. For replacement it moves the previous directory to a sibling backup. If publication fails after that move, the installer attempts to restore the original automatically. The new directory does not inherit local secrets or runtime configuration.

To roll back after a successful replacement, run Restore-NOACare.ps1 with -InstallDirectory and -BackupDirectory using the reported backup path. It retains the displaced build separately. PowerShell execution and database-level backup/restore were not tested here. The database authorization locks are unchanged. Independent clinical validation, database-backed integration and hospital acceptance remain pending.

## Observed software verification

Clean npm installs succeeded for both projects under Node 24.24.0. Frontend 639 and backend 158 passed with zero failures or skips. Lint and build passed. All 84 existing indication-specific switching executions passed. The synthetic Chromium suite passed on the Update 07 integration plus the Pradaxa change. The final Xarelto change was verified by the final integration and full regression suites. The V2 source-only dry run passed.
