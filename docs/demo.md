# Demo guide

## 1. Prepare the demo database (the day before)

```bash
docker compose up -d --build                 # db (5433) and face (8000): both "healthy"
# fresh database only: schema + migrations 001 → 016 (README, Setup step 3), then
cd api && npm run seed                       # the 3 demo accounts (fresh database only)
cd ../api-nest && npm run seed -- --dry-run  # shows what will be created, changes nothing
npm run seed -- --with-registrations         # catalog + registrations; never creates users
npm run seed                                 # run it again: "0 created" everywhere (idempotent)
```

Then start the API (`cd api-nest && npm run start:dev`) and the app (`cd app && npm run dev`), open `http://localhost:5173` in **two browser windows** (one normal, one private), and check:

- `http://localhost:8000/health` → `{"status":"ok"}`; `http://localhost:3000/api/graphql` opens GraphiQL;
- the attendee has enrolled a face beforehand (or do it live, step 3), with good light;
- a second device (phone) shows a ticket's QR code, or download the ticket PNG in advance.

Accounts: `admin@eventflow.com / Admin12345`, `organizer@eventflow.com / Organizer123`, `attendee@eventflow.com / Attendee123`. (If an account has 2FA turned on, have the authenticator app ready.)

## 2. The 10-minute script

| Time | Who | What to show | What it proves |
|---|---|---|---|
| 0:00 | – | README architecture diagram, one sentence: "the database decides what is allowed, the API who may act" | modular NestJS + GraphQL, DB as backbone |
| 0:30 | visitor | `/` events: search, category, city; open an event | public browsing, responsive (narrow the window) |
| 1:30 | visitor + attendee (two windows on the same event) | attendee registers in window 2 → seats drop **live** in window 1 | pg_notify → subscription, no refresh |
| 2:30 | attendee | "You're registered", the QR code, *Download ticket*; *My tickets* tabs | tickets created by a trigger, QR in the browser |
| 3:15 | attendee | *Face check-in*: what is stored, consent, take photo, "Face check-in is on"; *Security* → *Sign in with face* → Turn on (password); log out, *Sign in with face*: look straight, turn the head as asked | consent, only an embedding is stored; 1:1 face sign-in with a liveness challenge |
| 4:00 | organizer | dashboard counts; *Create event* at a venue/time already used → "Main Auditorium is already booked at that time…"; publish | EXCLUDE constraint, the message comes from the DB |
| 5:00 | organizer | *Door check-in*: **Face** → "Maya Khoury checked in, similarity 9x %"; scan again → "already checked in" (yellow); **QR** mode with the phone's ticket | face recognition end to end, same rules as a code |
| 6:30 | attendee window | the bell rings live ("You were checked in…"); mark all as read | live notifications |
| 7:00 | organizer | *Attendees*: search, filter checked in, *Export CSV* (open in Excel) | CSV (BOM, injection-safe) |
| 7:45 | organizer | cancel the event → attendee's bell + the event shows "Cancelled" | notifications written by triggers |
| 8:15 | admin | `/admin/dashboard` (chart, top categories / venues), *Roles*: permissions as checkboxes, the admin role is read-only | SQL statistics, RBAC in the DB |
| 9:15 | – | GraphiQL or `docs/api/index.html`; `npm test` output; CI badge | API docs, tests |

## 3. If something fails during the demo

| Problem | Fix |
|---|---|
| Face check-in says "not available" | `docker compose start face` (wait ~20 s); meanwhile use **QR** mode or the ticket code – the page says so |
| "No registered attendee matches this face" | light, face the camera, remove glasses; the attendee must be **registered** to that event and **enrolled** |
| The camera does not start | allow the camera in the address bar; it only works on `localhost` / https; "Switch camera" on a laptop with two |
| "Too many attempts" at login | the 5-per-minute limit per IP (a security feature): wait one minute |
| "Too many failed sign-in attempts. Please try again in N minutes." | the per-email lockout (5 failures): wait, or clear it in psql: `DELETE FROM login_attempts WHERE email_hash = login_email_hash('the@email');` |
| "Face sign-in failed" | face sign-in must be turned on in *Security*; good light; look straight for photo 1, then really turn the head the way the page says; or use the password |
| Seats / bell do not move live | refresh once; check the API log says "Listening to PostgreSQL channels" |
| The API does not start | `docker compose ps` (db healthy?), `api-nest/.env` `DB_PORT=5433` |
| Double booking does not appear | pick the same venue and an overlapping time of an existing **published or draft** event |

