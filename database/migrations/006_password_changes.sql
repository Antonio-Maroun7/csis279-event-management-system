-- Migration 006: password changes log out the other devices.
--
--   1. users.password_changed_at: when the password was last changed
--   2. a trigger keeps it up to date whenever password_hash changes,
--      whoever changes it (the new API, the old API, pgAdmin)
--
-- The API compares it with the "issued at" time inside each JWT: a token created
-- before the last password change is refused, so changing your password signs
-- out every other device (and anyone who stole an old token).
-- Safe to run more than once.
-- Run: psql -U postgres -d event_management_system -f database/migrations/006_password_changes.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── 1. The column ──────────────────────────────────────────────
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password_changed_at timestamptz;

-- existing accounts: count from when they were created, so nobody is logged out by the upgrade
UPDATE public.users SET password_changed_at = created_at WHERE password_changed_at IS NULL;

ALTER TABLE public.users ALTER COLUMN password_changed_at SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE public.users ALTER COLUMN password_changed_at SET NOT NULL;

-- ── 2. Kept up to date by the database ─────────────────────────
CREATE OR REPLACE FUNCTION public.set_password_changed_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.password_hash IS DISTINCT FROM OLD.password_hash THEN
        NEW.password_changed_at := NOW();
    ELSE
        -- the client can't move it by hand (that would revive or kill sessions)
        NEW.password_changed_at := OLD.password_changed_at;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_password_changed_at ON public.users;
CREATE TRIGGER trg_users_password_changed_at
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.set_password_changed_at();

COMMIT;