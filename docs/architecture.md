# Architecture

Three running parts and one database:

| Part | Technology | Port | Role |
|---|---|---|---|
| `app/` | React 19, Vite, Redux Toolkit, React Router 7 | 5173 | the user interface |
| `api-nest/` | NestJS 12, GraphQL (Apollo), Sequelize | 3000 | authentication, permissions (WHO may act), GraphQL API, live push |
| `face-service/` | Python, FastAPI, facenet-pytorch | 8000 | photo → face embedding (stores nothing) |
| PostgreSQL 18 + pgvector | Docker | 5433 | data **and business rules** (WHAT is allowed) |

## Backend modules

One NestJS module per feature, each organized the same way: `model` (Sequelize), `dto/` (inputs with class-validator), `*.repository.ts` (SQL), `*.service.ts` (who may act), `graphql/` (`*.type.ts`, `*.resolver.ts`, `*.loader.ts` with DataLoader).

```mermaid
flowchart TD
  App[AppModule] --> Config[ConfigModule] & DB[DatabaseModule] & GQL[GraphQLModule] & Sched[ScheduleModule] & Thr[ThrottlerModule]
  App --> Health & Auth & Perm[Permissions] & Roles & Users & TwoFactor & Profile & Categories & Venues & Events & Registrations & Notifications & Face[FaceRecognition] & Dashboard
  Auth --> Users & Perm
  TwoFactor --> Auth & Users
  Profile --> Auth & Users
  Roles --> Perm
  Categories --> Perm
  Events --> Categories & Venues & Users & Perm & Realtime
  Registrations --> Events
  Face --> Events & Registrations & Auth & Users
  Notifications --> Realtime
  Realtime[Realtime: PgListenerService]
```

| Module | Main operations |
|---|---|
| auth | `register`, `login`, `verifyTwoFactorLogin`, `me`; global `AuthGuard`; `LoginAttemptsRepository` (per-email lockout, migration 016) + hourly cleanup |
| permissions | `permissions`; global `PermissionsGuard` (`@RequirePermissions`) |
| roles, users | RBAC administration (`roles`, `createRole`…, `users`, `updateUserRoles`…) |
| two-factor, profile | 2FA setup / disable / backup codes; `updateMyProfile`, `changeMyPassword` |
| categories, venues | catalog CRUD (`venueCities` for the city filter) |
| events | public `events` / `event`, organizer `myEvents`, create / update / publish / cancel / delete; `EventSeatsListener` + subscription `eventSeatsChanged`; scheduler `complete_past_events()` |
| registrations | `registerForEvent`, `cancelRegistration`, `myRegistrations`, `eventAttendees`, `checkInTicket` |
| notifications | `myNotifications`, mark read; `NotificationsListener` + subscription `notificationAdded`; scheduler `send_event_reminders()` |
| face-recognition | `enrollMyFace`, `myFaceProfile`, `deleteMyFace`, `checkInByFace`; `FaceServiceClient`; sign in with face: `faceLoginChallenge`, `loginWithFace`, `setFaceLogin` (`FaceLoginService`) |
| dashboard | `adminDashboard` (`dashboard:read`) |
| realtime | `PgListenerService`: the one PostgreSQL connection that LISTENs |
| seed | `npm run seed` (not part of the server) |

## Request lifecycle

```mermaid
sequenceDiagram
  participant C as Client
  participant G as Guards
  participant P as ValidationPipe
  participant R as Resolver
  participant S as Service
  participant Re as Repository
  participant DB as PostgreSQL
  C->>G: POST /api/graphql (Authorization: Bearer)
  Note over G: validation rules first: depth ≤ 8, ≤ 300 fields
  G->>G: AuthGuard (JWT, password_changed_at, not a 2FA token)
  G->>G: PermissionsGuard (@RequirePermissions → user_permission_codes)
  G->>P: Throttler on login / 2FA / face enrollment
  P->>R: DTO validated and transformed (one message per field)
  R->>S: who may act? (ownership: findManageable)
  S->>Re: data access
  Re->>DB: SQL (triggers, constraints, functions decide what is allowed)
  DB-->>Re: rows, or an error with SQLSTATE (P0001, EM404, EM409, 23xxx)
  Re-->>S: 
  S-->>R: result or HttpException
  Note over R: SequelizeExceptionFilter: SQLSTATE → HTTP status
  R-->>C: formatGraphqlError: message + extensions.code (never SQL or stack)
```

