-- NOACare Additive Migration 002: Settings Preferences, Password Reset Tokens, and Support Feedback Audit
-- Additive & backward-compatible with baseline 000_baseline_current_schema.sql.
-- Safe to apply online; preserves all existing accounts, clinical records, and auth flows.

BEGIN;

ALTER TABLE public.healthcare_professionals
  ADD COLUMN IF NOT EXISTS clinical_preferences JSONB NOT NULL
    DEFAULT '{"weightUnit":"kg","heightUnit":"cm","creatinineUnit":"mg/dL"}'::jsonb,
  ADD COLUMN IF NOT EXISTS theme_preference VARCHAR(16) NOT NULL
    DEFAULT 'system';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'healthcare_professionals_theme_preference_check'
  ) THEN
    ALTER TABLE public.healthcare_professionals
      ADD CONSTRAINT healthcare_professionals_theme_preference_check
      CHECK (theme_preference IN ('light', 'dark', 'system'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
  token_hash CHAR(64) PRIMARY KEY
    CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  professional_id INTEGER NOT NULL
    REFERENCES public.healthcare_professionals(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS password_reset_tokens_professional_idx
  ON public.password_reset_tokens (professional_id, expires_at DESC);

CREATE TABLE IF NOT EXISTS public.support_feedback_submissions (
  id BIGSERIAL PRIMARY KEY,
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  user_id INTEGER
    REFERENCES public.healthcare_professionals(id) ON DELETE SET NULL,
  category VARCHAR(64) NOT NULL,
  subject VARCHAR(200) NOT NULL,
  recipient_email VARCHAR(255) NOT NULL DEFAULT 'noacareissue@gmail.com',
  provider_name VARCHAR(64) NOT NULL,
  provider_message_id TEXT,
  delivery_status VARCHAR(32) NOT NULL
    CHECK (delivery_status IN ('SENT', 'FAILED', 'REJECTED')),
  app_version VARCHAR(64),
  build_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS support_feedback_submissions_user_idx
  ON public.support_feedback_submissions (user_id, created_at DESC);

COMMIT;
