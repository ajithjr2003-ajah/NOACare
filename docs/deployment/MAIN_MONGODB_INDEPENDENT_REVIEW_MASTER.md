# Main MongoDB initialization — independent review preparation

This new proposed offline review contract is not a replacement for any previously adopted hospital authorization protocol. The reviewer must independently approve it before use. It does not grant database apply or clinical release.

## Reviewer input
Create a private JSON file with releaseCommit (exact reviewed 40-hex commit), reviewerId, operatorId (different verified identities), issuedAt and expiresAt (UTC ISO timestamps with milliseconds; maximum seven days). Run from backend:

    node mongo-main/migration-review-authorization.cjs requests reviewer-input.json > unsigned-requests.json

Review the generated schema and operator requests against the complete output of node mongo-main/main-initialization-plan.cjs, the source diff, the runtime role, backup/restore plan and actual intended target. Scope is fresh empty main initialization only; no legacy record import or patient data. Each payload is signed separately with an independently controlled Ed25519 key using exported bytes(payload) (canonical sorted JSON UTF-8). Signatures must be standard base64. Do not send the private key to the developer, commit it, or store it in Render. The reviewer supplies signedSchema and signedOperator envelopes (payload and signature), public PEM and a fingerprint verified through a separate trusted channel. Fingerprint is SHA-256 of DER SPKI public key. The operator must verify the actual reviewer and operator identities outside the program.

For offline verification, assemble a private input JSON containing requests, signedSchema, signedOperator, reviewerPublicPem, expectedFingerprint, expectedReleaseCommit. Run:

    node mongo-main/migration-review-authorization.cjs verify signed-review-input.json

Use the independently established fingerprint and commit, not values copied blindly from the signed package. Verification never grants live apply, startup, or clinical release. The live operator, target recheck, backup/restore, quiescence, production repositories, independent key/checkpoint custody and live acceptance remain separate required work. Never use synthetic records in the main database.
