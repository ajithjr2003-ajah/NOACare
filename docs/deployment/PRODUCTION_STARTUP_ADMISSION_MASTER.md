# NOACare Production Startup Admission Preparation Master

Base: merged consolidation b2ed7f2c9c0c39a8760f60aa43ecdaa4203c59e1. The existing synthetic regression passed before merge. This update adds a separate read-only admission preflight for the actual Atlas runtime identity NOACareRuntimeApp. It does not replace the preview entrypoint or enable clinical workflows.

## Run locally

From backend with Node v24.24.0 and locked dependencies installed, set NOACARE_MAIN_RUNTIME_URI privately to the exact main target URI using the runtime user's password (percent-encoded). Required URI options: retryWrites=true, w=majority, authSource=admin. Do not commit secrets or use the migration account for runtime. Run node mongo-main/startup-admission-preflight.cjs. Exit 2 means the admission hold remains; exit 1 means inspection failed. The report contains no credentials or patient records. Remove the environment variable after use.

Run node --test mongo-main/startup-admission-preflight.test.cjs. Existing pull request CI includes mongo-main/*.test.cjs.

## Remaining release work

Review and adopt schema and least-privilege role; verify independent migration authorization and key custody; implement real production repositories and HTTP startup separately from synthetic fixtures; implement reviewed migration operator with exact inventory, backup/restore, and recovery; run isolated transactions and browser acceptance; deploy the production service only after approval. Never copy fictional records to the main database. No database writes, production admission, or cloud changes are authorized by this patch. Existing clinical and preview files are unchanged.
