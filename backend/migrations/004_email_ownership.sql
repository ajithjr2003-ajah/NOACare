-- Account email verification. Apply before the 1.02 backend.
-- No existing identity is marked verified. Older releases ignore these additions.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.healthcare_professionals ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
CREATE TABLE IF NOT EXISTS public.email_ownership_challenges (
  scope_key char(64) PRIMARY KEY,
  challenge_id uuid UNIQUE NOT NULL,
  proof char(64) NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  window_start timestamptz NOT NULL DEFAULT now(),
  send_count smallint NOT NULL DEFAULT 1 CHECK (send_count BETWEEN 1 AND 5),
  consumed boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS email_ownership_issued_idx ON public.email_ownership_challenges(issued_at);
COMMIT;