Field resolvers (an event's `venue`, `category`, `organizer`, a registration's `event`…) go through **DataLoaders**, so a page of 9 events makes one query per relation, not 9.

## Real-time flow

```mermaid
sequenceDiagram
  participant U as Attendee / organizer action
  participant DB as PostgreSQL
  participant L as PgListenerService (LISTEN)
  participant F as NotificationsListener / EventSeatsListener
  participant PS as PubSub (in memory)
  participant WS as graphql-ws
  participant B as Browser (Redux)
  U->>DB: INSERT registration / UPDATE event / check-in
  DB->>DB: triggers write the notification, compute the seats
  DB-->>L: pg_notify on COMMIT ('notification_added' / 'event_seats_changed')
  L->>F: payload of the channel
  F->>PS: publish on notification_added:<userId> / event_seats:<eventId>
  PS->>WS: subscription notificationAdded / eventSeatsChanged(eventId)
  WS->>B: next → notificationReceived / seatsChanged reducers, toast, invalidations
```

- `pg_notify` is delivered **only on COMMIT**: a rolled-back registration notifies nobody.
- One dedicated connection listens to every channel; it reconnects every 5 s when lost (the rest of the API keeps working).
- `notificationAdded` needs the token (connection parameters); `eventSeatsChanged` is public, so visitors see seats move live.
- In the browser, `graphqlWsClient` is recreated whenever the token changes (login, logout, new password): a new user never receives the previous user's stream. A notification also invalidates the data it changes (my tickets, the open event, the dashboard) through `refreshAfterNotification`.

## Face-recognition flow

```mermaid
sequenceDiagram
  participant Cam as Camera (browser)
  participant App as React (DoorCheckInView)
  participant API as NestJS (FaceRecognitionService)
  participant FS as Face service (FastAPI)
  participant DB as PostgreSQL + pgvector
  Cam->>App: frame → canvas → JPEG data URL (base64)
  App->>API: checkInByFace(eventId, image)
  API->>API: findManageable(event, user) FIRST (FORBIDDEN otherwise)
  API->>FS: POST /embeddings (X-Face-Service-Key)
  FS->>FS: MTCNN: detect + align faces; keep p ≥ 0.95; largest face
  FS->>FS: InceptionResnetV1 (VGGFace2) → 512 numbers, L2-normalized
  FS-->>API: embedding (or 422: no face / not clear / several faces)
  API->>DB: SELECT check_in_by_face(event, embedding)
  DB->>DB: match_face: 2 closest enrolled CONFIRMED attendees of THIS event (cosine <=>), distance ≤ 0.40, margin ≥ 0.05
  DB->>DB: check_in_ticket: same rules as a scanned code (+ CHECKED_IN notification)
  DB-->>API: registration_id, distance (or EM404 / EM409)
  API-->>App: "<Name> checked in", similarity = (1 - distance) × 100
```

### Sign in with face

```mermaid
sequenceDiagram
  participant App as React (FaceLoginForm)
  participant API as NestJS (FaceLoginService)
  participant FS as Face service
  participant DB as PostgreSQL
  App->>API: faceLoginChallenge
  API-->>App: signed token {purpose face-challenge, jti, direction LEFT/RIGHT}, 2 min
  App->>App: photo 1 (look straight), "turn LEFT/RIGHT" + 3 s countdown, photo 2
  App->>API: loginWithFace(email, challengeToken, frontImage, turnedImage)
  API->>FS: both photos (single_face) → embeddings + head yaw (landmarks)
  API->>DB: login_attempt_begin(email) (EM429 when locked)
  API->>DB: face_login_challenge_use(jti) (once)
  API->>API: liveness: |yaw 1| ≤ 0.25, yaw changes by ≥ 0.12 in the asked direction
  API->>DB: verify_face_login(email, photo 1, 0.35) and (email, photo 2, 0.45): same user
  API->>API: completeFirstFactor (shared with login): 2FA step, or session + login_attempt_succeeded
  API-->>App: AuthPayload, or "Face sign-in failed. Try again or use your password."
```

