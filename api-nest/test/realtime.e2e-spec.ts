import { Client, createClient } from 'graphql-ws';
import WebSocket from 'ws';
import {
  idOf,
  inDays,
  startTestApp,
  TestApp,
  USERS,
} from './helpers/test-app.js';

/**
 * Subscribes and collects every result.
 * @param client the graphql-ws client
 * @param query the subscription
 * @param variables its variables
 * @returns the results received so far, and a promise of the first one
 */
const collect = (
  client: Client,
  query: string,
  variables: Record<string, unknown> = {},
) => {
  const received: unknown[] = [];
  let resolveFirst: (value: unknown) => void;
  const first = new Promise((resolve) => {
    resolveFirst = resolve;
  });
  client.subscribe(
    { query, variables },
    {
      next: (result) => {
        received.push(result);
        resolveFirst(result);
      },
      error: (error) => {
        received.push({ error });
        resolveFirst({ error });
      },
      complete: () => undefined,
    },
  );
  return { received, first };
};

/**
 * @param promise what to wait for
 * @param ms the longest wait
 * @returns the value, or "timeout"
 */
const within = (promise: Promise<unknown>, ms = 8000) =>
  Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve('timeout'), ms)),
  ]);

describe('live push: PostgreSQL NOTIFY → GraphQL subscriptions over graphql-ws', () => {
  let test: TestApp;
  let organizer: string;
  let attendee: string;
  let eventId: number;
  const clients: Client[] = [];
  /**
   * @param token a session token, or none (a visitor)
   * @returns a graphql-ws client of the test app
   */
  const wsClient = (token?: string) => {
    const client = createClient({
      url: `${test.url.replace('http', 'ws')}/api/graphql`,
      webSocketImpl: WebSocket,
      retryAttempts: 0,
      lazy: false,
      connectionParams: token ? { Authorization: `Bearer ${token}` } : {},
    });
    clients.push(client);
    return client;
  };

  beforeAll(async () => {
    test = await startTestApp();
    organizer = await test.tokenFor(USERS.organizer);
    attendee = await test.tokenFor(USERS.attendee4);
    const event = await test.gql<{ createEvent: { id: number } }>(
      `mutation($i: CreateEventInput!) { createEvent(input: $i) { id } }`,
      {
        i: {
          title: 'Live event',
          categoryId: await idOf(test, 'categories', 'E2E Category'),
          venueId: await idOf(test, 'venues', 'E2E Hall'),
          capacity: 30,
          price: 0,
          startTime: inDays(25),
          endTime: inDays(25, 12),
          publish: true,
        },
      },
      organizer,
    );
    eventId = event.data!.createEvent.id;
  });
  afterAll(async () => {
    await Promise.all(
      clients.map((client) => Promise.resolve(client.dispose())),
    );
    await test.close();
  });

  it('eventSeatsChanged reaches a visitor (no token) when someone registers', async () => {
    const seats = collect(
      wsClient(),
      `subscription($id: Int!) { eventSeatsChanged(eventId: $id) { eventId seatsTaken seatsLeft status } }`,
      { id: eventId },
    );
    const otherEvent = collect(
      wsClient(),
      `subscription { eventSeatsChanged(eventId: 999999) { eventId } }`,
    );
    await new Promise((resolve) => setTimeout(resolve, 500)); // subscribed

    const reg = await test.gql(
      `mutation($id: Int!) { registerForEvent(eventId: $id) { id } }`,
      { id: eventId },
      attendee,
    );
    expect(reg.error).toBeNull();

    expect(await within(seats.first)).toEqual({
      data: {
        eventSeatsChanged: {
          eventId,
          seatsTaken: 1,
          seatsLeft: 29,
          status: 'PUBLISHED',
        },
      },
    });
    expect(otherEvent.received).toEqual([]);
  });

  it('notificationAdded pushes the CHECKED_IN notification written by the trigger to its user only', async () => {
    const mine = collect(
      wsClient(attendee),
      `subscription { notificationAdded { type eventTitle isRead } }`,
    );
    const someoneElse = collect(
      wsClient(await test.tokenFor(USERS.attendee1)),
      `subscription { notificationAdded { type } }`,
    );
    await new Promise((resolve) => setTimeout(resolve, 500));

    const [{ code }] = await test.sql<{ code: string }>(
      `SELECT t.ticket_code AS code FROM public.tickets t
       JOIN public.registrations r ON r.id = t.registration_id
       JOIN public.users u ON u.id = r.user_id
       WHERE r.event_id = :eventId AND u.email = :email`,
      { eventId, email: USERS.attendee4 },
    );
    const check = await test.gql(
      `mutation($i: CheckInInput!) { checkInTicket(input: $i) { message } }`,
      { i: { eventId, ticketCode: code } },
      organizer,
    );
    expect(check.error).toBeNull();

    expect(await within(mine.first)).toEqual({
      data: {
        notificationAdded: {
          type: 'CHECKED_IN',
          eventTitle: 'Live event',
          isRead: false,
        },
      },
    });
    expect(someoneElse.received).toEqual([]);
  });

  it('notificationAdded refuses a visitor (it needs a token)', async () => {
    const visitor = collect(
      wsClient(),
      `subscription { notificationAdded { type } }`,
    );
    const first = (await within(visitor.first)) as {
      errors?: { message: string }[];
      error?: unknown;
    };
    expect(JSON.stringify(first)).toContain('Please log in to continue');
  });
});
