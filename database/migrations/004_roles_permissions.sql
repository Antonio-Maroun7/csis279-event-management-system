-- Migration 004: role-based access control (RBAC), like the class project.
--
--   users ──< user_roles >── roles ──< role_permissions >── permissions
--
-- A user can have many roles, a role can have many permissions.
-- Permission codes are "<resource>:<action>" (e.g. "users:delete") and are checked
-- by the API with @RequirePermissions(). New permissions are added by the migration
-- of the feature that uses them.
--
-- The database enforces the rules itself:
--   1. role names are unique (ignoring case) and only one role is the default
--   2. a new user automatically gets a role (trigger)
--   3. the admin role gets every permission, including future ones (trigger)
--   4. the built-in admin role can't be edited or deleted (trigger)
--   5. there is always at least one admin (deferred constraint trigger)
--   6. a role that is still assigned to users can't be deleted (foreign key)
--   7. user_permission_codes(user_id) returns what a user is allowed to do (function)
--
-- users.role (attendee/organizer/admin) is kept for the old Express API only;
-- it is dropped when the old API is removed.
-- Safe to run more than once.
-- Run: psql -U postgres -d event_management_system -f database/migrations/004_roles_permissions.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── Tables ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.roles (
    id SERIAL PRIMARY KEY,
    name varchar(50) NOT NULL,
    description text,
    -- built-in roles (admin) can't be edited or deleted, so nobody can lock everyone out
    is_system boolean NOT NULL DEFAULT false,
    -- the role given to newly registered accounts
    is_default boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_roles_name_not_blank CHECK (btrim(name) <> '')
);

-- role names are unique ignoring case
CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_name_lower ON public.roles (LOWER(name));

-- at most one default role
CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_single_default ON public.roles (is_default) WHERE is_default;

CREATE TABLE IF NOT EXISTS public.permissions (
    id SERIAL PRIMARY KEY,
    code varchar(60) NOT NULL UNIQUE,
    description text,
    -- "<resource>:<action>", lower case
    CONSTRAINT chk_permissions_code_format CHECK (code ~ '^[a-z_]+:[a-z_]+$')
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
    role_id integer NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
    permission_id integer NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

-- deleting a user removes their role assignments (CASCADE),
-- but a role that is still assigned to users can't be deleted (no cascade)
CREATE TABLE IF NOT EXISTS public.user_roles (
    user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    role_id integer NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
    PRIMARY KEY (user_id, role_id)
);

-- the primary key already indexes user_id first; this one speeds up lookups by role
CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON public.user_roles (role_id);

DROP TRIGGER IF EXISTS trg_roles_updated_at ON public.roles;
CREATE TRIGGER trg_roles_updated_at
    BEFORE UPDATE ON public.roles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── Seed data ──────────────────────────────────────────────────
INSERT INTO public.permissions (code, description) VALUES
    ('users:read',   'View users'),
    ('users:create', 'Create users'),
    ('users:update', 'Edit users'),
    ('users:delete', 'Delete users'),
    ('roles:read',   'View roles and permissions'),
    ('roles:manage', 'Create, edit and delete roles, and assign roles to users')
ON CONFLICT (code) DO NOTHING;

-- the same three roles as the midterm, now as data
INSERT INTO public.roles (name, description, is_system, is_default) VALUES
    ('admin',     'Full access to everything', true, false),
    ('organizer', 'Creates and manages events', false, false),
    ('attendee',  'Browses events and registers; given to new accounts', false, true)
ON CONFLICT ((LOWER(name))) DO NOTHING;

-- every existing account gets the role of its users.role column,
-- so nobody loses access after the upgrade
INSERT INTO public.user_roles (user_id, role_id)
SELECT users.id, roles.id
FROM public.users
JOIN public.roles ON roles.name = users.role
ON CONFLICT DO NOTHING;

-- ── 2. A new user automatically gets a role ────────────────────
-- the role named in users.role when it exists (the old API and the seed set it),
-- otherwise the default role. The NestJS API never writes users.role.
CREATE OR REPLACE FUNCTION public.assign_initial_role()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO public.user_roles (user_id, role_id)
    SELECT NEW.id, id
    FROM public.roles
    WHERE name = NEW.role
       OR (is_default AND NOT EXISTS (SELECT 1 FROM public.roles WHERE name = NEW.role))
    ORDER BY is_default
    LIMIT 1
    ON CONFLICT DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_assign_initial_role ON public.users;
CREATE TRIGGER trg_users_assign_initial_role
    AFTER INSERT ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.assign_initial_role();

-- ── 3. Built-in roles get every permission, now and later ──────
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM public.roles
CROSS JOIN public.permissions
WHERE roles.is_system
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.grant_permission_to_system_roles()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT id, NEW.id FROM public.roles WHERE is_system
    ON CONFLICT DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_permissions_grant_system_roles ON public.permissions;
CREATE TRIGGER trg_permissions_grant_system_roles
    AFTER INSERT ON public.permissions
    FOR EACH ROW EXECUTE FUNCTION public.grant_permission_to_system_roles();

-- ── 4. The built-in admin role can't be edited or deleted ──────
CREATE OR REPLACE FUNCTION public.protect_system_roles()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.is_system THEN
        RAISE EXCEPTION 'The % role is built in and can''t be changed', OLD.name;
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    -- nobody can turn a normal role into a built-in one either
    NEW.is_system := false;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_roles_protect_system ON public.roles;
CREATE TRIGGER trg_roles_protect_system
    BEFORE UPDATE OR DELETE ON public.roles
    FOR EACH ROW EXECUTE FUNCTION public.protect_system_roles();

-- ── 5. There is always at least one admin ──────────────────────
-- DEFERRABLE INITIALLY DEFERRED: checked at COMMIT, so replacing someone's roles
-- (delete all, insert the new list) in one transaction is fine as long as an admin remains.
CREATE OR REPLACE FUNCTION public.ensure_an_admin_remains()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    -- only when an admin assignment was removed, and no admin is left
    IF EXISTS (SELECT 1 FROM public.roles WHERE id = OLD.role_id AND is_system)
       AND NOT EXISTS (
           SELECT 1
           FROM public.user_roles
           JOIN public.roles ON roles.id = user_roles.role_id
           WHERE roles.is_system
       ) THEN
        RAISE EXCEPTION 'There must always be at least one admin';
    END IF;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_user_roles_keep_an_admin ON public.user_roles;
CREATE CONSTRAINT TRIGGER trg_user_roles_keep_an_admin
    AFTER DELETE OR UPDATE ON public.user_roles
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION public.ensure_an_admin_remains();

-- ── 7. What a user is allowed to do ────────────────────────────
-- every permission the user gets from any of their roles, sorted.
-- Called by the API on every protected request, so a removed permission
-- stops working right away instead of when the token expires.
CREATE OR REPLACE FUNCTION public.user_permission_codes(p_user_id integer)
RETURNS SETOF varchar
LANGUAGE sql
STABLE
AS $$
    SELECT DISTINCT permissions.code
    FROM public.user_roles
    JOIN public.role_permissions ON role_permissions.role_id = user_roles.role_id
    JOIN public.permissions ON permissions.id = role_permissions.permission_id
    WHERE user_roles.user_id = p_user_id
    ORDER BY permissions.code;
$$;

COMMIT;