## 4. Likely questions (short answers)

**Why are the rules in the database?** Every client (API, pgAdmin, a script, two requests at the same moment) goes through them. A check in the API alone has race conditions; a trigger with a lock or a constraint does not. The services only decide *who* may act.

**How do you make sure only one person gets the last seat?** The registration trigger does `SELECT … FROM events WHERE id = … FOR UPDATE`: the second transaction waits for the first, then sees no seat left and raises `EM409 "This event is sold out"`. The e2e test sends 3 registrations at the same moment on a 1-seat event: exactly one succeeds.

**And double booking?** An `EXCLUDE USING gist (venue_id WITH =, tstzrange(start, end) WITH &&)` constraint (btree_gist): PostgreSQL refuses two draft/published events whose time ranges overlap at the same venue, whatever the client. The API turns the error into "<venue> is already booked at that time".

**How do the live updates work?** Triggers call `pg_notify` (delivered on COMMIT). One API connection `LISTEN`s; the listener publishes to an in-memory PubSub; the GraphQL subscription (graphql-ws) pushes to the browser; a Redux reducer updates the bell / the seats.

**How does face recognition work?** MTCNN finds and aligns the face; InceptionResnetV1 (trained on VGGFace2) turns it into 512 numbers of length 1. Two photos of the same person point in almost the same direction, so we compare with the **cosine distance** (pgvector `<=>`). We only compare with the enrolled, confirmed attendees of *this* event: closest ≤ 0.40 and at least 0.05 better than the second one, otherwise we ask for the ticket. Measured: same person 0.03–0.06, different people ≥ 0.45.

**How does the sign-in lockout resist parallel attempts and other IPs?** The key is the email (hashed), not the IP. Before checking a password, code or face, `login_attempt_begin` locks the email's row (`FOR UPDATE`) and counts the attempt; at 5 it sets `locked_until`. Parallel requests wait for the lock, so 10 at once give exactly 5 checks and 5 `TOO_MANY_REQUESTS` (an e2e test does it). A right password gives the attempt back (or resets the count when the sign-in is complete). Unknown emails are counted the same way, so the lock reveals nothing.

**Is sign in with face secure?** It is opt-in, 1:1 (only the typed email's face, distance ≤ 0.35 for the frontal photo, stricter than the door's 0.40), turned on with the password, and 2FA still applies. The challenge (turn the head LEFT or RIGHT, random, one use, 2 minutes) stops a printed photo, but not a video replay or a 3D mask: real liveness needs depth or infrared cameras. It is a convenience, not a replacement for 2FA.

**Privacy of face data?** Optional, explicit consent, only the embedding (not the photo) is stored, deletable any time, deleted with the account (`ON DELETE CASCADE`), only compared within one event, the face service stores nothing and is only reachable locally with a key.

**How is state managed in React?** Redux Toolkit: one slice per feature, async thunks with `condition` (no duplicate request), `requestId` (only the latest answer is kept), `forSession` (an answer for a previous user is dropped), selectors, and every slice resets on logout. Local UI state stays in components.

**How would you add a feature (e.g. "favorite events")?** 1) migration 017: table `favorites(user_id, event_id)` with FKs and a unique key; 2) NestJS module `favorites`: model, DTO, repository, service (who), resolver (`addFavorite`, `myFavorites`) with descriptions and `@RequirePermissions` if needed; 3) app: `favoriteService.js`, `favoritesSlice.js` (thunks + reset on logout), a button on `EventCard`, a page + route; 4) tests (unit + e2e) and docs (`npm run docs:api`).

**How do you know it works?** 118 API unit tests, 54 e2e tests on a real test database (last seat, subscriptions, seed, lockout races, face sign-in…), 90 frontend tests, a CI workflow, and a Playwright pass in the browser.
