# Postman collection

`EventFlow.postman_collection.json` holds 30 GraphQL requests grouped by feature: **Auth**, **Events (public)**, **Organizer**, **Attendee**, **Notifications**, **Admin**. Every query was validated against `api-nest/src/schema.gql`.

## Use it

1. Postman → **Import** → choose `EventFlow.postman_collection.json`.
2. The collection variables: `baseUrl` = `http://localhost:3000/api/graphql` (change it if your API runs elsewhere), `token` (filled automatically), `eventId`.
3. Run **Auth → Login** (attendee by default; change the email / password for the organizer or the admin). Its test script saves the session token in `{{token}}`; every other request sends `Authorization: Bearer {{token}}` (collection-level auth). Register and Change my password also update `{{token}}`.
4. For a 2FA account, Login answers `requiresTwoFactor: true` and a `twoFactorToken`: paste it in **Verify 2FA** with the code from the authenticator app.

Errors come back with HTTP 200 and `errors[0].extensions.code` – see [api-usage.md](../api-usage.md#errors). Login, register, 2FA, password change and face enrollment are limited to 5 attempts per minute (`TOO_MANY_REQUESTS`).

## Subscriptions

A v2.1 collection can't store WebSocket requests. In Postman: **New → GraphQL**, URL `ws://localhost:3000/api/graphql`:

- `subscription { notificationAdded { id type message eventId createdAt } }` – connection parameters `{"Authorization": "Bearer <token>"}`;
- `subscription { eventSeatsChanged(eventId: 1) { seatsTaken seatsLeft status } }` – public, no token.

Then register / cancel / check in from another tab: the messages arrive live.
