# Independent database approval package for the release candidate

Decision pending. The guarded installer and four canonical SQL files match the pinned release baseline. The dry run verifies hashes and structural checks without a connection. Migration proposals remain outside the normal apply path.

Before authorizing any isolated database operation, record the reviewer identity, role, date, exact approved ZIP and hashes, target host and PostgreSQL version, approved data classification and scope, rollback owner and signed authorization. Compare the independent installed catalog against the supplied exact static manifest. Resolve owner and ACL differences, application role inheritance and database-level audit enforcement before approving use. Review both directions of all separate remediation scripts and rehearse backup, restore and rollback in an isolated synthetic environment.

The independent post-authorization plan must cover login and revocation, wrong-user access rejection, cross-record isolation, JSON round-trips for clinical and monitoring inputs, optimistic version conflicts, immutable amendments, recorded completion, administrative audit atomicity and failure recovery. The reviewer must document findings and deviations before a hospital pilot decision.
