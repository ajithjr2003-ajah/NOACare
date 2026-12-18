-- Proposal only. Existing records are intentionally untouched.
BEGIN;
CREATE FUNCTION public.noacare_assign_completion_timestamp() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.status = 'draft' AND NEW.status = 'completed' THEN
    NEW.completed_at := COALESCE(NEW.completed_at, statement_timestamp());
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER noacare_assign_completion_timestamp
BEFORE UPDATE OF status ON public.assessments FOR EACH ROW
EXECUTE FUNCTION public.noacare_assign_completion_timestamp();

ALTER TABLE public.account_verification_audit
  ADD CONSTRAINT noacare_audit_decision_transition CHECK (
    (decision = 'approve' AND new_status = 'active') OR
    (decision = 'reject' AND new_status = 'suspended')
  ) NOT VALID;

CREATE FUNCTION public.noacare_reject_history_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'NOACare history is append-only' USING ERRCODE = '55000';
END;
$$;
CREATE TRIGGER noacare_audit_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON public.account_verification_audit
FOR EACH STATEMENT EXECUTE FUNCTION public.noacare_reject_history_mutation();
CREATE TRIGGER noacare_amendment_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON public.assessment_amendments
FOR EACH STATEMENT EXECUTE FUNCTION public.noacare_reject_history_mutation();

CREATE FUNCTION public.noacare_validate_amendment_source() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM a.id FROM public.assessments a
    JOIN public.patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
    WHERE a.id = NEW.source_assessment_id AND p.id = NEW.patient_id
      AND a.professional_id = NEW.professional_id
      AND a.status = 'completed' AND p.archived_at IS NULL
    FOR SHARE OF p, a;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Amendment requires an owned completed assessment for an unarchived patient'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER noacare_validate_amendment_source
BEFORE INSERT ON public.assessment_amendments FOR EACH ROW
EXECUTE FUNCTION public.noacare_validate_amendment_source();
COMMIT;
