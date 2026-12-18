# Draft progression verification

The existing demographic edit resets the draft to step 2 and clears stale renal calculations and specialist confirmation. Laboratory and medication writes now enforce their prerequisite steps in the same version-checked SQL update. Completion checks step 5 under the existing ownership and draft lock before validating or updating the record.

The authenticated HTTP regression exercises an open draft after reset. It rejects premature laboratory and medication writes and rolls back premature completion. It then accepts the clinical, laboratory and medication writes in order.

The full backend suite passed 158 of 158 tests. See [backend.log](backend.log). The fixture simulates database results. No database connection, installer change or migration apply was performed.
