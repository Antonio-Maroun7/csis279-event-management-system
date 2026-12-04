-- Migration 011: notifications. The database writes them, the API only reads them:
--
--   1. trg_registrations_notify (after INSERT on registrations):
--        attendee  -> "registered" with the ticket code
--        organizer -> "sold_out" when the last seat was just taken (once per event)
--   2. trg_tickets_notify_check_in (after a ticket is checked in) -> "checked_in"
--   3. trg_events_notify (after UPDATE on events), to every confirmed attendee:
--        event cancelled                           -> "cancelled"
--        published event: new time, venue or title -> "updated"
--   4. send_event_reminders(): "reminder" 24 hours before the event, once per
--      attendee (called every 5 minutes by NotificationsScheduler)
--   5. trg_notifications_publish (after INSERT on notifications): pg_notify on the
--      channel 'notification_added'. The API LISTENs to it and pushes the
--      notification to the user's browser right away (GraphQL subscription).
--      pg_notify is sent only on COMMIT: a rolled-back change notifies nobody.
--   6. trg_notifications_only_mark_read: a notification can only go unread -> read
--
-- Safe to run more than once.
-- Run: psql -U postgres -d event_management_system -f database/migrations/011_notifications.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── Table rules ────────────────────────────────────────────────
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
    CHECK (type IN ('registered', 'checked_in', 'updated', 'cancelled', 'reminder', 'sold_out'));

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS chk_notifications_message;
ALTER TABLE public.notifications ADD CONSTRAINT chk_notifications_message
    CHECK (btrim(message) <> '' AND length(message) <= 500);

-- notifications belong to their user: deleting the user deletes them
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS fk_notification_user;
ALTER TABLE public.notifications ADD CONSTRAINT fk_notification_user
    FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- the bell lists the newest first
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON public.notifications (user_id, created_at DESC, id DESC);

-- one reminder per attendee and event, one "sold out" per event
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_reminder
    ON public.notifications (user_id, event_id) WHERE type = 'reminder';
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_sold_out
    ON public.notifications (event_id) WHERE type = 'sold_out';

-- ── 6. Only "mark as read" ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.check_notification_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.user_id <> OLD.user_id OR NEW.event_id <> OLD.event_id
       OR NEW.type <> OLD.type OR NEW.message <> OLD.message
       OR NEW.created_at <> OLD.created_at THEN
        RAISE EXCEPTION 'A notification cannot be changed, only marked as read';
    END IF;
    IF OLD.is_read AND NOT NEW.is_read THEN
        RAISE EXCEPTION 'A read notification cannot become unread';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_only_mark_read ON public.notifications;
CREATE TRIGGER trg_notifications_only_mark_read
    BEFORE UPDATE ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.check_notification_update();

-- ── 5. Real time: tell the API ─────────────────────────────────
CREATE OR REPLACE FUNCTION public.publish_notification()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    -- only the ids travel: the API reads the row itself
    PERFORM pg_notify(
        'notification_added',
        json_build_object('id', NEW.id, 'userId', NEW.user_id)::text
    );
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_publish ON public.notifications;
CREATE TRIGGER trg_notifications_publish
    AFTER INSERT ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.publish_notification();

-- ── 1. Registered / sold out ───────────────────────────────────
-- runs after trg_registrations_create_ticket (same event, alphabetical order),
-- so the ticket already exists
CREATE OR REPLACE FUNCTION public.notify_registration()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    event_row record;
    code text;
    seats_taken integer;
BEGIN
    SELECT title, capacity, organizer_id INTO event_row
    FROM public.events WHERE id = NEW.event_id;
    SELECT ticket_code INTO code FROM public.tickets WHERE registration_id = NEW.id;

    INSERT INTO public.notifications (user_id, event_id, type, message)
    VALUES (NEW.user_id, NEW.event_id, 'registered',
            format('You are registered for "%s". Your ticket code is %s', event_row.title, code));

    SELECT count(*) INTO seats_taken
    FROM public.registrations
    WHERE event_id = NEW.event_id AND status = 'confirmed';
    IF seats_taken >= event_row.capacity THEN
        INSERT INTO public.notifications (user_id, event_id, type, message)
        VALUES (event_row.organizer_id, NEW.event_id, 'sold_out',
                format('"%s" is sold out: all %s seats are taken', event_row.title, event_row.capacity))
        ON CONFLICT (event_id) WHERE type = 'sold_out' DO NOTHING;
    END IF;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_registrations_notify ON public.registrations;
