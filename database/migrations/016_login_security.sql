-- Migration 016: login security – per-email lockout and "sign in with face".
--
-- 1. LOCKOUT PER EMAIL ADDRESS (independent of the IP address)
--    Table login_attempts, keyed by SHA-256(lower(btrim(email))): typed emails
--    (existing or not) are never stored in clear, and an unknown email is
--    counted and locked exactly like a real one (no user enumeration).
--    "Reserve, then verify" makes it race-safe:
--      login_attempt_begin(email)      BEFORE checking a password / face / 2FA
--                                      code: locks the row (FOR UPDATE, so
--                                      concurrent attempts for the same email
--                                      queue), refuses while locked (EM429),
--                                      then counts the attempt as failed until
--                                      it proves otherwise; the attempt that
--                                      reaches the maximum sets the lock
--      login_attempt_release(email)    the first factor was right but the login
--                                      is not finished (2FA pending): gives the
--                                      reserved attempt back (never resets, so
--                                      knowing the password doesn't allow
--                                      brute-forcing the 2FA code)
--      login_attempt_succeeded(email)  a full session was created: forget it
--      login_attempts_cleanup()        old rows (called by the API scheduler)
--    So at most p_max credential checks can ever run per email before the
--    lock, whatever the number of parallel requests or IP addresses.
--
-- 2. SIGN IN WITH FACE (opt-in, 1:1)
--      face_profiles.face_login_enabled (+ when it was turned on); replacing
--      the face (new embedding) turns it off again: the password is needed
--      to turn it back on
--      verify_face_login(email, embedding, max_distance 0.30): compares ONLY
--      with that account's enrolled face, only when face sign-in is on;
--      returns the user id or NULL for every failure, without saying which
--      face_login_challenges + face_login_challenge_use(jti, expires): a
--      liveness challenge token can be used only once (no replay)
--
-- Needs pgcrypto (digest) and pgvector, both installed by migrations 003 / 012.
-- Safe to run more than once.
-- Run: psql -h localhost -p 5433 -U postgres -d event_management_system -f database/migrations/016_login_security.sql

BEGIN;

SET LOCAL client_min_messages = warning;

