# EventFlow – Event Management System

[![CI](https://github.com/Antonio-Maroun7/csis279-event-management-system/actions/workflows/ci.yml/badge.svg)](https://github.com/Antonio-Maroun7/csis279-event-management-system/actions/workflows/ci.yml)

CSIS 279 (Advances in Computer Science) final project – University of Balamand. Author: **Antonio Maroun**.

EventFlow publishes and runs events end to end: visitors browse, attendees register and get a QR ticket, organizers create events and check people in at the door **by QR code or by face recognition**, administrators manage users, roles, the catalog and see platform statistics. Seats, notifications and check-ins update **live** in every open browser.

The project is built around one idea: **the database is the backbone**. Every business rule (no double booking, the last seat, ticket codes, check-in, notifications, face matching, statistics) is enforced by PostgreSQL itself, so no client can bypass it. The NestJS API decides *who* may act; the database decides *what* is allowed.

| Folder | What it is |
|---|---|
| [`api-nest/`](api-nest/README.md) | **Backend** – NestJS 12, GraphQL only (`/api/graphql`: queries, mutations, subscriptions over `graphql-ws`) |
| [`app/`](app/README.md) | **Frontend** – React 19, Vite, React Router 7, Redux Toolkit |
| [`face-service/`](face-service/README.md) | **Face service** – Python FastAPI + facenet-pytorch (MTCNN + InceptionResnetV1, VGGFace2) |
| [`database/`](docs/database.md) | Schema (`event_management_system.sql`) and migrations `001` → `016` |
| [`docs/`](#documentation) | API reference, database, architecture, demo script, technical docs |
| `api/` | The **legacy midterm REST API**, kept on purpose – see [below](#the-api-folder-legacy-midterm-api) |

## Contents

1. [Features by role](#features-by-role)
2. [Screenshots](#screenshots)
3. [Architecture](#architecture)
4. [Setup](#setup)
5. [Running](#running)
6. [Testing](#testing)
7. [Third-party libraries and tools](#third-party-libraries-and-tools)
8. [Security](#security)
9. [Error handling](#error-handling)
10. [Pages and permissions](#pages-and-permissions)
11. [Documentation](#documentation)
12. [The api/ folder (legacy midterm API)](#the-api-folder-legacy-midterm-api)

## Features by role

**Visitor** (no account)
- Browse published events with search, category and city filters; open an event's page.
- See the free seats change **live**; "Sign in to register" comes back to the event after login, 2FA or account creation.

**Attendee**
- Register / cancel (the database guarantees the last seat goes to one person only).
- *My tickets*: upcoming / past / cancelled, a **QR code** per ticket and a downloadable ticket (PNG).
- **Face check-in** (optional, with consent): enroll a photo from the webcam; only an embedding is stored, deletable at any time.
- Notification bell, live (registered, checked in, event updated / cancelled, reminder 24 h before).
- Profile, password change (other devices are logged out), two-factor authentication with backup codes.
- **Sign in with face** (optional, turned on with the password in *Security*): type the email, look at the camera, then turn the head the way the page asks (basic liveness); 2FA still applies.

**Organizer**
- Dashboard of their events with counts; create (draft or published), edit, publish, cancel, delete drafts.
- Clear errors from the database: double booking (*"Main Auditorium is already booked at that time…"*), start in the past, capacity above the venue…
- Attendee list with search / filter, **CSV export** (Excel-ready), check-in by code.
- **Door check-in** page: camera with **Face** mode (face recognition) and **QR** mode (scans the ticket), last check-ins, live stats; "sold out" notification.

**Administrator**
- **Dashboard**: users per role, events per status, registrations per day (30 days), check-in rate, top categories and venues – all computed in SQL.
- Users (create, edit, delete, roles, reset 2FA), roles and permissions (RBAC), categories (hide / show), venues.

## Screenshots

| | |
|---|---|
| ![Events for visitors](docs/screenshots/01-visitor-events.png) Events (visitor) | ![Event details](docs/screenshots/02-event-details-visitor.png) Event details, live seats |
| ![My tickets](docs/screenshots/03-my-tickets-qr.png) My tickets with QR codes | ![Face enrollment](docs/screenshots/04-face-enrollment.png) Face check-in enrollment |
| ![Bell](docs/screenshots/05-notifications-bell.png) Live notification bell | ![Organizer dashboard](docs/screenshots/06-organizer-dashboard.png) Organizer dashboard |
| ![Door check-in](docs/screenshots/07-door-check-in.png) Door check-in (face / QR) | ![Attendees](docs/screenshots/08-attendees-csv.png) Attendees, CSV export |
| ![Admin dashboard](docs/screenshots/10-admin-dashboard.png) Admin dashboard | ![Phone](docs/screenshots/12-phone-events.png) Phone width |

## Architecture

```mermaid
flowchart LR
  subgraph Browser["React app (Vite, :5173)"]
    UI["Pages & components"] --> Redux["Redux slices + thunks"]
    Redux --> GF["graphqlFetch (HTTP)"]
    Redux --> WS["graphql-ws client"]
  end
  GF -- "POST /api/graphql" --> API
  WS -- "ws://…/api/graphql" --> API
  subgraph API["NestJS API (:3000)"]
    R["Resolvers (GraphQL)"] --> S["Services: WHO may act"] --> Repo["Repositories (Sequelize / SQL)"]
    PG["PgListenerService (LISTEN)"] --> PS["PubSub → subscriptions"]
    FC["FaceServiceClient"]
  end
  Repo --> DB[("PostgreSQL 18 + pgvector (:5433)\nrules: triggers, EXCLUDE, functions")]
  DB -- "pg_notify" --> PG
  FC -- "POST /embeddings" --> Face["Face service (FastAPI, :8000)\nMTCNN + InceptionResnetV1"]
```

More in [docs/architecture.md](docs/architecture.md): modules, request lifecycle, real-time flow, face-recognition flow, frontend structure and the reasons behind each decision.

## Setup

**Prerequisites:** Node.js 24+, npm, Docker Desktop. PostgreSQL client tools are optional (on Windows: `C:\Program Files\PostgreSQL\18\bin`).

1. **Secrets** – copy each `.env.example` to `.env` (never commit a `.env`):
   - `./.env` (Docker): `POSTGRES_PASSWORD`, `FACE_SERVICE_KEY`
   - `api-nest/.env`: `PORT=3000`, `CLIENT_URL=http://localhost:5173`, `DB_HOST=localhost`, `DB_PORT=5433`, `DB_PASSWORD` (= `POSTGRES_PASSWORD`), `DB_NAME`, `JWT_SECRET`, `TWO_FACTOR_ENCRYPTION_KEY`, `FACE_SERVICE_URL=http://localhost:8000`, `FACE_SERVICE_KEY` (same value as in `./.env`), optional `SEED_ORGANIZER_EMAIL`
   - `app/.env`: `VITE_API_URL=http://localhost:3000/api`
2. **Database and face service** (PostgreSQL 18 + pgvector on `localhost:5433`, face service on `localhost:8000`):

   ```bash
   docker compose up -d --build      # first build of the face image: a few minutes (PyTorch CPU)
   docker compose ps                 # db and face: healthy
   ```

3. **Schema and migrations** (fresh database; every migration is safe to run again):

   ```bash
   psql -h localhost -p 5433 -U postgres -d event_management_system -f database/event_management_system.sql
   for f in database/migrations/0*.sql; do psql -h localhost -p 5433 -U postgres -d event_management_system -v ON_ERROR_STOP=1 -f "$f"; done
   ```

   PowerShell: `Get-ChildItem database\migrations\0*.sql | Sort-Object Name | ForEach-Object { & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -p 5433 -U postgres -d event_management_system -v ON_ERROR_STOP=1 -f $_.FullName }`

   **Moving an existing database** (e.g. from a local PostgreSQL on 5432) instead of starting fresh:

   ```bash
   pg_dump -U postgres -d event_management_system -F c -f ems_backup.dump        # *.dump is git-ignored
   pg_restore -h localhost -p 5433 -U postgres -d event_management_system --no-owner ems_backup.dump
   # then apply the migrations above (the ones already there are skipped safely)
   ```

4. **Install**: `cd api-nest && npm install`, `cd app && npm install` (and `cd api && npm install` for the midterm seed).
5. **Demo data – two seeds:**
   - `cd api && npm run seed` – the **midterm** seed: creates the three demo accounts (admin, organizer, attendee). Only for a fresh database.
   - `cd api-nest && npm run seed` – the **catalog** seed: ~9 categories (one hidden), 9 venues in Lebanese cities and 22 events (published, drafts, cancelled, a 3-seat event, one starting within 24 h). It **never creates, changes or deletes users**, goes through every database rule, and is idempotent (a second run creates nothing). Options after `--`: `--dry-run`, `--with-registrations` (registers existing attendees, fills the small event, checks a few tickets in), `--organizer=<email>`.

Demo accounts (midterm seed): `admin@eventflow.com / Admin12345`, `organizer@eventflow.com / Organizer123`, `attendee@eventflow.com / Attendee123`.

## Running

| What | Command | Address |
|---|---|---|
| Database + face service | `docker compose up -d` | `localhost:5433`, `http://localhost:8000/docs` |
| API | `cd api-nest && npm run start:dev` | `http://localhost:3000/api/graphql` (GraphiQL in a browser, development only) |
| App | `cd app && npm run dev` | `http://localhost:5173` |

Do not start the old `api/` server at the same time (it also uses port 3000).

## Testing

| Suite | Command | What it covers |
|---|---|---|
| API unit (Vitest) | `cd api-nest && npm test` | services (who may act), filters (SQLSTATE → GraphQL code, EM429), auth guard (2FA / challenge tokens, password change), lockout order (reserve → check → release / reset) in login and 2FA, face sign-in (order, generic failures, liveness rules, expired / reused challenge, 2FA), face client (422 / down / yaw), real-time forwarding, query limits, seed options, dashboard mapping |
| API end-to-end | `cd api-nest && npm run test:e2e` | the real Nest app on a **separate test database** (`event_management_system_test`, rebuilt by `scripts/setup-test-db.mjs` from the schema + every migration): auth, permissions, CRUD + "still used", double booking, **3 concurrent registrations for the last seat → exactly 1**, check-in, notifications written by triggers, subscriptions over a real `graphql-ws` client, dashboard, face matching with synthetic vectors, the seed (idempotent, users untouched), **sign-in lockout** (5 wrong → locked even with the right password, unknown emails alike, expiry, reset, other IPs / browsers still locked, **10 parallel attempts → exactly 5 checks**, 2FA codes counted), the per-IP throttler ignoring `X-Forwarded-For`, `verify_face_login` with synthetic vectors, **sign in with face** through GraphQL with a stand-in face service |
| App (Vitest + Testing Library) | `cd app && npm test` | slices and thunks (condition, requestId, reset on logout, `loginWithFace`), `graphqlFetch`, `forSession`, CSV builder, components (PermissionRoute, Can, RegistrationBox, ErrorBoundary, ScanResultCard, LoginForm lock message, FaceLoginForm with a mocked camera, FaceSignInCard) |
| Coverage | `npm run test:cov` (both) | |
| CI | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | lint, build, unit tests of both projects; e2e against a `pgvector/pgvector:pg18` service container |

The e2e tests use the `DB_*` values of `api-nest/.env` (the Docker database on 5433) with the database name forced to `event_management_system_test`; the script refuses any name that does not end with `_test`, so the real data is never touched.

## Third-party libraries and tools

**Backend (`api-nest`)**

| Library | Version | Used for |
|---|---|---|
| @nestjs/core, common, platform-express | ^12.0 | the modular application, dependency injection, HTTP server |
| @nestjs/graphql, @nestjs/apollo, @apollo/server | ^14.2 / ^5.5 | code-first GraphQL schema and server (GraphiQL in development) |
| graphql, graphql-ws, graphql-subscriptions, ws | ^16.15 / ^6.4 / ^3.1 / ^8.23 | GraphQL runtime, WebSocket subscriptions, in-memory PubSub |
| @nestjs/sequelize, sequelize, sequelize-typescript, pg | ^12.0 / ^6.37 / ^2.1 / ^8.23 | database access (models + raw SQL), LISTEN connection |
| @nestjs/jwt, bcryptjs | ^12.0 / ^3.0 | session tokens, password hashing |
| @nestjs/throttler | ^6.8 | rate limiting (login, 2FA, face enrollment) |
| @nestjs/config | ^12.1 | `.env` loading and validation |
| @nestjs/schedule | ^12.0 | jobs: complete past events, send reminders |
| class-validator, class-transformer | ^0.15 / ^0.5 | input validation of every DTO |
| dataloader | ^2.2 | batching (no N+1 queries) |
| helmet | ^8.3 | security headers |
| qrcode | ^1.5 | 2FA setup QR code |
| vitest, supertest, @nestjs/testing | ^4.1 / ^7.0 / ^12.0 | unit and e2e tests |
| oxlint, prettier, typescript | ^1.58 / ^3.4 / ^6.0 | lint, format, types |
| spectaql, typedoc | ^3.0 / ^0.28 | API reference, technical docs |

**Frontend (`app`)**

| Library | Version | Used for |
|---|---|---|
| react, react-dom | ^19.3 | UI |
| react-router-dom | ^7.18 | routing, public / protected / permission routes |
| @reduxjs/toolkit, react-redux | ^2.16 / ^9.3 | state management (slices, thunks, selectors) |
| graphql-ws | ^6.5 | live subscriptions (notifications, seats) |
| qrcode | ^1.5 | QR codes of the tickets |
| jsqr | ^1.4 | QR decoding fallback when the browser has no BarcodeDetector |
| vite, @vitejs/plugin-react | ^8.4 / ^6.1 | dev server and build |
| vitest, @testing-library/*, jsdom | ^4.1 / … / ^31 | tests |
| oxlint, typedoc | ^1.88 / ^0.28 | lint, technical docs |

**Face service (`face-service`, Python 3.11)**

| Library | Version | Used for |
|---|---|---|
| facenet-pytorch | 2.6.0 | MTCNN face detection / alignment, InceptionResnetV1 (VGGFace2 weights) |
| torch, torchvision (CPU) | 2.2.2 / 0.17.2 | neural network runtime |
| fastapi, uvicorn, python-multipart | 0.115.12 / 0.34.3 / 0.0.20 | HTTP service |
| Pillow, numpy | 11.3.0 / 1.26.4 | image decoding, arrays |

**Database extensions**: `pgcrypto` (random ticket and backup codes, hashes), `btree_gist` (the EXCLUDE constraint against double booking), `vector` / pgvector 0.8 (face embeddings, cosine distance).

**Tools**: Docker Desktop / Compose, PostgreSQL 18 client tools, pgAdmin (server `localhost:5433`), Postman ([collection](docs/postman/)), GraphiQL, SpectaQL, TypeDoc, pdoc, Playwright (browser checks, screenshots), GitHub Actions.

## Security

- **Authentication**: bcrypt password hashes; JWT session tokens checked on every request; a token issued before the last password change is refused (`users.password_changed_at`, migration 006); the login gives a short-lived 2FA-only token when 2FA is on.
- **Two-factor authentication**: TOTP (authenticator app), the secret encrypted at rest (AES-GCM, `TWO_FACTOR_ENCRYPTION_KEY`), one-time backup codes stored as SHA-256 hashes.
- **Authorization (RBAC from the database)**: roles → permissions (`user_permission_codes()`); every operation declares its permission (`@RequirePermissions`), the services check ownership (an organizer only manages their own events). The UI hides what a user can't do, but the API decides.
- **Sign-in lockout per email** (migration 016): after **5** failed attempts (wrong password, wrong 2FA code or failed face sign-in, in any order) the email is locked for **15 minutes**, whatever the IP or browser: *"Too many failed sign-in attempts. Please try again in N minutes."* (`TOO_MANY_REQUESTS`). The attempt is reserved in the database **before** the check (`login_attempt_begin`, `SELECT … FOR UPDATE`), so 10 parallel requests still get at most 5 checks. Unknown emails are counted and locked the same way (no account enumeration); a full sign-in resets the count. The key is a SHA-256 of the normalized email (`login_attempts.email_hash`). Settings: `LOGIN_MAX_FAILED_ATTEMPTS`, `LOGIN_LOCK_MINUTES`. Note: anyone who knows an email can lock it for 15 minutes; that is the usual price of a per-account lock, limited by the short duration.
- **Rate limiting** (a second layer, per IP): 5 attempts per minute for login, face sign-in, register, 2FA codes, password change and face enrollment. Express `trust proxy` is off, so a forged `X-Forwarded-For` header does not give a new budget.
- **Sign in with face** (opt-in): 1:1 only (the database compares the photo with the face of the **typed email**, `verify_face_login`, cosine distance ≤ 0.35 for the frontal photo and ≤ 0.45 for the turned one, stricter than the door's 0.40); turned on with the current password, off when the face is replaced or deleted; every **account-related** failure (unknown email, face sign-in off, another face) answers the same *"Face sign-in failed. Try again or use your password."*, and the face service runs before anything about the account is looked up. Basic liveness: a one-use, 2-minute signed challenge asks to turn the head LEFT or RIGHT; photo 1 must be roughly frontal (|yaw| ≤ 0.25) and the head must turn by at least 0.12 in the asked direction between the two photos (head yaw from the MTCNN landmarks). A head turn that was not seen or an expired challenge gets its own message, which is the same for every email (it never depends on the account). `FACE_LOGIN_DEBUG=true` logs the measured yaw and distances of each refusal on the API console, never in the browser. This stops a printed photo, **not** a video replay or a 3D mask: it is a convenience for a demo project, not a strong factor, which is why 2FA still applies after it.
- **GraphQL hardening**: query depth ≤ 8 and ≤ 300 fields per operation (`BAD_REQUEST` before execution), GraphiQL off in production, JSON body ≤ 6 MB.
- **HTTP**: helmet headers (CSP, HSTS, nosniff, frame-ancestors), CORS limited to the app's origin.
- **Validation**: every input DTO (class-validator, whitelist), database CHECK constraints and triggers behind it.
- **Face data**: explicit consent, only a 512-number embedding is stored (never the photo), deleted on request or with the account; the face service is only reachable from the machine and requires a shared key.
- **Secrets** only in `.env` files (git-ignored); errors never return SQL or stack traces.

## Error handling

`database rule → SQLSTATE → SequelizeExceptionFilter → HTTP status → formatGraphqlError → extensions.code → ApiError → UI`

- PostgreSQL raises readable messages: `P0001` (a rule, e.g. *"Start time must be in the future"*) → `BAD_REQUEST`, custom `EM404` / `EM409` / `EM429` → `NOT_FOUND` / `CONFLICT` / `TOO_MANY_REQUESTS` (sign-in lockout), `23505` / `23P01` / `23001` → `CONFLICT`, unexpected errors → `INTERNAL_SERVER_ERROR` with no detail.
- The face service's 422 (no face, two faces…) → `BAD_REQUEST`; unreachable / slow → `SERVICE_UNAVAILABLE` "use the ticket code".
- In the app, `graphqlFetch` throws an `ApiError` with `.code`; forms show `BAD_REQUEST` / `CONFLICT` messages next to the fields, actions show toasts, `NOT_FOUND` / `FORBIDDEN` pages show an empty state with a way back, `UNAUTHENTICATED` ends the session, and a React **ErrorBoundary** replaces a crashed page.

## Pages and permissions

| Page | Access | What |
|---|---|---|
| `/`, `/events`, `/events/:id` | everyone (visitors too) | events, filters, details, live seats, registration box |
| `/login`, `/register`, `/2fa` | visitors | sign in with the password or the face (2FA, backup code), create an attendee account |
| `/profile`, `/security`, `/notifications`, `/face-check-in` | logged in | profile & password, 2FA, sign in with face, notifications, face enrollment |
| `/my-tickets` | `registrations:create` | tickets with QR codes |
| `/organizer/dashboard`, `/organizer/events/new`, `/:id/edit` | `events:create` | own events (or any with `events:manage_any`) |
| `/organizer/events/:id/attendees`, `/:id/check-in` | `events:create` + owner | attendees, CSV, door check-in (face / QR / code) |
| `/admin/dashboard` | `dashboard:read` | platform statistics |
| `/admin/users`, `/admin/roles`, `/admin/categories`, `/admin/venues` | `users:read`, `roles:read`, `categories:create`, `venues:create` | administration |

## Documentation

| Document | Content |
|---|---|
| [GraphQL API reference](docs/api/index.html) (SpectaQL, `npm run docs:api`) | every query, mutation, subscription, type and field, with example queries |
| [API usage guide](docs/api-usage.md) | endpoint, auth flow, errors, pagination, subscriptions, limits, copy-paste examples |
| [Postman collection](docs/postman/) | requests grouped by feature, token saved automatically |
| [Database](docs/database.md) | ER diagram, tables, constraints, triggers and functions by migration |
| [Architecture](docs/architecture.md) | modules, request lifecycle, real time, face recognition, frontend, design decisions |
| [Technical documentation](docs/technical/index.html) (`npm run docs:code`) | every class, method and function of the API, the app and the face service |
| [Demo script](docs/demo.md) | preparing the demo, a 10-minute script, likely questions |
| [Requirements matrix](docs/requirements-matrix.md) | where each requirement of the course is covered |
| [Midterm REST API](docs/midterm-rest-api.md) | the legacy documentation |

## The `api/` folder (legacy midterm API)

`api/` is the Express REST API delivered for the midterm. It is **kept on purpose and not modified**: it is the reference of the midterm submission ([its documentation](docs/midterm-rest-api.md)), and `npm run seed` inside `api/` still creates the three demo accounts on a fresh database. The final application does not use it: the React app talks only to the NestJS GraphQL API.
