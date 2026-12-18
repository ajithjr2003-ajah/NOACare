-- UNAPPLIED PROPOSAL. Operational rollback is to disable the feature; retain signed history.
-- Schema removal is only for an unused independently authorized disposable installation.
BEGIN;
LOCK TABLE public.assessment_authorization_events IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.assessment_authorization_events) THEN
    RAISE EXCEPTION 'Refusing to remove persisted clinical authorization history';
  END IF;
END;
$$;
DROP TABLE public.assessment_authorization_events;
DROP FUNCTION public.noacare_validate_authorization_event();
DROP FUNCTION public.noacare_reject_authorization_mutation();
COMMIT;
