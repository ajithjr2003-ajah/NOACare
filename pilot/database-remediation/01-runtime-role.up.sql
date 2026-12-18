-- Proposal only. Review inherited and PUBLIC privileges on the approved isolated target first.
BEGIN;
CREATE ROLE noacare_runtime_access NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
  NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO noacare_runtime_access;
GRANT SELECT, INSERT, UPDATE ON TABLE public.healthcare_professionals, public.patients,
  public.assessments TO noacare_runtime_access;
GRANT SELECT, INSERT ON TABLE public.assessment_amendments TO noacare_runtime_access;
GRANT INSERT ON TABLE public.account_verification_audit TO noacare_runtime_access;
GRANT USAGE ON SEQUENCE public.healthcare_professionals_id_seq,
  public.patients_id_seq, public.assessments_id_seq, public.assessment_amendments_id_seq,
  public.account_verification_audit_id_seq TO noacare_runtime_access;
ALTER TABLE public.healthcare_professionals ALTER COLUMN account_status SET DEFAULT 'pending';
COMMIT;
