import {
  idOf,
  inDays,
  startTestApp,
  TestApp,
  USERS,
} from './helpers/test-app.js';

const CREATE = `mutation($i: CreateEventInput!) { createEvent(input: $i) { id status title } }`;
const REGISTER = `mutation($id: Int!) { registerForEvent(eventId: $id) { id ticket { code } } }`;

describe('events, registrations and check-in (rules in the database)', () => {
  let test: TestApp;
  let organizer: string;
  let organizer2: string;
  let attendees: string[];
  let hall: number;
  let tiny: number;
  let category: number;

  /**
   * Creates an event of the first organizer.
   * @param input what changes from the defaults
   * @param token who creates it
   * @returns the GraphQL answer
   */
  const create = (input: Record<string, unknown>, token = organizer) =>
    test.gql<{ createEvent: { id: number; status: string; title: string } }>(
      CREATE,
      {
        i: {
          title: 'E2E event',
          categoryId: category,
          venueId: hall,
          capacity: 20,
          price: 0,
          startTime: inDays(10),
          endTime: inDays(10, 12),
          ...input,
        },
      },
      token,
    );

  beforeAll(async () => {
    test = await startTestApp();
    organizer = await test.tokenFor(USERS.organizer);
    organizer2 = await test.tokenFor(USERS.organizer2);
    attendees = await Promise.all(
      [USERS.attendee1, USERS.attendee2, USERS.attendee3].map((email) =>
        test.tokenFor(email),
      ),
    );
    hall = await idOf(test, 'venues', 'E2E Hall');
    tiny = await idOf(test, 'venues', 'E2E Tiny Room');
    category = await idOf(test, 'categories', 'E2E Category');
  });
  afterAll(() => test.close());

  it('create a draft, publish it', async () => {
    const draft = await create({
      title: 'Draft then published',
      startTime: inDays(11),
      endTime: inDays(11, 12),
    });
    expect(draft.data!.createEvent.status).toBe('DRAFT');
    const id = draft.data!.createEvent.id;
    const published = await test.gql(
      `mutation($id: Int!) { publishEvent(id: $id) { status } }`,
      { id },
      organizer,
    );
    expect(published.data).toEqual({ publishEvent: { status: 'PUBLISHED' } });
  });

  it('a draft is invisible to other users (NOT_FOUND), visible to its organizer', async () => {
    const draft = await create({
      title: 'Secret draft',
      startTime: inDays(12),
      endTime: inDays(12, 12),
    });
    const id = draft.data!.createEvent.id;
    const q = `query($id: Int!) { event(id: $id) { title } }`;
    expect((await test.gql(q, { id })).error?.code).toBe('NOT_FOUND');
    expect((await test.gql(q, { id }, attendees[0])).error?.code).toBe(
      'NOT_FOUND',
    );
    expect((await test.gql(q, { id }, organizer2)).error?.code).toBe(
      'NOT_FOUND',
    );
    expect((await test.gql(q, { id }, organizer)).data).toEqual({
      event: { title: 'Secret draft' },
    });
  });

  it('double booking: the same venue at an overlapping time → CONFLICT naming the venue', async () => {
    await create({
      title: 'First booking',
      startTime: inDays(13),
      endTime: inDays(13, 12),
      publish: true,
    });
    const clash = await create(
      {
        title: 'Second booking',
        startTime: inDays(13, 11),
        endTime: inDays(13, 13),
        publish: true,
      },
      organizer2,
    );
    expect(clash.error).toEqual({
      code: 'CONFLICT',
      message: 'E2E Hall is already booked at that time',
    });
    // the same organizer is told which of their events is in the way
    const own = await create({
      title: 'Own clash',
      startTime: inDays(13, 11),
      endTime: inDays(13, 13),
    });
    expect(own.error?.message).toBe(
      'E2E Hall is already booked at that time for "First booking"',
    );
  });

  it('the database refuses a start in the past and a capacity above the venue', async () => {
    const past = await create({
      startTime: inDays(-1),
      endTime: inDays(-1, 12),
    });
    expect(past.error).toEqual({
      code: 'BAD_REQUEST',
      message: 'Start time must be in the future',
    });
    const big = await create({
      venueId: tiny,
      capacity: 6,
      startTime: inDays(14),
      endTime: inDays(14, 12),
    });
    expect(big.error?.message).toBe(
      'Capacity cannot be more than the venue capacity (5 seats)',
    );
  });

  it('the last seat: 3 registrations at the same moment on a 1-seat event → exactly 1 succeeds', async () => {
    const event = await create({
      title: 'One seat',
      venueId: tiny,
      capacity: 1,
      startTime: inDays(15),
      endTime: inDays(15, 12),
      publish: true,
    });
    const id = event.data!.createEvent.id;

    const answers = await Promise.all(
      attendees.map((token) => test.gql(REGISTER, { id }, token)),
    );

    const ok = answers.filter((answer) => answer.data?.registerForEvent);
    const refused = answers.filter((answer) => answer.error);
    expect(ok).toHaveLength(1);
    expect(refused.map((answer) => answer.error)).toEqual([
      { code: 'CONFLICT', message: 'This event is sold out' },
      { code: 'CONFLICT', message: 'This event is sold out' },
    ]);
    const [{ count }] = await test.sql<{ count: number }>(
      `SELECT count(*)::int AS count FROM public.registrations WHERE event_id = :id AND status = 'confirmed'`,
      { id },
    );
    expect(count).toBe(1);
  });

  it('registration rules: no second registration, no registration on a draft', async () => {
    const event = await create({
      title: 'Register rules',
      startTime: inDays(16),
      endTime: inDays(16, 12),
      publish: true,
    });
    const id = event.data!.createEvent.id;
    expect((await test.gql(REGISTER, { id }, attendees[0])).error).toBeNull();
    expect((await test.gql(REGISTER, { id }, attendees[0])).error).toEqual({
      code: 'CONFLICT',
      message: 'You are already registered for this event',
    });
    const draft = await create({
      title: 'Draft, no registration',
      startTime: inDays(17),
      endTime: inDays(17, 12),
    });
    expect(
      (
        await test.gql(
          REGISTER,
          { id: draft.data!.createEvent.id },
          attendees[0],
        )
      ).error?.code,
    ).toBe('NOT_FOUND');
  });

  it("cancel rules: only the owner cancels a registration; another organizer can't cancel the event", async () => {
    const event = await create({
      title: 'Cancel rules',
      startTime: inDays(18),
      endTime: inDays(18, 12),
      publish: true,
    });
    const id = event.data!.createEvent.id;
    const reg = await test.gql<{ registerForEvent: { id: number } }>(
      REGISTER,
      { id },
      attendees[1],
    );
    const regId = reg.data!.registerForEvent.id;

    const notMine = await test.gql(
      `mutation($id: Int!) { cancelRegistration(id: $id) { id } }`,
      { id: regId },
      attendees[0],
    );
    expect(notMine.error).toEqual({
      code: 'NOT_FOUND',
      message: 'Registration not found',
    });
    const mine = await test.gql(
      `mutation($id: Int!) { cancelRegistration(id: $id) { status } }`,
      { id: regId },
      attendees[1],
    );
    expect(mine.data).toEqual({ cancelRegistration: { status: 'CANCELLED' } });

    const other = await test.gql(
      `mutation($id: Int!) { cancelEvent(id: $id) { status } }`,
      { id },
      organizer2,
    );
    expect(other.error?.code).toBe('FORBIDDEN');
    const own = await test.gql(
      `mutation($id: Int!) { cancelEvent(id: $id) { status } }`,
      { id },
      organizer,
    );
    expect(own.data).toEqual({ cancelEvent: { status: 'CANCELLED' } });
    // a cancelled event is history: it can't be published again
    const again = await test.gql(
      `mutation($id: Int!) { publishEvent(id: $id) { status } }`,
      { id },
      organizer,
    );
    expect(again.error?.message).toBe('A cancelled event cannot be changed');
  });

  it('check-in by ticket code: once, then CONFLICT; the trigger writes a CHECKED_IN notification', async () => {
    const event = await create({
      title: 'Check-in',
      startTime: inDays(19),
      endTime: inDays(19, 12),
      publish: true,
    });
    const id = event.data!.createEvent.id;
    const reg = await test.gql<{
      registerForEvent: { ticket: { code: string } };
    }>(REGISTER, { id }, attendees[2]);
    const code = reg.data!.registerForEvent.ticket.code;
    expect(code).toMatch(/^EVT-[A-Z0-9]{7}$/);

    const CHECK = `mutation($i: CheckInInput!) { checkInTicket(input: $i) { message } }`;
    // the code is trimmed and uppercased
    const first = await test.gql(
      CHECK,
      { i: { eventId: id, ticketCode: ` ${code.toLowerCase()} ` } },
      organizer,
    );
    expect(first.data).toEqual({
      checkInTicket: { message: 'Lea Khoury checked in' },
    });
    const second = await test.gql(
      CHECK,
      { i: { eventId: id, ticketCode: code } },
      organizer,
    );
    expect(second.error).toEqual({
      code: 'CONFLICT',
      message: 'Lea Khoury was already checked in',
    });
    const notMine = await test.gql(
      CHECK,
      { i: { eventId: id, ticketCode: code } },
      organizer2,
    );
    expect(notMine.error?.code).toBe('FORBIDDEN');

    const rows = await test.sql<{ type: string }>(
      `SELECT n.type FROM public.notifications n
       JOIN public.users u ON u.id = n.user_id
       WHERE n.event_id = :id AND u.email = :email ORDER BY n.id`,
      { id, email: USERS.attendee3 },
    );
    expect(rows.map((row) => row.type)).toEqual(['registered', 'checked_in']);
  });
});
