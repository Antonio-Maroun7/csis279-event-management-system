-- Migration 003: database foundation for the final project.
-- The database enforces the rules itself, so every client (REST, GraphQL, pgAdmin)
-- gets the same behaviour.
--   1. extensions used by the next migrations
--   2. updated_at maintained by a trigger instead of by the application
--   3. case-insensitive uniqueness for e-mails and category names
--   4. no blank names or titles
-- Safe to run more than once.
-- Run: psql -U postgres -d event_management_system -f database/migrations/003_final_foundation.sql

BEGIN;

-- hide the harmless "does not exist, skipping" notices of the DROP ... IF EXISTS lines
SET LOCAL client_min_messages = warning;

-- ── 1. Extensions ──────────────────────────────────────────────
-- btree_gist: lets an EXCLUDE constraint mix "=" (venue) and "&&" (time range) -> no double booking (migration 004)
-- pgcrypto:   gen_random_bytes() for unguessable ticket codes (migration 005)
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── 2. updated_at is set by the database ───────────────────────
-- Fires before every UPDATE: whatever the client sends, updated_at becomes NOW().
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_categories_updated_at ON public.categories;
CREATE TRIGGER trg_categories_updated_at
    BEFORE UPDATE ON public.categories
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_venues_updated_at ON public.venues;
CREATE TRIGGER trg_venues_updated_at
    BEFORE UPDATE ON public.venues
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at
    BEFORE UPDATE ON public.events
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── 3. Case-insensitive uniqueness ─────────────────────────────
-- "Sara@Mail.com" and "sara@mail.com" are the same account.
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_email_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON public.users (LOWER(email));

-- "Sports" and "sports" are the same category.
ALTER TABLE public.categories DROP CONSTRAINT IF EXISTS categories_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_name_lower ON public.categories (LOWER(name));

-- ── 4. No blank names ──────────────────────────────────────────
-- btrim() removes spaces, so "   " is rejected like "".
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS chk_users_names_not_blank;
ALTER TABLE public.users ADD CONSTRAINT chk_users_names_not_blank
    CHECK (btrim(first_name) <> '' AND btrim(last_name) <> '');

ALTER TABLE public.categories DROP CONSTRAINT IF EXISTS chk_categories_name_not_blank;
ALTER TABLE public.categories ADD CONSTRAINT chk_categories_name_not_blank
    CHECK (btrim(name) <> '');

ALTER TABLE public.venues DROP CONSTRAINT IF EXISTS chk_venues_text_not_blank;
ALTER TABLE public.venues ADD CONSTRAINT chk_venues_text_not_blank
    CHECK (btrim(name) <> '' AND btrim(address) <> '' AND btrim(city) <> '');

ALTER TABLE public.events DROP CONSTRAINT IF EXISTS chk_events_title_not_blank;
ALTER TABLE public.events ADD CONSTRAINT chk_events_title_not_blank
    CHECK (btrim(title) <> '');

COMMIT;