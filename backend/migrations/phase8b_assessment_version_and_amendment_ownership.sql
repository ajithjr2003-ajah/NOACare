-- NOACare Phase 8B: assessment optimistic concurrency + amendment ownership integrity
-- Apply ONLY to noacare_test first. Take a verified backup before execution.
BEGIN;

ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.assessments'::regclass
      AND conname = 'uq_assessments_id_patient_professional'
  ) THEN
    ALTER TABLE public.assessments
      ADD CONSTRAINT uq_assessments_id_patient_professional
      UNIQUE (id, patient_id, professional_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.assessment_amendments'::regclass
      AND conname = 'fk_amendment_patient_professional_owner'
  ) THEN
    ALTER TABLE public.assessment_amendments
      ADD CONSTRAINT fk_amendment_patient_professional_owner
      FOREIGN KEY (patient_id, professional_id)
      REFERENCES public.patients (id, professional_id)
      ON UPDATE NO ACTION ON DELETE RESTRICT NOT VALID;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.assessment_amendments'::regclass
      AND conname = 'fk_amendment_source_assessment_owner'
  ) THEN
    ALTER TABLE public.assessment_amendments
      ADD CONSTRAINT fk_amendment_source_assessment_owner
      FOREIGN KEY (source_assessment_id, patient_id, professional_id)
      REFERENCES public.assessments (id, patient_id, professional_id)
      ON UPDATE NO ACTION ON DELETE RESTRICT NOT VALID;
  END IF;
END $$;

ALTER TABLE public.assessment_amendments
  VALIDATE CONSTRAINT fk_amendment_patient_professional_owner;
ALTER TABLE public.assessment_amendments
  VALIDATE CONSTRAINT fk_amendment_source_assessment_owner;

COMMIT;
