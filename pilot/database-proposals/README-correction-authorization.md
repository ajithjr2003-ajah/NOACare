# Correction authorization schema proposal

The separate correction authorization ledger is disabled unless
`NOACARE_CORRECTION_AUTHORIZATION_ENABLED=true` and the dedicated authorization
Ed25519 PKCS#8 PEM is configured in `NOACARE_AUTHORIZATION_ED25519_PRIVATE_KEY`.
Its schema is a proposal outside the canonical installer. Obtain independent
approval before applying or enabling it. It requires the separately reviewed
non-owner runtime role and the amendment ownership and append-only guards
from remediation 01 and 02. No SQL operation was run to prepare this proposal.

An active doctor who owns both the correction and its source assessment can
write an explicit decision after supplying the exact saved source assessment
version and the verified current correction ledger head. The read response
carries both values. Submit the returned head as `expectedHeadHash` (explicit
null before a first event). A decision based on an older ledger head conflicts
rather than applying after a more recent decision. The signed event uses
a domain separate from original assessment events and binds exact correction
text, reason, creation time, source assessment identity, source content and
source version. The original assessment, authorization ledger and export
authorization are separate. Correction decisions do not change them.

The current decision state is valid for the verified source version and exact
correction only. Prior decisions remain linked after revocation or supersession.
An archived patient, unmatched owner, stale session or source version, missing
reason, or unverifiable chain blocks decisions. The amendment row is read
under the append-only guard. The transaction locks the mutable source, patient
and staff rows to preserve the role, owner and version checks without granting
amendment UPDATE permissions.

Stored timestamps are verified at full database precision against the signed millisecond format. Ed25519 signatures and predecessor digests detect changed records and missing
interior events. Detecting a restored valid historical prefix requires an
independently retained ledger head or external immutable log. Key rotation
requires a separately approved verification-key history and operating procedure.

For routine rollback, disable the flag and retain signed history. The proposed
down script allows removal only if the independently authorized disposable
schema has no events. Real PostgreSQL execution and reviewer acceptance remain
pending.

## Standalone correction report

The owner can request a signed correction export for the current saved
source assessment version. The correction export requires the independently
configured export Ed25519 key. It contains the exact stored correction, its
reason, timestamp and identity, plus a source assessment identity/version
and digest. It does not embed the source assessment content or its clinical
authorization. With the correction ledger enabled, the same read-only
database snapshot supplies the verified correction decision and ledger hashes.
An unreadable or unverifiable configured ledger prevents the export. When
the ledger is disabled, the correction report explicitly carries
`correctionAuthorization: "not_asserted"`.

Verify exported bytes against the trusted signer fingerprint with
`node verify-assessment-snapshot.cjs <snapshot.json> <fingerprint>`.
A report may pre-date revocation. Check the live signed correction ledger
before relying on an earlier report.

The correction creation API can take `expectedSourceVersion` from the source
assessment shown by the patient profile. A stale source version returns 409
without inserting a correction. Older clients remain compatible and the
creation response includes the source version observed during the insert.
