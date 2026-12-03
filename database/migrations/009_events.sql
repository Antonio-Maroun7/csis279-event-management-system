-- Migration 009: events for the final project. Every event rule of the midterm
-- service now lives in PostgreSQL:
--
--   1. limits: capacity and price at most 100000, description at most 5000 characters
--   2. NO DOUBLE BOOKING: an EXCLUDE constraint refuses two draft/published events at
--      the same venue whose times overlap ([start, end): 10-12 and 12-14 are fine)
--   3. trigger trg_events_check_rules, before every INSERT / UPDATE:
--        - a new event is a draft or published; the organizer never changes
--        - allowed status moves: draft -> published / cancelled,
--                                published -> cancelled / completed (completed only after it ends)
--        - cancelled and completed events, and events that already ended, can't be changed
--        - the start must be in the future (new event, moved start, publishing)
--        - capacity <= the venue's max capacity (the venue row is locked meanwhile)
--        - the category exists and is not hidden (when it is chosen)
--        - capacity can't drop below the confirmed registrations
--   4. trigger trg_events_only_delete_drafts: published events are cancelled, not deleted
--   5. complete_past_events(): marks ended published events as completed
--      (the API runs it every 5 minutes; it also runs once here)
--   6. permissions events:create (organizers: create and manage their own events)
--      and events:manage_any (admin: manage everybody's events)
-- Safe to run more than once.
--
-- Before running it, this must return no rows (two active events overlapping at a venue):
--   SELECT a.id, b.id FROM events a JOIN events b ON a.venue_id = b.venue_id AND a.id < b.id
--   WHERE a.status IN ('draft','published') AND b.status IN ('draft','published')
--     AND a.start_time < b.end_time AND b.start_time < a.end_time;
--
-- Run: psql -U postgres -d event_management_system -f database/migrations/009_events.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── 1. Limits ──────────────────────────────────────────────────
ALTER TABLE public.events DROP CONSTRAINT IF EXISTS chk_events_limits;
ALTER TABLE public.events ADD CONSTRAINT chk_events_limits
    CHECK (capacity <= 100000
           AND price <= 100000
           AND (description IS NULL OR char_length(description) <= 5000));

-- ── 5. Ended published events become completed ─────────────────
-- (created first, so the rules below only see events that are really active)
CREATE OR REPLACE FUNCTION public.complete_past_events()
RETURNS integer
LANGUAGE sql
AS $$
    WITH done AS (
        UPDATE public.events
        SET status = 'completed'
        WHERE status = 'published' AND end_time <= NOW()
        RETURNING 1
    )
    SELECT count(*)::int FROM done;
$$;

SELECT public.complete_past_events();

-- ── 2. No double booking ───────────────────────────────────────
-- btree_gist (migration 003) lets one GiST index compare venue_id with "=" and
-- the time ranges with "&&" (overlaps). Cancelled / completed events don't block.
ALTER TABLE public.events DROP CONSTRAINT IF EXISTS excl_events_venue_time;
ALTER TABLE public.events ADD CONSTRAINT excl_events_venue_time
    EXCLUDE USING gist (
        venue_id WITH =,
        tstzrange(start_time, end_time, '[)') WITH &&
    )
    WHERE (status IN ('draft', 'published'));

-- ── 3. Event rules ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.check_event_rules()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    venue_capacity integer;
    category_active boolean;
    seats_taken integer;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status NOT IN ('draft', 'published') THEN
            RAISE EXCEPTION 'A new event must be a draft or published';
        END IF;
    ELSE
        -- finished events are history
        IF OLD.status IN ('cancelled', 'completed') THEN
            RAISE EXCEPTION 'A % event cannot be changed', OLD.status;
        END IF;
        IF OLD.end_time <= NOW() AND NEW.status <> 'completed' THEN
            RAISE EXCEPTION 'This event has already ended and cannot be changed';
        END IF;
        IF NEW.organizer_id <> OLD.organizer_id THEN
            RAISE EXCEPTION 'The organizer of an event cannot be changed';
        END IF;
        IF NEW.status <> OLD.status AND NOT (
               (OLD.status = 'draft' AND NEW.status IN ('published', 'cancelled'))
            OR (OLD.status = 'published' AND NEW.status IN ('cancelled', 'completed'))
        ) THEN
            RAISE EXCEPTION 'An event cannot go from % to %', OLD.status, NEW.status;
        END IF;
        IF NEW.status = 'completed' AND NEW.end_time > NOW() THEN
            RAISE EXCEPTION 'An event can only be completed after it ends';
        END IF;
    END IF;

    -- the start must be in the future for a new event, a moved start, or when publishing
    IF (TG_OP = 'INSERT' OR NEW.start_time <> OLD.start_time) AND NEW.start_time <= NOW() THEN
        RAISE EXCEPTION 'Start time must be in the future';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.status = 'draft' AND NEW.status = 'published'
       AND NEW.start_time <= NOW() THEN
        RAISE EXCEPTION 'The start time has already passed: edit the dates before publishing';
    END IF;

    -- capacity <= venue capacity; FOR SHARE stops the venue's capacity from
    -- being lowered until this transaction ends (see trg_venues_capacity_for_events)
    IF TG_OP = 'INSERT' OR NEW.venue_id <> OLD.venue_id OR NEW.capacity <> OLD.capacity THEN
        SELECT max_capacity INTO venue_capacity
        FROM public.venues WHERE id = NEW.venue_id
        FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Venue not found';
        END IF;
        IF NEW.capacity > venue_capacity THEN
            RAISE EXCEPTION 'Capacity cannot be more than the venue capacity (% seats)', venue_capacity;
        END IF;
    END IF;

    -- a hidden category can't be chosen (events that already have it keep it)
    IF TG_OP = 'INSERT' OR NEW.category_id <> OLD.category_id THEN
        SELECT is_active INTO category_active
        FROM public.categories WHERE id = NEW.category_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Category not found';
        END IF;
        IF NOT category_active THEN
            RAISE EXCEPTION 'This category is hidden and cannot be used for new events';
        END IF;
    END IF;

    -- capacity can't drop below the seats already taken
    IF TG_OP = 'UPDATE' AND NEW.capacity < OLD.capacity THEN
        SELECT count(*) INTO seats_taken
        FROM public.registrations
        WHERE event_id = NEW.id AND status = 'confirmed';
        IF NEW.capacity < seats_taken THEN
            RAISE EXCEPTION 'Capacity cannot be lower than the % seats already taken', seats_taken;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_events_check_rules ON public.events;
CREATE TRIGGER trg_events_check_rules
    BEFORE INSERT OR UPDATE ON public.events
    FOR EACH ROW EXECUTE FUNCTION public.check_event_rules();

-- ── 4. Only drafts can be deleted ──────────────────────────────
CREATE OR REPLACE FUNCTION public.only_delete_draft_events()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.status <> 'draft' THEN
        RAISE EXCEPTION 'Only draft events can be deleted. Cancel the event instead.';
    END IF;
    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_events_only_delete_drafts ON public.events;
CREATE TRIGGER trg_events_only_delete_drafts
    BEFORE DELETE ON public.events
    FOR EACH ROW EXECUTE FUNCTION public.only_delete_draft_events();

-- ── 6. Permissions ─────────────────────────────────────────────
INSERT INTO public.permissions (code, description) VALUES
    ('events:create',     'Create events and manage your own events'),
    ('events:manage_any', 'Manage every event, including other organizers'' drafts')
ON CONFLICT (code) DO NOTHING;

-- organizers create events (admin gets both permissions automatically)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM public.roles, public.permissions
WHERE roles.name = 'organizer' AND permissions.code = 'events:create'
ON CONFLICT DO NOTHING;

COMMIT;