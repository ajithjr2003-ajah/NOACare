-- NOACare 1.31 — Backward-Compatible Administrator WebAuthn/Passkey MFA Schema
-- REVIEW CANDIDATE ONLY: Do NOT apply to production Neon without explicit approval
-- and isolated PostgreSQL 16 verification.

BEGIN;

CREATE TABLE IF NOT EXISTS public.admin_mfa_credentials (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES public.healthcare_professionals(id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL UNIQUE,
  public_key_cose BYTEA NOT NULL,
  sign_count BIGINT NOT NULL DEFAULT 0 CHECK (sign_count >= 0),
  transports TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  label TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 80),
  aaguid TEXT,
  backed_up BOOLEAN NOT NULL DEFAULT FALSE,
  user_verified_on_register BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoked_by BIGINT REFERENCES public.healthcare_professionals(id),
  revoke_reason TEXT CHECK (revoke_reason IS NULL OR char_length(revoke_reason) BETWEEN 10 AND 500)
);

CREATE INDEX IF NOT EXISTS idx_admin_mfa_credentials_active_user
  ON public.admin_mfa_credentials (user_id)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.admin_mfa_challenges (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES public.healthcare_professionals(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('enroll', 'login', 'step_up')),
  challenge_sha256 CHAR(64) NOT NULL UNIQUE CHECK (challenge_sha256 ~ '^[0-9a-f]{64}$'),
  rp_id TEXT NOT NULL CHECK (char_length(rp_id) BETWEEN 1 AND 255),
  expected_origin TEXT NOT NULL CHECK (char_length(expected_origin) BETWEEN 1 AND 255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_admin_mfa_challenges_user_active
  ON public.admin_mfa_challenges (user_id, purpose, expires_at)
  WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.admin_mfa_recovery_codes (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES public.healthcare_professionals(id) ON DELETE CASCADE,
  code_sha256 CHAR(64) NOT NULL CHECK (code_sha256 ~ '^[0-9a-f]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  UNIQUE (user_id, code_sha256)
);

CREATE INDEX IF NOT EXISTS idx_admin_mfa_recovery_codes_unused
  ON public.admin_mfa_recovery_codes (user_id)
  WHERE used_at IS NULL AND revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.admin_mfa_audit_events (
  id BIGSERIAL PRIMARY KEY,
  event_id UUID NOT NULL UNIQUE,
  actor_user_id BIGINT REFERENCES public.healthcare_professionals(id),
  target_user_id BIGINT REFERENCES public.healthcare_professionals(id),
  event_type TEXT NOT NULL CHECK (event_type IN (
    'mfa_enroll_started',
    'mfa_enroll_succeeded',
    'mfa_enroll_failed',
    'mfa_verify_succeeded',
    'mfa_verify_failed',
    'mfa_step_up_succeeded',
    'mfa_step_up_failed',
    'mfa_credential_revoked',
    'mfa_recovery_codes_regenerated',
    'mfa_recovery_code_used',
    'mfa_recovery_code_failed',
    'mfa_bypass_refused',
    'mfa_lockout_guard_triggered'
  )),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'denied', 'failed', 'info')),
  reason_code TEXT NOT NULL CHECK (reason_code ~ '^[A-Z0-9_]{1,64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_mfa_audit_events_created_at
  ON public.admin_mfa_audit_events (created_at DESC);

COMMIT;