CREATE TRIGGER trg_registrations_notify
    AFTER INSERT ON public.registrations
    FOR EACH ROW EXECUTE FUNCTION public.notify_registration();

-- ── 2. Checked in ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.notify_check_in()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO public.notifications (user_id, event_id, type, message)
    SELECT r.user_id, r.event_id, 'checked_in',
           format('Welcome to "%s"! Your ticket was checked in', e.title)
    FROM public.registrations r
    JOIN public.events e ON e.id = r.event_id
    WHERE r.id = NEW.registration_id;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_tickets_notify_check_in ON public.tickets;
CREATE TRIGGER trg_tickets_notify_check_in
    AFTER UPDATE OF checked_in_at ON public.tickets
    FOR EACH ROW
    WHEN (OLD.checked_in_at IS NULL AND NEW.checked_in_at IS NOT NULL)
    EXECUTE FUNCTION public.notify_check_in();

-- ── 3. Event cancelled or changed ──────────────────────────────
CREATE OR REPLACE FUNCTION public.notify_event_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    notification_type text;
    message text;
    changes text[] := '{}';
    venue_name text;
BEGIN
    IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
        notification_type := 'cancelled';
        message := format('"%s" was cancelled', NEW.title);
    ELSIF NEW.status = 'published' AND OLD.status = 'published' THEN
        IF NEW.start_time <> OLD.start_time OR NEW.end_time <> OLD.end_time THEN
            changes := changes || 'new date and time'::text;
        END IF;
        IF NEW.venue_id <> OLD.venue_id THEN
            SELECT name INTO venue_name FROM public.venues WHERE id = NEW.venue_id;
            changes := changes || format('new venue: %s', venue_name);
        END IF;
        IF NEW.title <> OLD.title THEN
            changes := changes || format('new name (was "%s")', OLD.title);
        END IF;
        IF cardinality(changes) = 0 THEN
            RETURN NULL; -- e.g. only the description changed: nobody is disturbed
        END IF;
        notification_type := 'updated';
        message := format('"%s" was updated: %s', NEW.title, array_to_string(changes, ', '));
    ELSE
        RETURN NULL; -- published, completed...: nothing to tell
    END IF;

    INSERT INTO public.notifications (user_id, event_id, type, message)
    SELECT r.user_id, NEW.id, notification_type, message
    FROM public.registrations r
    WHERE r.event_id = NEW.id AND r.status = 'confirmed';
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_events_notify ON public.events;
CREATE TRIGGER trg_events_notify
    AFTER UPDATE ON public.events
    FOR EACH ROW EXECUTE FUNCTION public.notify_event_change();

-- ── 4. Reminders ───────────────────────────────────────────────
-- returns how many reminders were sent; running it again sends nothing twice
CREATE OR REPLACE FUNCTION public.send_event_reminders()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
    sent integer;
BEGIN
    INSERT INTO public.notifications (user_id, event_id, type, message)
    SELECT r.user_id, e.id, 'reminder',
           format('Reminder: "%s" starts in less than 24 hours at %s', e.title, v.name)
    FROM public.events e
    JOIN public.venues v ON v.id = e.venue_id
    JOIN public.registrations r ON r.event_id = e.id AND r.status = 'confirmed'
    WHERE e.status = 'published'
      AND e.start_time > NOW()
      AND e.start_time <= NOW() + interval '24 hours'
    ON CONFLICT (user_id, event_id) WHERE type = 'reminder' DO NOTHING;

    GET DIAGNOSTICS sent = ROW_COUNT;
    RETURN sent;
END;
$$;

COMMIT;