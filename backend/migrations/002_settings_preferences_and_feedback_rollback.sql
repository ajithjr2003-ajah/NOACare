-- NOACare Rollback for Migration 002
-- Reverses 002_settings_preferences_and_feedback.sql safely without touching clinical data.

BEGIN;

DROP INDEX IF EXISTS public.support_feedback_submissions_user_idx;
DROP TABLE IF EXISTS public.support_feedback_submissions;

DROP INDEX IF EXISTS public.password_reset_tokens_professional_idx;
DROP TABLE IF EXISTS public.password_reset_tokens;

ALTER TABLE public.healthcare_professionals
  DROP CONSTRAINT IF EXISTS healthcare_professionals_theme_preference_check,
  DROP COLUMN IF EXISTS theme_preference,
  DROP COLUMN IF EXISTS clinical_preferences;

COMMIT;
