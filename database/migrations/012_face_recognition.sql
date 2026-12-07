-- Migration 012: face-recognition check-in (pgvector).
--
-- The face itself is never stored: the face service (MTCNN + InceptionResnetV1,
-- VGGFace2 weights) turns a photo into 512 numbers, an "embedding". Two photos
-- of the same person give embeddings that point in almost the same direction,
-- so the database compares them with the cosine distance (operator <=>):
-- 0 = identical, 1 = unrelated.
--
--   1. extension vector (pgvector) and table face_profiles: one embedding per
--      user, only with their consent, deleted with the user
--   2. match_face(event, embedding): the closest CONFIRMED attendee of THIS
--      event who enrolled a face; refuses a match that is too far, or too
--      close to a second attendee (the camera can't tell them apart)
--   3. check_in_by_face(event, embedding): match_face + check_in_ticket
--      (migration 010), so every check-in rule and notification still applies
--
-- Needs PostgreSQL with pgvector: the Docker image pgvector/pgvector:pg18
-- (docker-compose.yml at the root of the repo).
-- Safe to run more than once.
-- Run: psql -h localhost -p 5433 -U postgres -d event_management_system -f database/migrations/012_face_recognition.sql

BEGIN;

SET LOCAL client_min_messages = warning;

CREATE EXTENSION IF NOT EXISTS vector;

-- ── 1. One face per user ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.face_profiles (
    user_id integer PRIMARY KEY
        REFERENCES public.users(id) ON DELETE CASCADE,
    -- InceptionResnetV1 gives 512 numbers, already scaled to length 1
    embedding vector(512) NOT NULL,
    model varchar(50) NOT NULL DEFAULT 'inceptionresnetv1-vggface2',
    -- biometric data: kept only after the user agreed, and they can delete it
    consented_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT NOW(),
    updated_at timestamptz NOT NULL DEFAULT NOW(),
    -- the API must send a normalized embedding (length 1), or distances are wrong
    CONSTRAINT chk_face_profiles_normalized
        CHECK (abs(vector_norm(embedding) - 1) < 0.01)
);

DROP TRIGGER IF EXISTS trg_face_profiles_updated_at ON public.face_profiles;
CREATE TRIGGER trg_face_profiles_updated_at
    BEFORE UPDATE ON public.face_profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- No vector index (HNSW / IVFFlat) on purpose: a check-in only compares the
-- attendees of ONE event (at most its capacity), so an exact scan is fast and
-- always finds the true closest face; an approximate index could miss it.

-- ── 2. Who is this? ────────────────────────────────────────────
-- p_max_distance: farther than this, it's nobody we know (cosine distance
--   0.40 ≈ Euclidean distance 0.9 between FaceNet embeddings)
-- p_min_margin: the best match must beat the second one by at least this much
CREATE OR REPLACE FUNCTION public.match_face(
    p_event_id integer,
    p_embedding vector(512),
    p_max_distance double precision DEFAULT 0.40,
    p_min_margin double precision DEFAULT 0.05
)
RETURNS TABLE (registration_id integer, user_id integer, distance double precision)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    candidate record;
    best record;
    second_distance double precision;
BEGIN
    -- the two closest faces among this event's confirmed attendees
    FOR candidate IN
        SELECT r.id AS registration_id,
               r.user_id,
               (f.embedding <=> p_embedding)::double precision AS distance
        FROM public.registrations r
        JOIN public.face_profiles f ON f.user_id = r.user_id
        WHERE r.event_id = p_event_id
          AND r.status = 'confirmed'
        ORDER BY f.embedding <=> p_embedding
        LIMIT 2
    LOOP
        IF best IS NULL THEN
            best := candidate;
        ELSE
            second_distance := candidate.distance;
        END IF;
    END LOOP;

    -- nobody close enough (or nobody enrolled): a stranger
    IF best IS NULL OR best.distance > p_max_distance THEN
        RAISE EXCEPTION USING ERRCODE = 'EM404',
            MESSAGE = 'No registered attendee of this event matches this face';
    END IF;
    -- close to two people: better ask for the ticket than check in the wrong one
    IF second_distance - best.distance < p_min_margin THEN
        RAISE EXCEPTION USING ERRCODE = 'EM409',
            MESSAGE = 'Two attendees look too alike to the camera: please use the ticket code';
    END IF;

    registration_id := best.registration_id;
    user_id := best.user_id;
    distance := best.distance;
    RETURN NEXT;
END;
$$;

-- ── 3. Check in by face ────────────────────────────────────────
-- returns the registration that was checked in and how close the face was
CREATE OR REPLACE FUNCTION public.check_in_by_face(
    p_event_id integer,
    p_embedding vector(512)
)
RETURNS TABLE (registration_id integer, distance double precision)
LANGUAGE plpgsql
AS $$
DECLARE
    matched record;
    code text;
BEGIN
    SELECT m.registration_id, m.distance INTO matched
    FROM public.match_face(p_event_id, p_embedding) m;

    SELECT t.ticket_code INTO code
    FROM public.tickets t WHERE t.registration_id = matched.registration_id;

    -- the same rules as a scanned code: not twice, not for a cancelled event...
    PERFORM public.check_in_ticket(p_event_id, code);

    registration_id := matched.registration_id;
    distance := matched.distance;
    RETURN NEXT;
END;
$$;

COMMIT;
