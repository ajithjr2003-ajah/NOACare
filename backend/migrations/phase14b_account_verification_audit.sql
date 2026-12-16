-- NOACare Phase 14B: administrator account-verification audit
-- Apply manually to the isolated test database first.
-- This migration does not change existing healthcare_professionals rows.

BEGIN;

CREATE TABLE IF NOT EXISTS account_verification_audit (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL,
  administrator_id BIGINT NOT NULL,
  decision VARCHAR(10) NOT NULL
    CHECK (decision IN ('approve', 'reject')),
  reason VARCHAR(1000) NOT NULL
    CHECK (char_length(btrim(reason)) BETWEEN 10 AND 1000),
  previous_status VARCHAR(20) NOT NULL
    CHECK (previous_status = 'pending'),
  new_status VARCHAR(20) NOT NULL
    CHECK (new_status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_verification_audit_account_created
  ON account_verification_audit (account_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_account_verification_audit_admin_created
  ON account_verification_audit (administrator_id, created_at DESC);

COMMIT;
