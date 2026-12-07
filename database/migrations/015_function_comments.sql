-- Migration 015: documentation of every SQL function, inside the database.
--
-- No rule changes here: only COMMENT ON FUNCTION, so pgAdmin ("Comment"
-- field) and psql (\df+) show what each function does, its parameters, what
-- it returns and the errors it raises. The source of each function, with its
-- detailed comments, is in the migration named in brackets.
-- Safe to run more than once (COMMENT replaces the previous text).
-- Run: psql -h localhost -p 5433 -U postgres -d event_management_system -f database/migrations/015_function_comments.sql

BEGIN;

-- ── Shared (003) ───────────────────────────────────────────────
COMMENT ON FUNCTION public.set_updated_at() IS
    'Trigger (BEFORE UPDATE): sets updated_at = NOW() on every changed row. Returns NEW. [003]';

-- ── RBAC (004) ─────────────────────────────────────────────────
COMMENT ON FUNCTION public.assign_initial_role() IS
    'Trigger (AFTER INSERT on users): gives a new account the role named in users.role, else the default role (is_default). [004]';
COMMENT ON FUNCTION public.ensure_an_admin_remains() IS
    'Deferred constraint trigger (user_roles): raises "There must always be at least one admin" when the last admin assignment disappears at COMMIT. [004]';
COMMENT ON FUNCTION public.grant_permission_to_system_roles() IS
    'Trigger (AFTER INSERT on permissions): every system role (admin) receives the new permission. [004]';
COMMENT ON FUNCTION public.protect_system_roles() IS
    'Trigger (BEFORE UPDATE/DELETE on roles): raises when a system role (admin) would be edited or deleted. [004]';
COMMENT ON FUNCTION public.user_permission_codes(integer) IS
    'p_user_id: a user. Returns the distinct permission codes of all the user''s roles (e.g. events:create). Used by the API for every permission check. [004]';

-- ── Two-factor authentication (005) ────────────────────────────
COMMENT ON FUNCTION public.hash_backup_code(text) IS
    'p_code: a backup code as typed (case, spaces and dashes ignored). Returns its SHA-256 hex hash. [005]';
COMMENT ON FUNCTION public.generate_backup_codes(integer, integer) IS
    'p_user_id, p_count (default 10): replaces the user''s backup codes with new random ones (pgcrypto). Returns the plain codes once; only their hashes are stored. [005]';
COMMENT ON FUNCTION public.use_backup_code(integer, text) IS
    'p_user_id, p_code: marks a matching unused backup code as used in one UPDATE (never twice, even concurrently). Returns true when a code was used. [005]';
COMMENT ON FUNCTION public.clear_two_factor_when_disabled() IS
    'Trigger (BEFORE UPDATE OF two_factor_enabled on users): turning 2FA off removes the secret and the backup codes. [005]';

-- ── Passwords (006) ────────────────────────────────────────────
COMMENT ON FUNCTION public.set_password_changed_at() IS
    'Trigger (BEFORE UPDATE on users): sets password_changed_at when password_hash changes, so older JWTs are refused by the API. [006]';

-- ── Categories and venues (007, 008) ───────────────────────────
COMMENT ON FUNCTION public.normalize_category_name() IS
    'Trigger (BEFORE INSERT/UPDATE OF name on categories): trims the name and collapses repeated spaces. [007]';
COMMENT ON FUNCTION public.normalize_venue_text() IS
    'Trigger (BEFORE INSERT/UPDATE on venues): trims name, address and city and collapses repeated spaces. [008]';
COMMENT ON FUNCTION public.check_venue_capacity_for_events() IS
    'Trigger (BEFORE UPDATE OF max_capacity on venues): raises "Max capacity cannot be lower than N..." when a draft/published event there needs more seats. [008]';

-- ── Events (009) ───────────────────────────────────────────────
COMMENT ON FUNCTION public.check_event_rules() IS
    'Trigger (BEFORE INSERT/UPDATE on events): new event is draft or published; legal status moves only; start in the future; capacity <= venue; category active; capacity >= confirmed seats; organizer never changes. Raises P0001 with a readable message. [009]';
