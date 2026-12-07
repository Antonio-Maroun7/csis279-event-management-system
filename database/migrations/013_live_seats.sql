-- Migration 013: live seat counts.
--
-- Every change that can move the number of free seats of an event tells the
-- API, which pushes it to the browsers showing that event (GraphQL
-- subscription eventSeatsChanged). The numbers are computed HERE, from the
-- confirmed registrations, so the API never has to guess or count again:
--
--   1. notify_event_seats(event): pg_notify('event_seats_changed',
--      {"eventId", "seatsTaken", "seatsLeft", "status"}); drafts are never
--      broadcast (nobody but their organizer can see them)
--   2. trg_registrations_seats: after a registration is created, or its
--      status changes (confirmed -> cancelled)
--   3. trg_events_seats: after an event's capacity or status changes
--      (capacity raised, event published / cancelled / completed)
--
-- Like the notifications of migration 011, pg_notify is only delivered on
-- COMMIT: a rolled-back registration moves nobody's counter. Identical
-- payloads sent in one transaction are delivered once.
-- Safe to run more than once.
-- Run: psql -h localhost -p 5433 -U postgres -d event_management_system -f database/migrations/013_live_seats.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── 1. Compute and send ────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.notify_event_seats(p_event_id integer)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    ev record;
    taken integer;
BEGIN
    SELECT e.capacity, e.status INTO ev
    FROM public.events e
    WHERE e.id = p_event_id;

    -- deleted meanwhile, or a draft: nothing public to tell
    IF NOT FOUND OR ev.status = 'draft' THEN
        RETURN;
    END IF;

    SELECT count(*)::integer INTO taken
    FROM public.registrations r
    WHERE r.event_id = p_event_id
      AND r.status = 'confirmed';

    PERFORM pg_notify(
        'event_seats_changed',
        json_build_object(
            'eventId', p_event_id,
            'seatsTaken', taken,
            'seatsLeft', GREATEST(ev.capacity - taken, 0),
            'status', ev.status
        )::text
    );
END;
$$;

COMMENT ON FUNCTION public.notify_event_seats(integer) IS
    'Sends the seat numbers of a non-draft event on channel event_seats_changed (migration 013)';

-- ── 2 + 3. Trigger function shared by both tables ──────────────
CREATE OR REPLACE FUNCTION public.publish_event_seats()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_TABLE_NAME = 'registrations' THEN
        PERFORM public.notify_event_seats(NEW.event_id);
    ELSE
        PERFORM public.notify_event_seats(NEW.id);
    END IF;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_registrations_seats ON public.registrations;
CREATE TRIGGER trg_registrations_seats
    AFTER INSERT OR UPDATE OF status ON public.registrations
    FOR EACH ROW
    EXECUTE FUNCTION public.publish_event_seats();

DROP TRIGGER IF EXISTS trg_events_seats ON public.events;
CREATE TRIGGER trg_events_seats
    AFTER UPDATE OF capacity, status ON public.events
    FOR EACH ROW
    WHEN (OLD.capacity IS DISTINCT FROM NEW.capacity
          OR OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION public.publish_event_seats();

COMMIT;
