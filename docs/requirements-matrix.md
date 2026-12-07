# Requirements matrix

Every line of the final project requirements (CSIS 279, *CSIS279_Final_Project*) and of the midterm feedback, with where it is covered.

## Development phase

| Requirement | Where it is covered |
|---|---|
| **NestJS backend, API modularity, modular / feature-based structure** | `api-nest/src/<feature>/` – 17 modules (auth, permissions, roles, users, two-factor, profile, categories, venues, events, registrations, notifications, face-recognition, dashboard, realtime, health, database, seed), each with model / dto / repository / service / graphql (type, resolver, loader); [architecture.md](architecture.md#backend-modules) |
| **GraphQL for (at least) 25 % of the endpoints** | **100 %**: 23 queries, 38 mutations, 2 subscriptions, no REST controller (`api-nest/src/schema.gql`, [API reference](api/index.html)) |
| **Alter the database schema; the DB is the backbone and handles the business logic** | migrations `001` → `016` ([database.md](database.md)): RBAC, 2FA codes, password changes, per-email sign-in lockout (race-safe, `FOR UPDATE`), 1:1 face sign-in (`verify_face_login`), EXCLUDE against double booking, last-seat lock (`FOR UPDATE`), ticket codes, check-in, notifications written by triggers + `pg_notify`, live seats, pgvector face matching, dashboard statistics, comments on every function; services only decide *who* may act |
| **React front-end, modular and component-based** | `app/src/features/<feature>/{services,store,components,views}` + shared UI kit `app/src/shared/components/ui`; [app/README.md](../app/README.md) |
| **Responsive, user-friendly interface (standard + new features)** | layouts for visitors / attendees / organizers & admins, phone bottom navigation, tested at 380 px ([screenshot](screenshots/12-phone-events.png)); loading / empty / error states, toasts, confirmations, accessible dialogs and live regions |
| **Redux for state management** | Redux Toolkit: 13 slices (`app/src/store/index.js`), thunks with `condition` / `requestId` / `forSession`, selectors, reset on logout; tests `app/src/**/store/*.test.js` |
| **High-level feature (e.g. face recognition)** | **face-recognition check-in**: `face-service/` (MTCNN + InceptionResnetV1 VGGFace2), migration 012 (pgvector, `match_face`, `check_in_by_face`), `api-nest/src/face-recognition/`, `app/src/features/faceRecognition/` (enrollment with consent, door camera). Also: live updates (LISTEN/NOTIFY → GraphQL subscriptions), QR tickets and QR scanning, 2FA, admin analytics |
| **Robust error handling, front and back** | DB SQLSTATEs → `SequelizeExceptionFilter` → `formatGraphqlError` (`extensions.code`) → `ApiError` → forms / toasts / EmptyState / **ErrorBoundary**; face service down → `SERVICE_UNAVAILABLE` with a fallback; [README › Error handling](../README.md#error-handling); tests `sequelize-exception.filter.spec.ts`, `graphqlFetch.test.js`, `ErrorBoundary.test.jsx` |
| **Validation of incoming data** | class-validator DTOs on every input (whitelist, one message per field), GraphQL query depth / size limits, photo size and format, CHECK constraints and triggers in the database, client-side validators in the forms |
| **Security against common web vulnerabilities (JWT)** | JWT + `password_changed_at`, bcrypt, 2FA (TOTP, encrypted secret, hashed backup codes), RBAC from the DB, ownership checks, throttling, helmet (CSP, HSTS…), CORS, GraphQL depth / field limits, CSV-injection protection, face data with consent; [README › Security](../README.md#security); tests `auth.spec.ts`, `query-limits.spec.ts` |

## Documentation

| Requirement | Where |
|---|---|
| Project setup instructions | [README › Setup](../README.md#setup), [demo.md](demo.md#1-prepare-the-demo-database-the-day-before), per-project READMEs |
| API endpoints and usage | [GraphQL API reference](api/index.html) (SpectaQL, "Swagger-like"), [api-usage.md](api-usage.md), [Postman collection](postman/), GraphiQL in development |
| Database schema description | [database.md](database.md) (ER diagram, tables, constraints, triggers, functions by migration) |
| Third-party libraries or tools | [README › Third-party libraries and tools](../README.md#third-party-libraries-and-tools) (versions from package.json / requirements.txt) |
| How to run and test | [README › Running](../README.md#running), [README › Testing](../README.md#testing), CI workflow `.github/workflows/ci.yml` |
| Technical documentation of every method (parameters, returns) | TSDoc / JSDoc / docstrings in the code; generated: [docs/technical/](technical/index.html) (TypeDoc for api-nest and app with 0 undocumented items of ours, pdoc for the face service); `COMMENT ON FUNCTION` for every SQL function |
| Comprehensive API documentation using Swagger or a similar tool | SpectaQL reference generated from the GraphQL schema, every type / field / operation described (`npm run docs:api`) |

## Live demo

| Requirement | Where |
|---|---|
| Brief presentation of features and technologies | [demo.md](demo.md) (10-minute script), README architecture diagram |
| Live demonstration | [demo.md › script](demo.md#2-the-10-minute-script), demo data from the seeds |
| Detailed questions, adding a feature on the spot | [demo.md › likely questions](demo.md#4-likely-questions-short-answers) (incl. "how to add a feature end to end"); consistent module / slice patterns make it quick |

## Grading criteria

| Criterion | Points | Evidence |
|---|---|---|
| Modular backend (NestJS modularity, GraphQL, structure; well-structured DB, all services) | 25 | the module list above; 100 % GraphQL; 16 migrations (001 → 016); e2e tests of every service |
| High-level feature | 10 | face-recognition check-in end to end (+ live subscriptions, QR) |
| React UI (modular, components, Redux, reusable components, organization) | 25 | features + shared UI kit; 13 Redux slices; 71 frontend tests |
| Error handling | 10 | the error pipeline above; ErrorBoundary; fallbacks |
| Documentation, technical docs, API docs (Swagger or similar) | 10 | README, docs/ (API reference, usage, Postman, database, architecture, demo, technical) |
| Demo / add a feature on the spot | 20 | demo.md |

## Midterm feedback (90/100)

| Feedback | What changed for the final |
|---|---|
| Creativity and innovation 8/10 | face-recognition check-in (deep-learning embeddings + pgvector), live seats and notifications from the database, QR tickets and door scanning, admin analytics in SQL |
| Functionality 28/30 | every page on GraphQL; registrations, tickets, check-in (code / QR / face), notifications, dashboard; visitors can browse without logging in (midterm limitation removed) |
| Coverage 18/20 | the midterm promises delivered: admin dashboard, live seat counts, QR tickets, CSV export, public browsing; demo-data seed in the API |
| Code quality 8/10 | consistent module / slice patterns, rules in the DB, lint clean, unit + e2e + frontend tests in CI (numbers: run `npm test` / `npm run test:e2e`), hardening (helmet, query limits, ErrorBoundary) |
| Documentation / presentation 8/10 – *"improving a few areas of documentation and refinement would help you achieve a higher grade"* | rewritten README, Swagger-like GraphQL reference, API usage guide, Postman collection, database and architecture docs, TypeDoc / pdoc technical docs, demo script, this matrix |
| Demo add/feature 20/20 | demo.md with the script, fallbacks and answers |
