-- Migration 007: categories for the final project.
--
--   1. description (optional, max 500 characters, never blank)
--   2. is_active: a category can be hidden instead of deleted; events that already
--      use it keep it, but new events can't choose it (checked by the events trigger, step 8)
--   3. names are cleaned by the database: "  Tech   Talks " is stored as "Tech Talks",
--      so the case-insensitive unique index (migration 003) also catches extra spaces
--   4. permissions categories:create / update / delete (admin gets them automatically)
--
-- A category used by events still can't be deleted: fk_event_category is ON DELETE RESTRICT.
-- Safe to run more than once.
-- Run: psql -U postgres -d event_management_system -f database/migrations/007_categories.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── 1 and 2. New columns ───────────────────────────────────────
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE public.categories DROP CONSTRAINT IF EXISTS chk_categories_description;
ALTER TABLE public.categories ADD CONSTRAINT chk_categories_description
    CHECK (description IS NULL OR (btrim(description) <> '' AND char_length(description) <= 500));

-- ── 3. Clean names ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.normalize_category_name()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    -- trim, and turn any run of spaces/tabs into one space
    NEW.name := regexp_replace(btrim(NEW.name), '\s+', ' ', 'g');
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_categories_normalize_name ON public.categories;
CREATE TRIGGER trg_categories_normalize_name
    BEFORE INSERT OR UPDATE OF name ON public.categories
    FOR EACH ROW EXECUTE FUNCTION public.normalize_category_name();

-- existing names go through the same cleaning
UPDATE public.categories
SET name = name
WHERE name <> regexp_replace(btrim(name), '\s+', ' ', 'g');

-- ── 4. Permissions ─────────────────────────────────────────────
INSERT INTO public.permissions (code, description) VALUES
    ('categories:create', 'Create categories'),
    ('categories:update', 'Edit, hide and show categories'),
    ('categories:delete', 'Delete categories that no event uses')
ON CONFLICT (code) DO NOTHING;

COMMIT;