-- Migration 010: registrations and tickets. The database does the work:
--
--   1. trigger trg_registrations_check_rules (before INSERT): the event exists and is
--      published, has not started, the user isn't registered yet, and a seat is left.
--      The event row is locked (FOR UPDATE), so two people asking for the LAST seat at
--      the same moment are served one after the other: the second one gets "sold out".
--   2. trigger trg_registrations_create_ticket (after INSERT): every registration gets a
--      ticket with an unguessable code like EVT-X8K2P9T (pgcrypto, migration 003)
--   3. trigger trg_registrations_check_update: only confirmed -> cancelled, not after the
--      event started, not once checked in; cancelled_at is set by the database
--   4. trigger trg_tickets_check_update + function check_in_ticket(event, code):
--      a ticket is checked in once, never for a cancelled registration or event
--   5. permission registrations:create, given to attendees (admin gets it automatically)
--
-- The errors use their own SQLSTATE codes so the API can answer with the right status:
--   EM404 -> NOT_FOUND, EM409 -> CONFLICT (see sequelize-exception.filter.ts)
-- Safe to run more than once.
-- Run: psql -U postgres -d event_management_system -f database/migrations/010_registrations.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── Ticket codes ───────────────────────────────────────────────
-- "EVT-" + 7 characters. No 0/O or 1/I, so a code can be read aloud or typed;
-- 32 letters, so "byte % 32" picks each one with the same chance.
CREATE OR REPLACE FUNCTION public.generate_ticket_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
    alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    random_bytes bytea := gen_random_bytes(7);
    code text := 'EVT-';
BEGIN
    FOR i IN 0..6 LOOP
        code := code || substr(alphabet, get_byte(random_bytes, i) % 32 + 1, 1);
    END LOOP;
    RETURN code;
END;
$$;

-- ── 1. Registering ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.check_registration_rules()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    event_row record;
    seats_taken integer;
BEGIN
    IF NEW.status <> 'confirmed' THEN
        RAISE EXCEPTION 'A new registration must be confirmed';
    END IF;

    -- the lock: other registrations for this event wait here until we COMMIT
    SELECT status, capacity, start_time INTO event_row
    FROM public.events WHERE id = NEW.event_id
    FOR UPDATE;

    -- a draft doesn't exist for attendees
    IF NOT FOUND OR event_row.status = 'draft' THEN
        RAISE EXCEPTION USING ERRCODE = 'EM404', MESSAGE = 'Event not found';
    END IF;
    IF event_row.status <> 'published' THEN
        RAISE EXCEPTION USING ERRCODE = 'EM409',
            MESSAGE = format('This event was %s', event_row.status);
    END IF;
    IF event_row.start_time <= NOW() THEN
        RAISE EXCEPTION USING ERRCODE = 'EM409',
            MESSAGE = 'Registration is closed: this event has already started';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.registrations
        WHERE event_id = NEW.event_id AND user_id = NEW.user_id AND status = 'confirmed'
    ) THEN
        RAISE EXCEPTION USING ERRCODE = 'EM409', MESSAGE = 'You are already registered for this event';
    END IF;

    -- safe: the event row is locked, nobody else can take a seat until COMMIT
    SELECT count(*) INTO seats_taken
    FROM public.registrations
    WHERE event_id = NEW.event_id AND status = 'confirmed';
    IF seats_taken >= event_row.capacity THEN
        RAISE EXCEPTION USING ERRCODE = 'EM409', MESSAGE = 'This event is sold out';
    END IF;

    NEW.registered_at := NOW();
    NEW.cancelled_at := NULL;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_registrations_check_rules ON public.registrations;
CREATE TRIGGER trg_registrations_check_rules
    BEFORE INSERT ON public.registrations
    FOR EACH ROW EXECUTE FUNCTION public.check_registration_rules();

-- ── 2. Every registration gets a ticket ────────────────────────
CREATE OR REPLACE FUNCTION public.create_ticket_for_registration()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    failed_constraint text;
BEGIN
    LOOP
        BEGIN
            INSERT INTO public.tickets (registration_id, ticket_code)
            VALUES (NEW.id, public.generate_ticket_code());
            RETURN NULL;
        EXCEPTION WHEN unique_violation THEN
            -- 32^7 = 34 billion codes: a collision is very rare, then just try another one
            GET STACKED DIAGNOSTICS failed_constraint = CONSTRAINT_NAME;
            IF failed_constraint <> 'tickets_ticket_code_key' THEN
                RAISE;
            END IF;
        END;
    END LOOP;
END;
$$;