-- ── 1. Lockout ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.login_attempts (
    -- SHA-256 of the normalized email (lower, trimmed): never the email itself
    email_hash bytea PRIMARY KEY,
    failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
    last_failed_at timestamptz,
    locked_until timestamptz,
    updated_at timestamptz NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.login_attempts IS
    'Consecutive failed sign-in attempts per email (SHA-256 of lower(btrim(email))), and the temporary lock. Migration 016';

-- the key of an email: the same for "Ann@X.com " and "ann@x.com"
CREATE OR REPLACE FUNCTION public.login_email_hash(p_email text)
RETURNS bytea
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT digest(lower(btrim(coalesce(p_email, ''))), 'sha256');
$$;

COMMENT ON FUNCTION public.login_email_hash(text) IS
    'p_email: any typed email. Returns SHA-256(lower(btrim(email))), the key of login_attempts. [016]';

CREATE OR REPLACE FUNCTION public.login_attempt_begin(
    p_email text,
    p_max integer DEFAULT 5,
    p_lock interval DEFAULT '15 minutes'
)
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
    key bytea := public.login_email_hash(p_email);
    attempt record;
    minutes_left integer;
BEGIN
    INSERT INTO public.login_attempts (email_hash) VALUES (key)
    ON CONFLICT (email_hash) DO NOTHING;

    -- concurrent attempts for the same email wait here, one after the other
    SELECT * INTO attempt FROM public.login_attempts
    WHERE email_hash = key
    FOR UPDATE;

    IF attempt.locked_until IS NOT NULL AND attempt.locked_until > NOW() THEN
        minutes_left := GREATEST(1, CEIL(EXTRACT(EPOCH FROM attempt.locked_until - NOW()) / 60)::integer);
        RAISE EXCEPTION USING ERRCODE = 'EM429',
            MESSAGE = format(
                'Too many failed sign-in attempts. Please try again in %s minute%s.',
                minutes_left, CASE WHEN minutes_left = 1 THEN '' ELSE 's' END);
    END IF;

    -- the lock is over: start again from zero
    IF attempt.locked_until IS NOT NULL THEN
        attempt.failed_count := 0;
    END IF;

    -- counts as failed until the caller proves otherwise (release / succeeded)
    UPDATE public.login_attempts
    SET failed_count = attempt.failed_count + 1,
        last_failed_at = NOW(),
        locked_until = CASE WHEN attempt.failed_count + 1 >= p_max THEN NOW() + p_lock END,
        updated_at = NOW()
    WHERE email_hash = key;

    RETURN attempt.failed_count + 1;
END;
$$;

COMMENT ON FUNCTION public.login_attempt_begin(text, integer, interval) IS
    'p_email, p_max (5), p_lock (15 min): call BEFORE checking a password / face / 2FA code. Locks the row (FOR UPDATE), raises EM429 "Too many failed sign-in attempts. Please try again in N minutes." while locked, else counts the attempt as failed and locks for p_lock when it reaches p_max. Returns the count. [016]';

CREATE OR REPLACE FUNCTION public.login_attempt_release(
    p_email text,
    p_max integer DEFAULT 5
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    -- the first factor was right, the login is not finished (2FA pending):
    -- give back the attempt reserved by login_attempt_begin, never below 0.
    -- A lock can only exist here if THIS attempt set it (begin refuses while
    -- locked), so it goes with the attempt; earlier failures are kept.
    UPDATE public.login_attempts
    SET failed_count = GREATEST(failed_count - 1, 0),
        locked_until = CASE WHEN GREATEST(failed_count - 1, 0) < p_max THEN NULL ELSE locked_until END,
        updated_at = NOW()
    WHERE email_hash = public.login_email_hash(p_email);
END;
$$;

COMMENT ON FUNCTION public.login_attempt_release(text, integer) IS
    'p_email, p_max: the first factor was right but 2FA is pending: gives back the attempt reserved by login_attempt_begin (count - 1, never below 0). Never resets the counter. [016]';

CREATE OR REPLACE FUNCTION public.login_attempt_succeeded(p_email text)
RETURNS void
LANGUAGE sql
AS $$
    DELETE FROM public.login_attempts WHERE email_hash = public.login_email_hash(p_email);
$$;

COMMENT ON FUNCTION public.login_attempt_succeeded(text) IS
    'p_email: a full session was created (after 2FA when on): forgets the failed attempts. [016]';

-- ── 2. Sign in with face ───────────────────────────────────────
ALTER TABLE public.face_profiles
    ADD COLUMN IF NOT EXISTS face_login_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.face_profiles
    ADD COLUMN IF NOT EXISTS face_login_enabled_at timestamptz;

-- a new face (re-enrollment) must be confirmed again with the password before
-- it can open the account: otherwise a stolen session could plant a face
CREATE OR REPLACE FUNCTION public.reset_face_login_on_new_face()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.embedding IS DISTINCT FROM OLD.embedding THEN
        NEW.face_login_enabled := false;
        NEW.face_login_enabled_at := NULL;
    END IF;
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.reset_face_login_on_new_face() IS
    'Trigger (BEFORE UPDATE OF embedding on face_profiles): a replaced face turns "sign in with face" off until the password confirms it again. [016]';

DROP TRIGGER IF EXISTS trg_face_profiles_reset_login ON public.face_profiles;
CREATE TRIGGER trg_face_profiles_reset_login
    BEFORE UPDATE OF embedding ON public.face_profiles
    FOR EACH ROW EXECUTE FUNCTION public.reset_face_login_on_new_face();

CREATE OR REPLACE FUNCTION public.verify_face_login(
    p_email text,
    p_embedding vector(512),
    p_max_distance double precision DEFAULT 0.30
)
RETURNS integer
LANGUAGE sql
STABLE
AS $$
    -- 1:1 verification: only the face of THIS account, never a search among all faces
    SELECT u.id
    FROM public.users u
    JOIN public.face_profiles f ON f.user_id = u.id
    WHERE lower(u.email) = lower(btrim(p_email))
      AND f.face_login_enabled
      AND (f.embedding <=> p_embedding) <= p_max_distance;
$$;

COMMENT ON FUNCTION public.verify_face_login(text, vector, double precision) IS
    'p_email, p_embedding (512-d), p_max_distance (0.30, stricter than the door 0.40): the user id when the face matches THAT account''s enrolled face and face sign-in is on; NULL for every failure (unknown email, no face, turned off, other face), without saying which. [016]';

CREATE TABLE IF NOT EXISTS public.face_login_challenges (
    jti uuid PRIMARY KEY,
    expires_at timestamptz NOT NULL
);

COMMENT ON TABLE public.face_login_challenges IS
    'Liveness challenge tokens of "sign in with face" already used (one use each), kept until they expire. Migration 016';

CREATE OR REPLACE FUNCTION public.face_login_challenge_use(
    p_jti uuid,
    p_expires_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
    inserted integer;
BEGIN
    INSERT INTO public.face_login_challenges (jti, expires_at)
    VALUES (p_jti, p_expires_at)
    ON CONFLICT (jti) DO NOTHING;
    GET DIAGNOSTICS inserted = ROW_COUNT;
    RETURN inserted = 1;
END;
$$;

COMMENT ON FUNCTION public.face_login_challenge_use(uuid, timestamptz) IS
    'p_jti, p_expires_at: marks a liveness challenge as used. Returns true the first time, false when it was already used (a replay). [016]';

-- ── Clean-up (API scheduler) ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.login_attempts_cleanup()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
    attempts integer;
    challenges integer;
BEGIN
    -- no active lock and nothing happened for a day: forget the old failures
    DELETE FROM public.login_attempts
    WHERE (locked_until IS NULL OR locked_until < NOW())
      AND updated_at < NOW() - interval '1 day';
    GET DIAGNOSTICS attempts = ROW_COUNT;

    DELETE FROM public.face_login_challenges WHERE expires_at < NOW();
    GET DIAGNOSTICS challenges = ROW_COUNT;

    RETURN attempts + challenges;
END;
$$;

COMMENT ON FUNCTION public.login_attempts_cleanup() IS
    'Deletes login_attempts rows idle for a day with no active lock, and expired face_login_challenges. Returns how many rows were deleted. Called by the API scheduler. [016]';

COMMIT;
