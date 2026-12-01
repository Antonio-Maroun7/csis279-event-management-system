-- Migration 005: two-factor authentication rules in the database.
--
-- The backup codes are handled entirely by PostgreSQL:
--   1. hash_backup_code(code)          "k7qf m2xa" and "K7QF-M2XA" give the same SHA-256 hash
--   2. generate_backup_codes(user_id)  creates 10 random codes (pgcrypto), stores only
--                                      their hashes, and returns the plain codes once
--   3. use_backup_code(user_id, code)  marks a code as used in one UPDATE, so the same
--                                      code can never work twice, even at the same time
--   4. turning 2FA off (from anywhere) forgets the secret and deletes the codes (trigger)
--   5. stored hashes must look like SHA-256 and can't repeat for a user
--   6. new permission users:reset_two_factor (admin gets it automatically, migration 004)
--
-- The hashes are the same as the midterm API's, so existing backup codes keep working.
-- Safe to run more than once.
-- Run: psql -U postgres -d event_management_system -f database/migrations/005_two_factor.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── 5. Stored hashes ───────────────────────────────────────────
ALTER TABLE public.two_factor_backup_codes DROP CONSTRAINT IF EXISTS chk_backup_code_hash_format;
ALTER TABLE public.two_factor_backup_codes ADD CONSTRAINT chk_backup_code_hash_format
    CHECK (code_hash ~ '^[0-9a-f]{64}$');

CREATE UNIQUE INDEX IF NOT EXISTS uq_backup_codes_user_hash
    ON public.two_factor_backup_codes (user_id, code_hash);

-- ── 1. Hash of a backup code ───────────────────────────────────
-- spaces and dashes are ignored and letters are upper-cased before hashing
CREATE OR REPLACE FUNCTION public.hash_backup_code(p_code text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT encode(digest(upper(regexp_replace(p_code, '[\s-]', '', 'g')), 'sha256'), 'hex');
$$;

-- ── 2. New backup codes ────────────────────────────────────────
-- replaces the user's codes with p_count new ones like "K7QF-M2XA".
-- The alphabet has no 0/O or 1/I, so the codes are easy to read; it has exactly
-- 32 letters, so "byte % 32" picks each one with the same chance.
CREATE OR REPLACE FUNCTION public.generate_backup_codes(p_user_id integer, p_count integer DEFAULT 10)
RETURNS SETOF text
LANGUAGE plpgsql
AS $$
DECLARE
    alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    random_bytes bytea;
    code text;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id AND two_factor_secret IS NOT NULL) THEN
        RAISE EXCEPTION 'Two-factor authentication is not set up for this account';
    END IF;

    DELETE FROM public.two_factor_backup_codes WHERE user_id = p_user_id;

    FOR i IN 1..p_count LOOP
        random_bytes := gen_random_bytes(8);
        code := '';
        FOR j IN 0..7 LOOP
            code := code || substr(alphabet, get_byte(random_bytes, j) % 32 + 1, 1);
        END LOOP;
        code := substr(code, 1, 4) || '-' || substr(code, 5, 4);

        INSERT INTO public.two_factor_backup_codes (user_id, code_hash)
        VALUES (p_user_id, public.hash_backup_code(code));

        RETURN NEXT code;
    END LOOP;
END;
$$;

-- ── 3. Use a backup code ───────────────────────────────────────
-- true when an unused code matched (it is now used), false otherwise.
-- Two requests with the same code at the same time: the second UPDATE waits for
-- the first, then sees used_at is set and changes nothing.
CREATE OR REPLACE FUNCTION public.use_backup_code(p_user_id integer, p_code text)
RETURNS boolean
LANGUAGE sql
AS $$
    WITH used AS (
        UPDATE public.two_factor_backup_codes
        SET used_at = NOW()
        WHERE user_id = p_user_id
          AND code_hash = public.hash_backup_code(p_code)
          AND used_at IS NULL
        RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM used);
$$;

-- ── 4. Turning 2FA off cleans up ───────────────────────────────
-- whoever turns it off (the user, an admin, pgAdmin), the secret is forgotten
-- and the backup codes are deleted
CREATE OR REPLACE FUNCTION public.clear_two_factor_when_disabled()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.two_factor_enabled AND NOT NEW.two_factor_enabled THEN
        NEW.two_factor_secret := NULL;
        DELETE FROM public.two_factor_backup_codes WHERE user_id = NEW.id;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_two_factor_off ON public.users;
CREATE TRIGGER trg_users_two_factor_off
    BEFORE UPDATE OF two_factor_enabled ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.clear_two_factor_when_disabled();

-- ── 6. Permission for the admin reset ──────────────────────────
INSERT INTO public.permissions (code, description) VALUES
    ('users:reset_two_factor', 'Turn off 2FA for a user who lost their phone and backup codes')
ON CONFLICT (code) DO NOTHING;

COMMIT;