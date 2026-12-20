-- NOACare Additive Migration 003: Secure Email OTP Password Recovery Challenges
-- Backward-compatible and additive with migrations 000–002.
-- Does not modify existing accounts, clinical data, or password_reset_tokens.

BEGIN;

CREATE TABLE IF NOT EXISTS public.password_reset_otp_challenges (
  id UUID PRIMARY KEY,
  professional_id INTEGER NOT NULL
    REFERENCES public.healthcare_professionals(id) ON DELETE CASCADE,
  email_snapshot VARCHAR(255) NOT NULL,
  purpose VARCHAR(32) NOT NULL DEFAULT 'password_recovery'
    CHECK (purpose = 'password_recovery'),
  otp_hash CHAR(64) NOT NULL
    CHECK (otp_hash ~ '^[0-9a-f]{64}$'),
  attempt_count INTEGER NOT NULL DEFAULT 0
    CHECK (attempt_count >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5
    CHECK (max_attempts BETWEEN 1 AND 10),
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  reset_token_hash CHAR(64)
    CHECK (reset_token_hash IS NULL OR reset_token_hash ~ '^[0-9a-f]{64}$'),
  reset_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS password_reset_otp_challenges_prof_idx
  ON public.password_reset_otp_challenges (professional_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS password_reset_otp_challenges_reset_token_idx
  ON public.password_reset_otp_challenges (reset_token_hash)
  WHERE reset_token_hash IS NOT NULL;

COMMIT;
