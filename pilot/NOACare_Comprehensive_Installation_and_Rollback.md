# Installation and rollback

Install from a checksum-verified local copy of the archive. Extract into a new directory. Use the existing Install-NOACare-Pilot.ps1 application installer for an isolated checkout. Review its parameters and dependencies before running. Keep the database apply lock in place. The PowerShell application script and rollback script were not executed in this Linux verification environment.

Use Rollback-NOACare.ps1 to verify the previous archive's SHA-256 and extract that source to a new restore directory. The release owner must verify the archive hash, target environment, backup, user authorization, and restoration criteria before any cutover. The source rollback script does not replace the running environment or change a database.

The database reviewer must approve the exact schema objects and application workflow verification in NOACare_Functional_Database_Approval_Addendum.md and the exact schema report. The four canonical SQL files and V2 installer are unchanged. No database connection or migration was performed for this release.
