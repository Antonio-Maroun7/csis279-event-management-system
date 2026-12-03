-- Migration 008: venues for the final project.
--
--   1. max_capacity between 1 and 100000 (the midterm checked the upper limit in the API only)
--   2. name, address and city are cleaned by the database: "  Main   Hall " -> "Main Hall",
--      so the unique (name, city) index from migration 002 also catches extra spaces
--   3. a venue's max_capacity can't be lowered below the capacity of an event planned
--      there (draft or published); step 8 adds the other direction (event <= venue)
--   4. permissions venues:create / update / delete (admin gets them automatically)
--
-- A venue used by events still can't be deleted: its foreign key is ON DELETE RESTRICT.
-- Safe to run more than once.
-- Run: psql -U postgres -d event_management_system -f database/migrations/008_venues.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── 1. Capacity limit ──────────────────────────────────────────
ALTER TABLE public.venues DROP CONSTRAINT IF EXISTS chk_venues_max_capacity_limit;
ALTER TABLE public.venues ADD CONSTRAINT chk_venues_max_capacity_limit
    CHECK (max_capacity BETWEEN 1 AND 100000);

-- ── 2. Clean text ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.normalize_venue_text()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    -- trim, and turn any run of spaces/tabs into one space
    NEW.name := regexp_replace(btrim(NEW.name), '\s+', ' ', 'g');
    NEW.address := regexp_replace(btrim(NEW.address), '\s+', ' ', 'g');
    NEW.city := regexp_replace(btrim(NEW.city), '\s+', ' ', 'g');
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_venues_normalize_text ON public.venues;
CREATE TRIGGER trg_venues_normalize_text
    BEFORE INSERT OR UPDATE OF name, address, city ON public.venues
    FOR EACH ROW EXECUTE FUNCTION public.normalize_venue_text();

-- existing rows go through the same cleaning
UPDATE public.venues
SET name = name
WHERE name <> regexp_replace(btrim(name), '\s+', ' ', 'g')
   OR address <> regexp_replace(btrim(address), '\s+', ' ', 'g')
   OR city <> regexp_replace(btrim(city), '\s+', ' ', 'g');

-- ── 3. Capacity can't drop below a planned event ───────────────
CREATE OR REPLACE FUNCTION public.check_venue_capacity_for_events()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    largest integer;
BEGIN
    SELECT COALESCE(MAX(capacity), 0) INTO largest
    FROM public.events
    WHERE venue_id = NEW.id
      AND status IN ('draft', 'published');

    IF NEW.max_capacity < largest THEN
        RAISE EXCEPTION 'Max capacity cannot be lower than %: an event at this venue already has % seats',
            largest, largest;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_venues_capacity_for_events ON public.venues;
CREATE TRIGGER trg_venues_capacity_for_events
    BEFORE UPDATE OF max_capacity ON public.venues
    FOR EACH ROW
    WHEN (NEW.max_capacity < OLD.max_capacity)
    EXECUTE FUNCTION public.check_venue_capacity_for_events();

-- ── 4. Permissions ─────────────────────────────────────────────
INSERT INTO public.permissions (code, description) VALUES
    ('venues:create', 'Create venues'),
    ('venues:update', 'Edit venues'),
    ('venues:delete', 'Delete venues that no event uses')
ON CONFLICT (code) DO NOTHING;

COMMIT;