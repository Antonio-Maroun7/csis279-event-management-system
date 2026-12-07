# EventFlow API (`api-nest`)

The backend of EventFlow: **NestJS 12**, **GraphQL only** (Apollo, code first), Sequelize on **PostgreSQL 18 + pgvector**. It authenticates users, checks permissions and ownership (*who* may act), and lets the database enforce the business rules (*what* is allowed). Live updates come from PostgreSQL `LISTEN/NOTIFY` through GraphQL subscriptions.

- Endpoint: `http://localhost:3000/api/graphql` (GraphiQL in a browser, development only); subscriptions: `ws://localhost:3000/api/graphql` (graphql-ws).
- API reference: [../docs/api/index.html](../docs/api/index.html) · usage guide: [../docs/api-usage.md](../docs/api-usage.md) · technical docs: [../docs/technical/api-nest/index.html](../docs/technical/api-nest/index.html)

## Scripts

| Script | What |
|---|---|
| `npm run start:dev` | start with watch (port `PORT`, 3000) |
| `npm run build` / `npm run start:prod` | compile to `dist/` / run it |
| `npm run lint` | oxlint (type-aware) on `src/` and `test/` |
| `npm test` | unit tests (Vitest, `src/**/*.spec.ts`) |
| `npm run test:e2e` | builds the test database (`scripts/setup-test-db.mjs`), then the e2e tests (`test/*.e2e-spec.ts`) |
| `npm run test:cov` | unit tests with coverage |
| `npm run seed` | demo catalog (categories, venues, events); never users. Options after `--`: `--dry-run`, `--with-registrations`, `--organizer=<email>` |
| `npm run docs:api` | GraphQL reference with SpectaQL → `../docs/api/` |
| `npm run docs:code` | TypeDoc → `../docs/technical/api-nest/` |

## Environment (`.env`, see `.env.example`)

| Key | Example | Notes |
|---|---|---|
| `PORT` | `3000` | |
| `CLIENT_URL` | `http://localhost:5173` | the only CORS origin |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | `localhost`, `5433`, `postgres`, …, `event_management_system` | the Docker database (`DB_PASSWORD` = `POSTGRES_PASSWORD` of the root `.env`) |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | long random string, `1d` | |
| `TWO_FACTOR_ENCRYPTION_KEY` | long random string | encrypts the 2FA secrets; never change it once users have 2FA |
| `FACE_SERVICE_URL`, `FACE_SERVICE_KEY` | `http://localhost:8000`, same key as the root `.env` | optional: without them only face operations fail (`SERVICE_UNAVAILABLE`) |
| `SEED_ORGANIZER_EMAIL` | empty | optional owner of the seeded events |
| `NODE_ENV` | `development` | `production` turns GraphiQL off and tightens the CSP |

## Structure

```
src/
├── main.ts, setup.ts, app.module.ts   bootstrap; prefix /api, helmet, CORS, validation, 6 MB JSON; GraphQL config (query limits, subscriptions)
├── common/            exception filter (SQLSTATE → status), GraphQL error format, query limits, passwords, env validation, throttler guard
├── database/          Sequelize connection (synchronize: false: the schema belongs to the SQL files)
├── realtime/          PgListenerService: one LISTEN connection for every pg_notify channel
├── auth/ permissions/ roles/ users/ two-factor/ profile/
├── categories/ venues/ events/ registrations/ notifications/
├── face-recognition/  FaceServiceClient (HTTP to face-service), repository (pgvector SQL), resolver
├── dashboard/         adminDashboard (SQL function admin_dashboard_stats)
├── seed/              npm run seed (not part of the server)
└── schema.gql         generated GraphQL schema (with every description)
test/                  e2e tests + helpers (real app, test database, supertest, graphql-ws)
scripts/setup-test-db.mjs
```

Each feature module follows the same layout: `*.model.ts`, `dto/` (inputs with class-validator), `*.repository.ts` (SQL), `*.service.ts` (who may act), `graphql/` (`*.type.ts`, `*.resolver.ts`, `*.loader.ts`). Conventions: ESM with `.js` imports; `import type` for interfaces used as decorated parameter types; a `description` on every GraphQL type, field and operation; database rules answer with `P0001` / `EM404` / `EM409`.

## Tests

- **Unit** (80 tests): services with mocked repositories, the SQLSTATE mapping, the auth guard (2FA token, password change, forged token), the face-service client (422, down, timeout), the real-time forwarding, query limits, seed options, dashboard mapping.
- **E2E** (37 tests): the real app (`configureApp`) on `event_management_system_test`, rebuilt from the schema + every migration + fixtures by `scripts/setup-test-db.mjs` (it refuses any name not ending with `_test`). It uses the `DB_*` values of `.env` (or of the environment in CI); `TEST_DB_NAME` changes the name, `PSQL_PATH` the psql executable. Covers auth, permissions, catalog, double booking, the last-seat race, cancel and check-in rules, notifications and subscriptions over a real WebSocket, the dashboard, face matching (synthetic vectors + a stand-in face service) and the seed.
