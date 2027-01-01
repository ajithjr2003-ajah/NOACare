-- Rollback for NOACare 1.31 Administrator WebAuthn/Passkey MFA Schema
-- Safe only when MFA enforcement is disabled (NOACARE_ADMIN_MFA_ENFORCEMENT=off).

BEGIN;

DROP TABLE IF EXISTS public.admin_mfa_audit_events;
DROP TABLE IF EXISTS public.admin_mfa_recovery_codes;
DROP TABLE IF EXISTS public.admin_mfa_challenges;
DROP TABLE IF EXISTS public.admin_mfa_credentials;

COMMIT;
