# EventFlow web app (`app`)

The frontend of EventFlow: **React 19**, **Vite 8**, **React Router 7**, **Redux Toolkit**. It talks only to the GraphQL API of `api-nest` (HTTP for queries / mutations, `graphql-ws` for live notifications and seats) and runs the camera features in the browser (face capture, QR codes).

Technical docs: [../docs/technical/app/index.html](../docs/technical/app/index.html) · architecture: [../docs/architecture.md](../docs/architecture.md#frontend-structure)

## Scripts

| Script | What |
|---|---|
| `npm run dev` | dev server on `http://localhost:5173` (strict port: the API only accepts this origin) |
| `npm run build` / `npm run preview` | production build in `dist/` / serve it |
| `npm run lint` | oxlint |
| `npm test` | Vitest + Testing Library (jsdom), through `scripts/vitest.mjs` |
| `npm run test:watch` / `npm run test:cov` | watch mode / coverage |
| `npm run docs:code` | TypeDoc (JSDoc of every component, hook, thunk, selector, service) → `../docs/technical/app/` |

`scripts/vitest.mjs` starts Vitest from the project folder spelled with an uppercase drive letter: on Windows a terminal opened as `c:\…` would otherwise load two copies of Vitest ("Cannot read properties of undefined (reading 'config')").

## Environment (`.env`, see `.env.example`)

`VITE_API_URL=http://localhost:3000/api` – GraphQL is at `$VITE_API_URL/graphql`, the WebSocket at the same address with `ws://`.

## Structure

```
src/
├── main.jsx, App.jsx        store + router; every route; ErrorBoundary; lazy camera pages
├── store/index.js           configureStore: one reducer per feature
├── shared/
│   ├── api/                 graphqlFetch (ApiError + code), graphqlWsClient, forSession, tokenStorage
│   ├── components/          layout (Session / Role / Public / App / Dashboard), routing guards, ui kit, ErrorBoundary
│   ├── hooks/               useForm, useDebounce, useUrlFilters, useCamera, useQrScanner, useElementWidth
│   ├── config/roles.js      main role, navigation, home page per role
│   ├── store/toastsSlice.js
│   └── styles/global.css
├── features/
│   ├── auth/ users/ twoFactor/ roles/ categories/ venues/
│   ├── events/              list, details (live seats), organizer dashboard, event form
│   ├── registrations/       registration box, My tickets (QR), attendees (CSV), check-in by code
│   ├── notifications/       bell, page, live subscription
│   ├── faceRecognition/     face enrollment, door check-in (face / QR / code)
│   └── dashboard/           admin dashboard (SVG chart, bar lists)
└── test/                    test setup and helpers
```

Each feature has `services/` (one function per GraphQL operation), `store/` (Redux slice: thunks with `condition` + `requestId` + `forSession`, reset on `sessionEnded`, selectors), `components/` and `views/`. Permissions in the UI: `useAuth().can()`, `<Can>`, `<PermissionRoute>` – the API checks everything again.

## Tests (71)

Slices and thunks (auth, registrations, notifications, events with live seats, face, dashboard), `graphqlFetch` and `forSession`, the CSV builder (BOM, escaping, CSV injection), scan results, chart math, filters, and components (PermissionRoute, Can, RegistrationBox for visitor / attendee / registered / sold out, ErrorBoundary, ScanResultCard).