DROP TRIGGER IF EXISTS trg_registrations_create_ticket ON public.registrations;
CREATE TRIGGER trg_registrations_create_ticket
    AFTER INSERT ON public.registrations
    FOR EACH ROW EXECUTE FUNCTION public.create_ticket_for_registration();

-- registrations made before this migration without a ticket get one
INSERT INTO public.tickets (registration_id, ticket_code)
SELECT r.id, public.generate_ticket_code()
FROM public.registrations r
WHERE NOT EXISTS (SELECT 1 FROM public.tickets t WHERE t.registration_id = r.id);

-- ── 3. Cancelling ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.check_registration_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.event_id <> OLD.event_id OR NEW.user_id <> OLD.user_id THEN
        RAISE EXCEPTION 'A registration cannot be moved to another event or user';
    END IF;
    IF OLD.status = 'cancelled' THEN
        RAISE EXCEPTION USING ERRCODE = 'EM409', MESSAGE = 'This registration is already cancelled';
    END IF;

    IF NEW.status = 'cancelled' THEN
        IF EXISTS (
            SELECT 1 FROM public.tickets
            WHERE registration_id = NEW.id AND checked_in_at IS NOT NULL
        ) THEN
            RAISE EXCEPTION USING ERRCODE = 'EM409', MESSAGE = 'A checked-in ticket cannot be cancelled';
        END IF;
        IF EXISTS (
            SELECT 1 FROM public.events
            WHERE id = NEW.event_id AND start_time <= NOW() AND status <> 'cancelled'
        ) THEN
            RAISE EXCEPTION USING ERRCODE = 'EM409', MESSAGE = 'This event has already started';
        END IF;
        NEW.cancelled_at := NOW();
    END IF;

    NEW.registered_at := OLD.registered_at;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_registrations_check_update ON public.registrations;
CREATE TRIGGER trg_registrations_check_update
    BEFORE UPDATE ON public.registrations
    FOR EACH ROW EXECUTE FUNCTION public.check_registration_update();

-- ── 4. Check-in ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.check_ticket_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    registration_status text;
    event_status text;
    attendee text;
BEGIN
    IF NEW.registration_id <> OLD.registration_id OR NEW.ticket_code <> OLD.ticket_code THEN
        RAISE EXCEPTION 'A ticket code cannot be changed';
    END IF;

    IF NEW.checked_in_at IS DISTINCT FROM OLD.checked_in_at THEN
        SELECT r.status, e.status, u.first_name || ' ' || u.last_name
        INTO registration_status, event_status, attendee
        FROM public.registrations r
        JOIN public.events e ON e.id = r.event_id
        JOIN public.users u ON u.id = r.user_id
        WHERE r.id = NEW.registration_id;

        IF OLD.checked_in_at IS NOT NULL THEN
            RAISE EXCEPTION USING ERRCODE = 'EM409',
                MESSAGE = format('%s was already checked in', attendee);
        END IF;
        IF registration_status = 'cancelled' THEN
            RAISE EXCEPTION USING ERRCODE = 'EM409', MESSAGE = 'This registration was cancelled';
        END IF;
        IF event_status = 'cancelled' THEN
            RAISE EXCEPTION USING ERRCODE = 'EM409', MESSAGE = 'This event was cancelled';
        END IF;
        -- the database's clock, not the client's
        NEW.checked_in_at := NOW();
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tickets_check_update ON public.tickets;
CREATE TRIGGER trg_tickets_check_update
    BEFORE UPDATE ON public.tickets
    FOR EACH ROW EXECUTE FUNCTION public.check_ticket_update();

-- checks in the ticket with this code for this event; returns its registration id
CREATE OR REPLACE FUNCTION public.check_in_ticket(p_event_id integer, p_ticket_code text)
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
    registration_id integer;
BEGIN
    UPDATE public.tickets t
    SET checked_in_at = NOW()
    FROM public.registrations r
    WHERE r.id = t.registration_id
      AND r.event_id = p_event_id
      AND t.ticket_code = upper(btrim(p_ticket_code))
    RETURNING r.id INTO registration_id;

    IF registration_id IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'EM404', MESSAGE = 'No ticket with this code for this event';
    END IF;
    RETURN registration_id;
END;
$$;

-- ── 5. Permission ──────────────────────────────────────────────
INSERT INTO public.permissions (code, description) VALUES
    ('registrations:create', 'Register for events')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM public.roles, public.permissions
WHERE roles.name = 'attendee' AND permissions.code = 'registrations:create'
ON CONFLICT DO NOTHING;

COMMIT;