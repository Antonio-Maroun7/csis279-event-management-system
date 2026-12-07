-- Migration 014: admin dashboard statistics.
--
-- The platform numbers of the admin dashboard are computed HERE, in one
-- function, from the real tables: the API only passes them on (GraphQL query
-- adminDashboard), so every client sees the same definitions.
--
--   1. permission dashboard:read ("View the platform statistics"). The admin
--      role receives it automatically (trigger trg_permissions_grant_system_roles,
--      migration 004); no other role gets it here
--   2. admin_dashboard_stats(): one JSON document with
--        users       per role, total, new in the last 30 days
--        events      per status, upcoming in the next 7 days
--        registrations confirmed / cancelled, check-in rate of past events
--        perDay      registrations per day for the last 30 days (zeros included)
--        topCategories / topVenues  top 5 by confirmed registrations
--
-- "Days" are the database's calendar days (the time zone of the server,
-- UTC in the Docker image). Safe to run more than once.
-- Run: psql -h localhost -p 5433 -U postgres -d event_management_system -f database/migrations/014_admin_dashboard.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── 1. Who may see it ──────────────────────────────────────────
INSERT INTO public.permissions (code, description) VALUES
    ('dashboard:read', 'View the platform statistics (admin dashboard)')
ON CONFLICT (code) DO NOTHING;

-- ── 2. The numbers ─────────────────────────────────────────────
-- Read only (STABLE). Each block is an independent sub-query so the function
-- stays readable; on a demo-sized database the whole document takes a few ms.
CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
RETURNS json
LANGUAGE sql
STABLE
AS $$
SELECT json_build_object(
    -- users per role (a user with two roles counts in both); roles without users show 0
    'usersByRole', (
        SELECT coalesce(json_agg(json_build_object('role', r.name, 'count', r.users)
                                 ORDER BY r.users DESC, r.name), '[]'::json)
        FROM (
            SELECT ro.name, count(ur.user_id)::int AS users
            FROM public.roles ro
            LEFT JOIN public.user_roles ur ON ur.role_id = ro.id
            GROUP BY ro.id, ro.name
        ) r
    ),
    'totalUsers', (SELECT count(*)::int FROM public.users),
    'newUsersLast30Days', (
        SELECT count(*)::int FROM public.users
        WHERE created_at >= NOW() - interval '30 days'
    ),

    -- events per status (every status listed, 0 when none)
    'eventsByStatus', (
        SELECT json_agg(json_build_object('status', s.status, 'count', coalesce(e.n, 0))
                        ORDER BY s.ord)
        FROM (VALUES ('draft', 1), ('published', 2), ('completed', 3), ('cancelled', 4))
             AS s(status, ord)
        LEFT JOIN (
            SELECT status, count(*)::int AS n FROM public.events GROUP BY status
        ) e ON e.status = s.status
    ),
    'upcomingNext7Days', (
        SELECT count(*)::int FROM public.events
        WHERE status = 'published'
          AND start_time >= NOW()
          AND start_time < NOW() + interval '7 days'
    ),

    -- registrations
    'confirmedRegistrations', (
        SELECT count(*)::int FROM public.registrations WHERE status = 'confirmed'
    ),
    'cancelledRegistrations', (
        SELECT count(*)::int FROM public.registrations WHERE status = 'cancelled'
    ),
    -- of the confirmed tickets of events that are over (not cancelled), how many came
    'checkInRate', (
        SELECT CASE WHEN count(*) = 0 THEN 0
                    ELSE round(100.0 * count(t.checked_in_at) / count(*), 1)
               END
        FROM public.registrations r
        JOIN public.events e ON e.id = r.event_id
        LEFT JOIN public.tickets t ON t.registration_id = r.id
        WHERE r.status = 'confirmed'
          AND e.status <> 'cancelled'
          AND e.end_time < NOW()
    ),

    -- one row per day, the last 30 days, days without registrations included
    'registrationsPerDay', (
        SELECT json_agg(json_build_object('day', d.day, 'count', coalesce(c.n, 0))
                        ORDER BY d.day)
        FROM (
            SELECT generate_series(current_date - 29, current_date, interval '1 day')::date AS day
        ) d
        LEFT JOIN (
            SELECT registered_at::date AS day, count(*)::int AS n
            FROM public.registrations
            WHERE registered_at >= current_date - 29
            GROUP BY 1
        ) c ON c.day = d.day
    ),

    'topCategories', (
        SELECT coalesce(json_agg(json_build_object('id', t.id, 'name', t.name, 'count', t.n)
                                 ORDER BY t.n DESC, t.name), '[]'::json)
        FROM (
            SELECT c.id, c.name, count(r.id)::int AS n
            FROM public.categories c
            JOIN public.events e ON e.category_id = c.id
            JOIN public.registrations r ON r.event_id = e.id AND r.status = 'confirmed'
            GROUP BY c.id, c.name
            ORDER BY n DESC, c.name
            LIMIT 5
        ) t
    ),
    'topVenues', (
        SELECT coalesce(json_agg(json_build_object('id', t.id, 'name', t.name, 'city', t.city, 'count', t.n)
                                 ORDER BY t.n DESC, t.name), '[]'::json)
        FROM (
            SELECT v.id, v.name, v.city, count(r.id)::int AS n
            FROM public.venues v
            JOIN public.events e ON e.venue_id = v.id
            JOIN public.registrations r ON r.event_id = e.id AND r.status = 'confirmed'
            GROUP BY v.id, v.name, v.city
            ORDER BY n DESC, v.name
            LIMIT 5
        ) t
    ),
    'generatedAt', NOW()
);
$$;

COMMENT ON FUNCTION public.admin_dashboard_stats() IS
    'Platform statistics of the admin dashboard, as one JSON document (migration 014)';

COMMIT;
