# Database

PostgreSQL 18 with the extensions **pgcrypto** (random codes, hashes), **btree_gist** (EXCLUDE constraint) and **vector** (pgvector 0.8, face embeddings). It runs in Docker (`docker-compose.yml`, `localhost:5433`, database `event_management_system`).

**The database is the backbone of the application.** Every business rule is enforced here – by CHECK and EXCLUDE constraints, unique indexes, triggers and SQL functions – so no client (the API, pgAdmin, a script) can break it. The API decides *who* may act (permissions, ownership); the database decides *what* is allowed, and its messages reach the user unchanged (see [Error handling](../README.md#error-handling)).

This document was checked against the real database (`\d`, `\df`, `\dx`). Every SQL function also carries a `COMMENT` (migration 015): `\df+` or pgAdmin show it.

## Entity-relationship diagram

```mermaid
erDiagram
  users ||--o{ user_roles : has
  roles ||--o{ user_roles : "given to"
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : "granted by"
  users ||--o{ two_factor_backup_codes : owns
  users ||--o| face_profiles : "may enroll"
  login_attempts {
    bytea email_hash PK "sha256(lower(trim(email)))"
    int failed_count
    timestamptz locked_until
  }
  face_login_challenges {
    uuid jti PK "used once"
    timestamptz expires_at
  }
  users ||--o{ events : organizes
  venues ||--o{ events : hosts
  categories ||--o{ events : classifies
  events ||--o{ registrations : receives
  users ||--o{ registrations : makes
  registrations ||--|| tickets : "gets one"
  users ||--o{ notifications : receives
  events ||--o{ notifications : "is about"

  users {
    int id PK
    varchar first_name
    varchar last_name
    varchar email "unique (case ignored)"
    varchar password_hash "bcrypt"
    varchar role "legacy midterm column"
    text two_factor_secret "AES-GCM encrypted"
    bool two_factor_enabled
    timestamptz password_changed_at
    timestamptz created_at
    timestamptz updated_at
  }
  roles {
    int id PK
    varchar name "unique (case ignored)"
    text description
    bool is_system "admin: read-only"
    bool is_default "one role only"
  }
  permissions {
    int id PK
    varchar code "resource:action, unique"
    text description
  }
  user_roles {
    int user_id PK,FK
    int role_id PK,FK
  }
  role_permissions {
    int role_id PK,FK
    int permission_id PK,FK
  }
  two_factor_backup_codes {
    int id PK
    int user_id FK
    varchar code_hash "SHA-256 hex"
    timestamptz used_at
  }
  face_profiles {
    int user_id PK,FK
    vector embedding "512-d, length 1"
    varchar model
    timestamptz consented_at
    bool face_login_enabled
    timestamptz face_login_enabled_at
  }
  categories {
    int id PK
    varchar name "unique (case ignored)"
    text description
    bool is_active
  }
  venues {
    int id PK
    varchar name "unique per city"
    varchar address
    varchar city
    int max_capacity "1-100000"
  }
  events {
    int id PK
    int organizer_id FK
    int venue_id FK
    int category_id FK
    varchar title
    text description
    timestamptz start_time
    timestamptz end_time
    int capacity
    numeric price
    varchar status "draft/published/cancelled/completed"
  }
  registrations {
    int id PK
    int event_id FK
    int user_id FK
    varchar status "confirmed/cancelled"
    timestamptz registered_at
    timestamptz cancelled_at
  }
  tickets {
    int id PK
    int registration_id FK "unique"
    varchar ticket_code "EVT-XXXXXXX, unique"
    timestamptz checked_in_at
  }
  notifications {
    int id PK
    int user_id FK
    int event_id FK
    varchar type
    text message
    bool is_read
    timestamptz created_at
  }
```

## Tables

Every table has `created_at` (and `updated_at` when rows change, kept by the trigger `set_updated_at`).

### users
| Column | Type | Notes |
|---|---|---|
| id | integer PK | |
| first_name, last_name | varchar(60) | not blank |
| email | varchar(255) | unique index on `lower(email)` |
| password_hash | varchar(255) | bcrypt |
| role | varchar(20) | `attendee` / `organizer` / `admin`; legacy column of the midterm API, used once to give the initial role |
| two_factor_secret | text | encrypted (AES-256-GCM) by the API; required when 2FA is on (CHECK) |
| two_factor_enabled | boolean | |
| password_changed_at | timestamptz | set by trigger when `password_hash` changes; older JWTs are refused |

### roles, permissions, user_roles, role_permissions (RBAC)
| Table | Columns | Constraints |
|---|---|---|
| roles | id, name, description, is_system, is_default | `lower(name)` unique; at most one `is_default` (partial unique index); name not blank |
| permissions | id, code, description | `code` unique and shaped `resource:action` (CHECK `^[a-z_]+:[a-z_]+$`) |
| user_roles | user_id, role_id (PK both) | user deleted → assignments deleted; a role still assigned can't be deleted (RESTRICT) |
| role_permissions | role_id, permission_id (PK both) | cascade with the role / permission |

The 17 permissions: `users:read|create|update|delete|reset_two_factor`, `roles:read|manage`, `categories:create|update|delete`, `venues:create|update|delete`, `events:create|manage_any`, `registrations:create`, `dashboard:read`. Roles: `admin` (system, every permission, now and later), `organizer`, `attendee` (default).

### two_factor_backup_codes
`user_id` (cascade), `code_hash` (SHA-256 hex, CHECK format), `used_at`. Unique `(user_id, code_hash)`.

### face_profiles
| Column | Type | Notes |
|---|---|---|
| user_id | integer PK, FK → users ON DELETE CASCADE | one face per user, deleted with the user |
| embedding | vector(512) | CHECK `abs(vector_norm(embedding) - 1) < 0.01` (normalized) |
| model | varchar(50) | `inceptionresnetv1-vggface2` |
| consented_at | timestamptz | biometric data is stored only with consent |
| face_login_enabled | boolean | "sign in with face" (016), default false; turned off by a trigger when the embedding changes |
| face_login_enabled_at | timestamptz | when it was turned on |

### login_attempts, face_login_challenges (016)
| Table | Columns | Notes |
|---|---|---|
| login_attempts | email_hash (bytea PK), failed_count (≥ 0), last_failed_at, locked_until, updated_at | the sign-in lockout per email; the email itself is not stored, only `sha256(lower(trim(email)))`; rows idle for a day with no active lock are deleted by `login_attempts_cleanup()` (hourly) |
| face_login_challenges | jti (uuid PK), expires_at | the liveness challenges already used (each works once); expired rows are deleted by the cleanup |

### categories, venues
| Table | Columns | Constraints |
|---|---|---|
| categories | id, name, description, is_active | `lower(name)` unique; name not blank; description ≤ 500 chars, not blank |
| venues | id, name, address, city, max_capacity | `(lower(name), lower(city))` unique; text not blank; `max_capacity` 1–100000 |

### events
| Column | Type | Notes |
|---|---|---|
| organizer_id, venue_id, category_id | FK (RESTRICT) | |
| title | varchar(120) | not blank |
| description | text | ≤ 5000 chars |
| start_time, end_time | timestamptz | `end_time > start_time` |
| capacity | integer | 1–100000, ≤ venue capacity (trigger) |
| price | numeric(10,2) | 0–100000 |
| status | varchar(20) | `draft`, `published`, `cancelled`, `completed` |

**`excl_events_venue_time`**: `EXCLUDE USING gist (venue_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&) WHERE status IN ('draft','published')` – two events can never overlap in the same venue (10–12 and 12–14 are fine).
Indexes on `organizer_id`, `venue_id`, `category_id`, `start_time`, `status`.

### registrations, tickets
| Table | Columns | Constraints |
|---|---|---|
| registrations | id, event_id, user_id, status, registered_at, cancelled_at | status `confirmed` / `cancelled`; **one confirmed registration per (event, user)** (partial unique index); FKs RESTRICT |
| tickets | id, registration_id, ticket_code, checked_in_at | one ticket per registration; `ticket_code` unique (`EVT-` + 7 random characters) |

### notifications
`user_id` (cascade), `event_id` (RESTRICT), `type` (`registered`, `checked_in`, `updated`, `cancelled`, `sold_out`, `reminder`), `message` (≤ 500, not blank), `is_read`. Indexes for the bell (`user_id, created_at DESC`), unread count (`user_id, is_read`); **one `sold_out` per event** and **one `reminder` per (user, event)** (partial unique indexes).

## Rules by migration

| # | Migration | What it enforces |
|---|---|---|
| — | `event_management_system.sql` | the midterm schema: tables, FKs, basic CHECKs |
| 001 | two_factor_backup_codes | the backup codes table |
| 002 | venues_unique_name_city | no two venues with the same name in a city |
| 003 | final_foundation | extensions; `set_updated_at` trigger everywhere; case-insensitive unique emails / categories; no blank names or titles |
| 004 | roles_permissions | **RBAC**: tables + seed roles/permissions; `assign_initial_role` (new user → role); `grant_permission_to_system_roles` (admin gets every new permission); `protect_system_roles` (admin can't be edited/deleted); `ensure_an_admin_remains` (deferred constraint trigger: never zero admins); `user_permission_codes(user)` used by the API on every check |
| 005 | two_factor | `hash_backup_code`, `generate_backup_codes` (pgcrypto, returns the plain codes once), `use_backup_code` (one UPDATE: a code never works twice, even at the same moment), `clear_two_factor_when_disabled` |
| 006 | password_changes | `password_changed_at` + trigger: changing the password logs out the other devices |
| 007 | categories | description, `is_active` (hide instead of delete), name normalization trigger, permissions |
| 008 | venues | capacity limits, text normalization, `check_venue_capacity_for_events` (a venue can't shrink below an event planned there), permissions |
| 009 | events | limits; **EXCLUDE: no double booking**; `check_event_rules` (new event draft/published, legal status moves only, start in the future, capacity ≤ venue and ≥ seats taken, active category, organizer never changes); `only_delete_draft_events`; `complete_past_events()` (scheduler) |
| 010 | registrations | `check_registration_rules`: **locks the event row (`SELECT … FOR UPDATE`)**, then published, not started, not already registered, a seat left → two people asking for the last seat are served one after the other, the second gets "This event is sold out"; `check_registration_update` (only confirmed → cancelled, before the start, not after check-in); `create_ticket_for_registration` + `generate_ticket_code` (pgcrypto); `check_ticket_update`; `check_in_ticket(event, code)` (EM404 / EM409) |
| 011 | notifications | the database writes them: `notify_registration` (registered, sold out once), `notify_check_in`, `notify_event_change` (cancelled / updated → every confirmed attendee), `send_event_reminders()` (24 h before, once); `check_notification_update` (only mark as read); `publish_notification` → **`pg_notify('notification_added')`** |
| 012 | face_recognition | `face_profiles` (vector(512), normalized, consent, cascade); `match_face(event, embedding, max_distance 0.40, min_margin 0.05)`; `check_in_by_face` (match_face + check_in_ticket) |
| 013 | live_seats | `notify_event_seats(event)` → **`pg_notify('event_seats_changed', {eventId, seatsTaken, seatsLeft, status})`**, drafts never sent; triggers on registrations (insert, status) and events (capacity, status) |
| 014 | admin_dashboard | permission `dashboard:read` (admin only); `admin_dashboard_stats()` → one JSON document of every statistic |
| 015 | function_comments | a `COMMENT ON FUNCTION` for every function (documentation only) |
| 016 | login_security | **sign-in lockout per email**: `login_attempts`; `login_attempt_begin(email, max 5, lock 15 min)` reserves one attempt BEFORE the password / code / face check (**`SELECT … FOR UPDATE`** on the email's row: parallel attempts queue, at most 5 checks ever run) and raises **EM429** while locked; `login_attempt_release` gives a reserved attempt back (right password but the 2FA step is still to do); `login_attempt_succeeded` forgets the row (full sign-in); `login_attempts_cleanup()` (scheduler). **Sign in with face**: `face_profiles.face_login_enabled` (+ `trg_face_profiles_reset_login`: a new face turns it off); `verify_face_login(email, embedding, max_distance 0.30)` → the user id when the face matches THAT account only; `face_login_challenges` + `face_login_challenge_use(jti, expires)` (one use) |

### Custom SQLSTATEs

Rules that must answer something else than `BAD_REQUEST` raise their own codes, mapped by the API's `SequelizeExceptionFilter`: **`EM404` → NOT_FOUND** (event / ticket not found, nobody matches the face) and **`EM409` → CONFLICT** (sold out, already registered, already checked in, lookalikes) and **`EM429` → TOO_MANY_REQUESTS** (*"Too many failed sign-in attempts. Please try again in N minutes."*, migration 016). Other rules raise `P0001` with a readable message → `BAD_REQUEST`.

### Face matching thresholds

`match_face` compares the embedding of the photo with the enrolled faces of the **confirmed attendees of that event only**, with the cosine distance `<=>` (0 = identical, 1 = unrelated):

- the closest face farther than **0.40** → nobody (`EM404`);
- the second closest within **0.05** of the closest → two attendees look too alike, use the ticket code (`EM409`).

Measured with the facenet-pytorch test photos: the same person (two photos) 0.03–0.06; different people 0.45–0.99.

**Sign in with face** (`verify_face_login`, 016) is a 1:1 check: only the enrolled face of the typed email, only when face sign-in is on, and a stricter **0.35** for the frontal photo, passed by the API (the API allows 0.45 for the turned photo, naturally farther from the frontal enrollment; the SQL default stays 0.30). There is no vector index on purpose: an exact scan of one event's attendees is fast and always finds the true closest face, where an approximate index (HNSW, IVFFlat) could miss it.

### Statistics (`admin_dashboard_stats()`)

Users per role and new users (30 days); events per status and upcoming in 7 days; confirmed / cancelled registrations; check-in rate of the events that are over; registrations per day for 30 days (`generate_series`, zeros included); top 5 categories and venues by confirmed registrations.

## Functions

| Function | Arguments → returns | Migration |
|---|---|---|
| `user_permission_codes` | user → setof permission codes | 004 |
| `generate_backup_codes` / `use_backup_code` / `hash_backup_code` | user, count → codes / user, code → bool / code → hash | 005 |
| `complete_past_events` | → number completed | 009 |
| `generate_ticket_code` | → `EVT-XXXXXXX` | 010 |
| `check_in_ticket` | event, code → registration id | 010 |
| `send_event_reminders` | → number written | 011 |
| `match_face` | event, embedding, max_distance, min_margin → registration_id, user_id, distance | 012 |
| `check_in_by_face` | event, embedding → registration_id, distance | 012 |
| `notify_event_seats` | event → void (pg_notify) | 013 |
| `admin_dashboard_stats` | → json | 014 |
| `login_email_hash` | email → sha256 of the normalized email | 016 |
| `login_attempt_begin` / `login_attempt_release` / `login_attempt_succeeded` | email, max, lock → failed count (EM429 when locked) / email, max → void / email → void | 016 |
| `login_attempts_cleanup` | → rows deleted | 016 |
| `verify_face_login` | email, embedding, max_distance → user id or null | 016 |
| `face_login_challenge_use` | jti, expires_at → true the first time only | 016 |

Plus 23 trigger functions (listed in the table above, one comment each in the database).

## Migration order and resetting a database

1. `database/event_management_system.sql` (schema of the midterm), then `database/migrations/001` → `016` **in order**. Every migration is safe to run again (`IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP TRIGGER IF EXISTS`, `ON CONFLICT DO NOTHING`).
2. Demo data: `npm run seed` in `api/` (the three demo accounts), then `npm run seed` in `api-nest/` (catalog; never users).

Reset (the Docker volume holds the data):

```bash
docker compose down -v           # deletes the volume: ALL data
docker compose up -d db
# then step 1 and 2 above
```

The e2e tests build their own database from scratch (`api-nest/scripts/setup-test-db.mjs`: drop, create, schema, every migration, fixtures); it refuses any name that does not end with `_test`.
