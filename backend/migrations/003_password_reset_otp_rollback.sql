-- Rollback for Migration 003: Secure Email OTP Password Recovery Challenges
BEGIN;
DROP TABLE IF EXISTS public.password_reset_otp_challenges;
COMMIT;
