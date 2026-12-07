import http from 'node:http';
import {
  idOf,
  inDays,
  startTestApp,
  TestApp,
  USERS,
} from './helpers/test-app.js';

/**
 * A unit vector of 512 numbers, mostly along `axis`, tilted towards `towards`
 * by `tilt`: two vectors built on the same axis are "the same person".
 * @param axis the main direction
 * @param tilt how much of the second direction (0 = exactly the axis)
 * @param towards the second direction
 * @returns the vector, length 1
 */
const unit = (axis: number, tilt = 0, towards = 511): number[] => {
  const v = Array.from({ length: 512 }, () => 0);
  v[axis] = Math.cos(tilt);
  v[towards] += Math.sin(tilt);
  return v;
};
/** pgvector's text form of a vector */
const vec = (v: number[]) => `[${v.join(',')}]`;

describe('admin dashboard (SQL statistics)', () => {
  let test: TestApp;
  beforeAll(async () => {
    test = await startTestApp();
  });
  afterAll(() => test.close());

  it('matches direct SQL counts, and only dashboard:read may see it', async () => {
    const res = await test.gql<{ adminDashboard: Record<string, any> }>(
      `{ adminDashboard { totalUsers confirmedRegistrations cancelledRegistrations
          eventsByStatus { status count } usersByRole { role count } registrationsPerDay { day count } } }`,
      {},
      await test.tokenFor(USERS.admin),
    );
    expect(res.error).toBeNull();
    const dashboard = res.data!.adminDashboard;
    const [counts] = await test.sql<Record<string, number>>(
      `SELECT (SELECT count(*)::int FROM public.users) AS users,
              (SELECT count(*)::int FROM public.registrations WHERE status = 'confirmed') AS confirmed,
              (SELECT count(*)::int FROM public.registrations WHERE status = 'cancelled') AS cancelled,
              (SELECT count(*)::int FROM public.events WHERE status = 'published') AS published`,
    );
    expect(dashboard.totalUsers).toBe(counts.users);
    expect(dashboard.confirmedRegistrations).toBe(counts.confirmed);
    expect(dashboard.cancelledRegistrations).toBe(counts.cancelled);
    expect(
      dashboard.eventsByStatus.find(
        (s: { status: string }) => s.status === 'PUBLISHED',
      ).count,
    ).toBe(counts.published);
    expect(dashboard.registrationsPerDay).toHaveLength(30);

    const organizer = await test.gql(
      `{ adminDashboard { totalUsers } }`,
      {},
      await test.tokenFor(USERS.organizer),
    );
    expect(organizer.error?.code).toBe('FORBIDDEN');
  });
});

