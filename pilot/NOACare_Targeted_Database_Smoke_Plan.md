# Isolated database verification after approval

Keep the apply lock active throughout the current review. Supply the independent reviewer with the exact schema report, the remediation SQL in both directions, the installer dry-run log and the package manifest. Approval must identify the exact archive digest, canonical and remediation migration hashes, the reviewer's identity, and the permitted synthetic-only environment. The reviewer must record how each proposed change addresses the schema and application requirements.

Once independently authorized, use a disposable PostgreSQL instance with a new database and separate installer and least-privileged application roles. Use the approved apply mechanism and compare its resulting catalog with the static manifest. Verify that provisioning never gives the application role migration or privilege-escalation capability. Record applied migration hashes, role grants, constraints, triggers and definitions. Exercise both fresh install and the separately approved remediation path.

Use only synthetic users, patient records and assessments. Verify creation, activation, login, session invalidation and role boundaries. Create and reopen an assessment, record an authorized amendment, check the original version is retained, and reject cross-user changes. Validate audit actor, timestamps, event ordering, transaction boundaries and append-only enforcement. Export a permitted assessment and reject access from a different user. Collect raw logs without credentials or patient identifiers. Run the approved down migrations on the disposable copy and verify the catalog and recovery criteria, or dispose of the test instance.

Static parsing and installer dry run passed in this run. No migration or PostgreSQL workflow was executed.
