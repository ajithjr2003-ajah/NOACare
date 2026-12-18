-- UNAPPLIED PROPOSAL. Review separately; this file is outside installer migration discovery.
BEGIN;

CREATE TABLE public.assessment_authorization_events (
  assessment_id bigint NOT NULL REFERENCES public.assessments(id) ON DELETE RESTRICT,
  event_sequence integer NOT NULL CHECK (event_sequence >= 1),
  assessment_version integer NOT NULL CHECK (assessment_version >= 1),
  decision text NOT NULL CHECK (decision IN ('approve', 'reject', 'revoke')),
  actor_id bigint NOT NULL REFERENCES public.healthcare_professionals(id) ON DELETE RESTRICT,
  rationale text NOT NULL CHECK (char_length(btrim(rationale)) BETWEEN 1 AND 2000),
  recorded_at timestamptz NOT NULL,
  assessment_sha256 text NOT NULL CHECK (assessment_sha256 ~ '^[0-9a-f]{64}$'),
  previous_sha256 text CHECK (previous_sha256 ~ '^[0-9a-f]{64}$'),
  event_sha256 text NOT NULL CHECK (event_sha256 ~ '^[0-9a-f]{64}$'),
  key_fingerprint text NOT NULL CHECK (key_fingerprint ~ '^[0-9a-f]{64}$'),
  signature text NOT NULL CHECK (signature ~ '^[A-Za-z0-9+/]{86}==$'),
  PRIMARY KEY (assessment_id, event_sequence),
  UNIQUE (event_sha256),
  CHECK ((event_sequence = 1) = (previous_sha256 IS NULL))
);

CREATE FUNCTION public.noacare_reject_authorization_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  RAISE EXCEPTION 'Clinical authorization history is append-only';
END;
$$;

CREATE TRIGGER noacare_authorization_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON public.assessment_authorization_events
FOR EACH STATEMENT EXECUTE FUNCTION public.noacare_reject_authorization_mutation();

CREATE FUNCTION public.noacare_validate_authorization_event()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  previous public.assessment_authorization_events%ROWTYPE;
BEGIN
  -- Serialize all writes for an assessment with the same row lock as the application.
  PERFORM 1 FROM public.assessments a
  JOIN public.patients p ON p.id = a.patient_id AND p.professional_id = a.professional_id
  JOIN public.healthcare_professionals h ON h.id = a.professional_id
  WHERE a.id = NEW.assessment_id AND a.professional_id = NEW.actor_id
    AND a.status = 'completed' AND a.completed_at IS NOT NULL
    AND a.version = NEW.assessment_version AND p.archived_at IS NULL
    AND h.account_status = 'active' AND h.professional_role = 'doctor'
  FOR UPDATE OF a, p, h;
  IF NOT FOUND THEN RAISE EXCEPTION 'Authorization requires a completed exact version and an active owner doctor'; END IF;

  SELECT * INTO previous FROM public.assessment_authorization_events
  WHERE assessment_id = NEW.assessment_id ORDER BY event_sequence DESC LIMIT 1;
  IF NEW.event_sequence <> coalesce(previous.event_sequence, 0) + 1
     OR NEW.previous_sha256 IS DISTINCT FROM previous.event_sha256
     OR NEW.assessment_version < coalesce(previous.assessment_version, 1) THEN
    RAISE EXCEPTION 'Authorization event does not extend the existing history';
  END IF;
  IF previous.assessment_version IS DISTINCT FROM NEW.assessment_version THEN
    IF NEW.decision = 'revoke' THEN RAISE EXCEPTION 'No approval exists to revoke for this version'; END IF;
  ELSE
    IF NEW.assessment_sha256 IS DISTINCT FROM previous.assessment_sha256
       OR (previous.decision = 'approve' AND NEW.decision <> 'revoke')
       OR (previous.decision = 'reject' AND NEW.decision <> 'approve')
       OR (previous.decision = 'revoke' AND NEW.decision = 'revoke') THEN
      RAISE EXCEPTION 'Invalid authorization transition or changed content for the same version';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER noacare_authorization_check_insert
BEFORE INSERT ON public.assessment_authorization_events
FOR EACH ROW EXECUTE FUNCTION public.noacare_validate_authorization_event();

REVOKE ALL ON public.assessment_authorization_events FROM PUBLIC;
GRANT SELECT, INSERT ON public.assessment_authorization_events TO noacare_runtime_access;
COMMIT;
