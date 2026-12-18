# Backend workflow verification

The patient profile previously read the patient, assessments and corrections in three independent database operations. A concurrent change could leave the profile with inconsistent assessment and correction source versions. The profile now uses one read-only repeatable-read transaction and rechecks the active owner and session version when establishing that snapshot. A missing or inaccessible patient ends the transaction before loading assessments or corrections. The API response shape is unchanged.

The authenticated Express regression uses a synthetic JWT and injected query fixtures. It verifies the shared transaction, matching displayed assessment and correction source versions, and rollback before record retrieval if the session has been revoked since middleware authentication.

The full backend suite passed 156 of 156 tests. The raw output is in [backend.log](backend.log). No database connection, schema change, migration apply, or production operation was performed. Database execution of this query remains part of independently authorized isolated verification.
