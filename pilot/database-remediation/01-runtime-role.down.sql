-- Disassociate the independently provisioned login before rollback.
BEGIN;
ALTER TABLE public.healthcare_professionals ALTER COLUMN account_status SET DEFAULT 'active';
REVOKE USAGE ON SCHEMA public FROM noacare_runtime_access;
REVOKE SELECT, INSERT, UPDATE ON TABLE public.healthcare_professionals, public.patients,
  public.assessments FROM noacare_runtime_access;
REVOKE SELECT, INSERT ON TABLE public.assessment_amendments FROM noacare_runtime_access;
REVOKE INSERT ON TABLE public.account_verification_audit FROM noacare_runtime_access;
REVOKE USAGE ON SEQUENCE public.healthcare_professionals_id_seq,
  public.patients_id_seq, public.assessments_id_seq, public.assessment_amendments_id_seq,
  public.account_verification_audit_id_seq FROM noacare_runtime_access;
DROP ROLE noacare_runtime_access;
COMMIT;