Enrollment (`enrollMyFace`) uses the same service with `single_face = true` (a photo with two clear faces is refused) and stores only the embedding, with the consent date. The face service has no database and keeps nothing; it is optional: when it is down only the face operations answer `SERVICE_UNAVAILABLE`, and the door page falls back to QR codes and ticket codes.

## Frontend structure

```
app/src/
├── main.jsx, App.jsx       store + router; every route; ErrorBoundary; lazy camera pages
├── store/index.js          configureStore: one reducer per feature
├── shared/
│   ├── api/                graphqlFetch (ApiError + code), graphqlWsClient, forSession, tokenStorage
│   ├── components/
│   │   ├── layout/         SessionLayout → RoleLayout (AppLayout / DashboardLayout) or PublicLayout
│   │   ├── routing/        ProtectedRoute, PermissionRoute, GuestRoute, HomeRedirect
│   │   ├── ui/             Button, Modal, ConfirmModal, Alert, StatCard, Pagination, CameraView, QrCode…
│   │   └── ErrorBoundary.jsx
│   ├── hooks/              useForm, useDebounce, useUrlFilters, useCamera, useQrScanner, useElementWidth
│   ├── config/roles.js     main role, navigation, home page per role
│   └── store/toastsSlice.js
└── features/<feature>/     auth, users, twoFactor, roles, categories, venues, events,
    ├── services/           registrations, notifications, faceRecognition, dashboard
    ├── store/
    ├── components/
    └── views/
```

- **Services**: one function per GraphQL operation, through `graphqlFetch`; shared field lists so a mutation's answer can replace the cached item.
- **Slices** (Redux Toolkit): `createAsyncThunk` with a `condition` (no second request while one runs; fresh answers reused), `requestId` (only the latest request may write), `forSession` (an answer for a previous user is dropped), `status` + `error`, selectors (`createSelector` for derived data), and **every slice resets on `sessionEnded`**. Local UI state (an open modal, a form) stays in components.
- **Permissions in the UI**: `can(permission)` / `<Can>` hide actions, `<PermissionRoute>` protects pages, `SessionLayout` gives visitors the public layout. The API checks everything again.
- **Live data**: `useNotificationSubscription` (mounted once in `RoleLayout`), `useEventSeats` (details page and visible cards).

## Why these decisions

| Decision | Reason |
|---|---|
| Business rules in PostgreSQL (triggers, constraints, functions) | the course asks the database to be the backbone; a rule in the database holds for every client and every concurrent request (`FOR UPDATE` on the event row for the last seat, the EXCLUDE constraint for double booking) – a check in the API alone has race conditions |
| Custom SQLSTATEs `EM404` / `EM409` | the database's message reaches the user unchanged, with the right GraphQL code |
| GraphQL only, code first | one typed endpoint; the schema and its descriptions are generated from the code and become the API reference (SpectaQL) |
| `LISTEN/NOTIFY` → subscriptions | the database knows when a notification or a seat count changes (triggers); `pg_notify` is transactional, so nothing is pushed for a rolled-back change |
| One main database with pgvector | `face_profiles` has a real foreign key to `users` (cascade delete), and matching joins `registrations` in the same SQL statement – no second database to keep in sync |
| Exact vector search per event, no ANN index | only the attendees of one event are compared (at most its capacity): an exact scan is fast and never misses the closest face |
| Separate Python face service | the best face models are Python / PyTorch; the API stays Node; the service is stateless and optional |
| Thresholds 0.40 and margin 0.05 | measured: same person 0.03–0.06, different people ≥ 0.45; the margin refuses a guess between two lookalikes (the ticket code is always there) |
| Redux slices with `condition` + `requestId` + `forSession` | no duplicate requests, no stale answer overwriting a newer one, no data of a previous user after logout |
