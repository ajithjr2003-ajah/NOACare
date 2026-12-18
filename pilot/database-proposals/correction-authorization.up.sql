-- UNAPPLIED PROPOSAL. Review separately; this file is outside installer migration discovery.
BEGIN;

-- The amendment row must be immutable. The runtime role has no UPDATE grant
-- on amendments, so lock mutable source, patient and clinician rows instead.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid = 'public.assessment_amendments'::regclass
      AND tgname = 'noacare_amendment_append_only' AND tgenabled IN ('O', 'A')
      AND tgfoid = 'public.noacare_reject_history_mutation()'::regprocedure
  ) THEN
    RAISE EXCEPTION 'The separately reviewed amendment append-only guard must be installed';
  END IF;
END;
$$;

CREATE TABLE public.correction_authorization_events (
  correction_id bigint NOT NULL REFERENCES public.assessment_amendments(id) ON DELETE RESTRICT,
  event_sequence integer NOT NULL CHECK (event_sequence >= 1),
  assessment_version integer NOT NULL CHECK (assessment_version >= 1),
  decision text NOT NULL CHECK (decision IN ('approve', 'reject', 'revoke')),
  actor_id bigint NOT NULL REFERENCES public.healthcare_professionals(id) ON DELETE RESTRICT,
  rationale text NOT NULL CHECK (char_length(btrim(rationale)) BETWEEN 1 AND 2000),
  recorded_at timestamptz NOT NULL CHECK (recorded_at = date_trunc('milliseconds', recorded_at)),
  correction_sha256 text NOT NULL CHECK (correction_sha256 ~ '^[0-9a-f]{64}$'),
  previous_sha256 text CHECK (previous_sha256 ~ '^[0-9a-f]{64}$'),
  event_sha256 text NOT NULL CHECK (event_sha256 ~ '^[0-9a-f]{64}$'),
  key_fingerprint text NOT NULL CHECK (key_fingerprint ~ '^[0-9a-f]{64}$'),
  signature text NOT NULL CHECK (signature ~ '^[A-Za-z0-9+/]{86}==$'),
  PRIMARY KEY (correction_id, event_sequence),
  UNIQUE (event_sha256),
  CHECK ((event_sequence = 1) = (previous_sha256 IS NULL))
);

CREATE FUNCTION public.noacare_reject_correction_auth_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  RAISE EXCEPTION 'Correction authorization history is append-only';
END;
$$;

CREATE TRIGGER noacare_correction_auth_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON public.correction_authorization_events
FOR EACH STATEMENT EXECUTE FUNCTION public.noacare_reject_correction_auth_mutation();

CREATE FUNCTION public.noacare_validate_correction_auth_event()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  previous public.correction_authorization_events%ROWTYPE;
BEGIN
  PERFORM 1 FROM public.assessment_amendments c
  JOIN public.assessments a ON a.id = c.source_assessment_id AND a.patient_id = c.patient_id
    AND a.professional_id = c.professional_id
  JOIN public.patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
  JOIN public.healthcare_professionals h ON h.id = a.professional_id
  WHERE c.id = NEW.correction_id AND c.professional_id = NEW.actor_id
    AND a.status = 'completed' AND a.completed_at IS NOT NULL
    AND a.version = NEW.assessment_version AND p.archived_at IS NULL
    AND h.account_status = 'active' AND h.professional_role = 'doctor'
  FOR UPDATE OF a, p, h;
  IF NOT FOUND THEN RAISE EXCEPTION 'Correction authorization requires a completed exact source version and an active owner doctor'; END IF;

  SELECT * INTO previous FROM public.correction_authorization_events
  WHERE correction_id = NEW.correction_id ORDER BY event_sequence DESC LIMIT 1;
  IF NEW.event_sequence <> coalesce(previous.event_sequence, 0) + 1
     OR NEW.previous_sha256 IS DISTINCT FROM previous.event_sha256
     OR NEW.assessment_version < coalesce(previous.assessment_version, 1) THEN
    RAISE EXCEPTION 'Authorization event does not extend the existing history';
  END IF;
  IF previous.assessment_version IS DISTINCT FROM NEW.assessment_version THEN
    IF NEW.decision = 'revoke' THEN RAISE EXCEPTION 'No approval exists to revoke for this version'; END IF;
  ELSE
    IF NEW.correction_sha256 IS DISTINCT FROM previous.correction_sha256
       OR (previous.decision = 'approve' AND NEW.decision <> 'revoke')
       OR (previous.decision = 'reject' AND NEW.decision <> 'approve')
       OR (previous.decision = 'revoke' AND NEW.decision = 'revoke') THEN
      RAISE EXCEPTION 'Invalid authorization transition or changed content for the same version';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER noacare_correction_auth_check_insert
BEFORE INSERT ON public.correction_authorization_events
FOR EACH ROW EXECUTE FUNCTION public.noacare_validate_correction_auth_event();

REVOKE ALL ON public.correction_authorization_events FROM PUBLIC;
GRANT SELECT, INSERT ON public.correction_authorization_events TO noacare_runtime_access;
COMMIT;
