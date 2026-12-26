-- NOACare migration history.
-- This file is intended to run only after a verified fresh baseline.
-- Do not run against an existing database without a reviewed upgrade plan.

CREATE TABLE public.schema_migrations (
    version TEXT PRIMARY KEY,
    description TEXT NOT NULL,
    checksum CHAR(64) NOT NULL
        CHECK (checksum ~ '^[0-9a-f]{64}$'),
    applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