describe('face matching in SQL (match_face / check_in_by_face, synthetic vectors)', () => {
  let test: TestApp;
  let eventId: number;
  const ids: Record<string, number> = {};

  beforeAll(async () => {
    test = await startTestApp();
    for (const key of [
      'attendee1',
      'attendee2',
      'attendee3',
      'attendee4',
    ] as const) {
      const [row] = await test.sql<{ id: number }>(
        'SELECT id FROM public.users WHERE email = :email',
        {
          email: USERS[key],
        },
      );
      ids[key] = row.id;
    }
    const event = await test.gql<{ createEvent: { id: number } }>(
      `mutation($i: CreateEventInput!) { createEvent(input: $i) { id } }`,
      {
        i: {
          title: 'Face event',
          categoryId: await idOf(test, 'categories', 'E2E Category'),
          venueId: await idOf(test, 'venues', 'E2E Hall'),
          capacity: 30,
          price: 0,
          startTime: inDays(30),
          endTime: inDays(30, 12),
          publish: true,
        },
      },
      await test.tokenFor(USERS.organizer),
    );
    eventId = event.data!.createEvent.id;
    // attendee1 and attendee2 are registered and enrolled; attendee2 looks like attendee3
    for (const key of ['attendee1', 'attendee2', 'attendee3'] as const) {
      await test.gql(
        `mutation($id: Int!) { registerForEvent(eventId: $id) { id } }`,
        { id: eventId },
        await test.tokenFor(USERS[key]),
      );
    }
    const faces: Record<string, number[]> = {
      attendee1: unit(0),
      attendee2: unit(1),
      attendee3: unit(1, 0.05, 2), // almost the same face as attendee2
    };
    for (const [key, embedding] of Object.entries(faces)) {
      await test.sql(
        `INSERT INTO public.face_profiles (user_id, embedding, consented_at)
         VALUES (:userId, CAST(:embedding AS vector), NOW()) RETURNING user_id`,
        { userId: ids[key], embedding: vec(embedding) },
      );
    }
  });
  afterAll(() => test.close());

  it('the database refuses an embedding that is not length 1', async () => {
    await expect(
      test.sql(
        `INSERT INTO public.face_profiles (user_id, embedding, consented_at)
         VALUES (:userId, CAST(:embedding AS vector), NOW()) RETURNING user_id`,
        // attendee4 has no face yet (enrolled later through GraphQL)
        {
          userId: ids.attendee4,
          embedding: vec(Array.from({ length: 512 }, () => 1)),
        },
      ),
    ).rejects.toThrow('chk_face_profiles_normalized');
  });

  it('a new photo of the same person matches (small cosine distance)', async () => {
    const [match] = await test.sql<{ user_id: number; distance: number }>(
      `SELECT user_id, distance FROM public.match_face(:eventId, CAST(:embedding AS vector))`,
      { eventId, embedding: vec(unit(0, 0.2)) },
    );
    expect(match.user_id).toBe(ids.attendee1);
    expect(match.distance).toBeCloseTo(1 - Math.cos(0.2), 5);
  });

  it('a stranger → EM404 "No registered attendee of this event matches this face"', async () => {
    await expect(
      test.sql(
        `SELECT * FROM public.match_face(:eventId, CAST(:embedding AS vector))`,
        {
          eventId,
          embedding: vec(unit(300)),
        },
      ),
    ).rejects.toThrow('No registered attendee of this event matches this face');
  });

  it('two lookalikes (margin < 0.05) → EM409, the ticket code must be used', async () => {
    await expect(
      test.sql(
        `SELECT * FROM public.match_face(:eventId, CAST(:embedding AS vector))`,
        {
          eventId,
          embedding: vec(unit(1, 0.025, 2)),
        },
      ),
    ).rejects.toThrow(
      'Two attendees look too alike to the camera: please use the ticket code',
    );
  });

  it('check_in_by_face checks the ticket in, then refuses a second time (check_in_ticket rules)', async () => {
    const [row] = await test.sql<{ registration_id: number }>(
      `SELECT registration_id FROM public.check_in_by_face(:eventId, CAST(:embedding AS vector))`,
      { eventId, embedding: vec(unit(0, 0.1)) },
    );
    const [ticket] = await test.sql<{ checked: boolean }>(
      `SELECT checked_in_at IS NOT NULL AS checked FROM public.tickets WHERE registration_id = :id`,
      { id: row.registration_id },
    );
    expect(ticket.checked).toBe(true);
    await expect(
      test.sql(
        `SELECT * FROM public.check_in_by_face(:eventId, CAST(:embedding AS vector))`,
        {
          eventId,
          embedding: vec(unit(0, 0.1)),
        },
      ),
    ).rejects.toThrow('was already checked in');
  });

  describe('through GraphQL, with a stand-in face service', () => {
    let stub: http.Server;
    let next: () => { status: number; body: unknown };

    beforeAll(async () => {
      stub = http.createServer((req, res) => {
        const answer =
          req.headers['x-face-service-key'] === 'e2e-face-key'
            ? next()
            : { status: 401, body: { detail: 'Invalid face service key' } };
        res.writeHead(answer.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(answer.body));
      });
      await new Promise<void>((resolve) =>
        stub.listen(8765, '127.0.0.1', resolve),
      );
    });
    afterAll(() => new Promise((resolve) => stub.close(resolve)));

    const CHECK = `mutation($i: CheckInByFaceInput!) { checkInByFace(input: $i) { message similarity } }`;
    const IMAGE = 'data:image/jpeg;base64,AAAA';

    it('enroll needs consent, then saves the embedding the service returns', async () => {
      const token = await test.tokenFor(USERS.attendee4);
      const ENROLL = `mutation($i: EnrollFaceInput!) { enrollMyFace(input: $i) { model } }`;
      const refused = await test.gql(
        ENROLL,
        { i: { image: IMAGE, consent: false } },
        token,
      );
      expect(refused.error).toEqual({
        code: 'BAD_REQUEST',
        message: 'Please agree to the use of your face for check-in',
      });
      next = () => ({
        status: 200,
        body: { embedding: unit(5), faces: 1, probability: 0.99 },
      });
      const ok = await test.gql(
        ENROLL,
        { i: { image: IMAGE, consent: true } },
        token,
      );
      expect(ok.data).toEqual({
        enrollMyFace: { model: 'inceptionresnetv1-vggface2' },
      });
    });

    it("passes the service's 422 message on as BAD_REQUEST", async () => {
      next = () => ({
        status: 422,
        body: {
          detail: 'More than one face in the photo: only you should be in it',
        },
      });
      const res = await test.gql(
        `mutation($i: EnrollFaceInput!) { enrollMyFace(input: $i) { model } }`,
        { i: { image: IMAGE, consent: true } },
        await test.tokenFor(USERS.attendee4),
      );
      expect(res.error).toEqual({
        code: 'BAD_REQUEST',
        message: 'More than one face in the photo: only you should be in it',
      });
    });

    it('checkInByFace: "<Name> checked in" with the similarity; FORBIDDEN for an attendee', async () => {
      await test.gql(
        `mutation($id: Int!) { registerForEvent(eventId: $id) { id } }`,
        { id: eventId },
        await test.tokenFor(USERS.attendee4),
      );
      next = () => ({
        status: 200,
        body: { embedding: unit(5, 0.1), faces: 1, probability: 0.99 },
      });
      const res = await test.gql(
        CHECK,
        { i: { eventId, image: IMAGE } },
        await test.tokenFor(USERS.organizer),
      );
      expect(res.data).toEqual({
        checkInByFace: {
          message: 'Rami Saad checked in',
          similarity: Math.round(Math.cos(0.1) * 1000) / 10,
        },
      });
      const attendee = await test.gql(
        CHECK,
        { i: { eventId, image: IMAGE } },
        await test.tokenFor(USERS.attendee1),
      );
      expect(attendee.error?.code).toBe('FORBIDDEN');
    });

    it('a service that is down → SERVICE_UNAVAILABLE "use the ticket code"', async () => {
      next = () => ({ status: 500, body: {} });
      const res = await test.gql(
        CHECK,
        { i: { eventId, image: IMAGE } },
        await test.tokenFor(USERS.organizer),
      );
      expect(res.error).toEqual({
        code: 'SERVICE_UNAVAILABLE',
        message:
          'Face recognition is not available right now: please use the ticket code',
      });
    });

    it('deleteMyFace removes the profile; a second time → NOT_FOUND', async () => {
      const token = await test.tokenFor(USERS.attendee4);
      expect(
        (await test.gql(`mutation { deleteMyFace }`, {}, token)).data,
      ).toEqual({ deleteMyFace: true });
      expect(
        (await test.gql(`mutation { deleteMyFace }`, {}, token)).error?.code,
      ).toBe('NOT_FOUND');
    });
  });
});