COMMENT ON FUNCTION public.only_delete_draft_events() IS
    'Trigger (BEFORE DELETE on events): raises unless the event is a draft (published events are cancelled, never deleted). [009]';
COMMENT ON FUNCTION public.complete_past_events() IS
    'Marks published events whose end_time has passed as completed. Returns how many were updated. Called by the API scheduler. [009]';

-- ── Registrations and tickets (010) ────────────────────────────
COMMENT ON FUNCTION public.check_registration_rules() IS
    'Trigger (BEFORE INSERT on registrations): locks the event row (FOR UPDATE), then requires published, not started, not already registered and a free seat. Raises EM404 / EM409 ("This event is sold out"...). [010]';
COMMENT ON FUNCTION public.check_registration_update() IS
    'Trigger (BEFORE UPDATE on registrations): only confirmed -> cancelled, before the event starts and before check-in; sets cancelled_at. Raises EM409 otherwise. [010]';
COMMENT ON FUNCTION public.create_ticket_for_registration() IS
    'Trigger (AFTER INSERT on registrations): creates the ticket with a unique random code (generate_ticket_code). [010]';
COMMENT ON FUNCTION public.generate_ticket_code() IS
    'Returns a random unguessable ticket code like EVT-X8K2P9T (pgcrypto). [010]';
COMMENT ON FUNCTION public.check_ticket_update() IS
    'Trigger (BEFORE UPDATE on tickets): the code never changes and a check-in is never undone. [010]';
COMMENT ON FUNCTION public.check_in_ticket(integer, text) IS
    'p_event_id, p_ticket_code: checks the ticket in. Returns the registration id. Raises EM404 (no such ticket for this event) / EM409 (already checked in, registration or event cancelled). [010]';

-- ── Notifications (011) ────────────────────────────────────────
COMMENT ON FUNCTION public.notify_registration() IS
    'Trigger (AFTER INSERT on registrations): writes "registered" for the attendee and, when the last seat was taken, "sold_out" for the organizer (once per event). [011]';
COMMENT ON FUNCTION public.notify_check_in() IS
    'Trigger (AFTER UPDATE OF checked_in_at on tickets): writes "checked_in" for the attendee. [011]';
COMMENT ON FUNCTION public.notify_event_change() IS
    'Trigger (AFTER UPDATE on events): writes "cancelled" or "updated" (new time, venue or title of a published event) for every confirmed attendee. [011]';
COMMENT ON FUNCTION public.check_notification_update() IS
    'Trigger (BEFORE UPDATE on notifications): only is_read may change, and only from false to true. [011]';
COMMENT ON FUNCTION public.publish_notification() IS
    'Trigger (AFTER INSERT on notifications): pg_notify(''notification_added'', {"id", "userId"}); delivered on COMMIT to the API (subscription notificationAdded). [011]';
COMMENT ON FUNCTION public.send_event_reminders() IS
    'Writes a "reminder" for each confirmed attendee of a published event starting within 24 hours (once per attendee). Returns how many were written. Called every 5 minutes by the API scheduler. [011]';

-- ── Face recognition (012) ─────────────────────────────────────
COMMENT ON FUNCTION public.match_face(integer, vector, double precision, double precision) IS
    'p_event_id, p_embedding (512-d, length 1), p_max_distance (0.40), p_min_margin (0.05): the confirmed attendee of the event whose face is closest (cosine distance). Returns registration_id, user_id, distance. Raises EM404 (nobody close enough) / EM409 (two attendees within the margin). [012]';
COMMENT ON FUNCTION public.check_in_by_face(integer, vector) IS
    'p_event_id, p_embedding: match_face + check_in_ticket, so every check-in rule and notification applies. Returns registration_id and distance. Raises like both. [012]';

-- ── Live seats (013) ───────────────────────────────────────────
COMMENT ON FUNCTION public.publish_event_seats() IS
    'Trigger (AFTER INSERT/UPDATE OF status on registrations, AFTER UPDATE OF capacity/status on events): calls notify_event_seats for the event. [013]';

COMMIT;
