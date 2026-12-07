import { Sequelize } from 'sequelize-typescript';
import { SEED_EVENTS } from '../src/seed/seed-data.js';
import { SeedService } from '../src/seed/seed.service.js';
import { startTestApp, TestApp } from './helpers/test-app.js';

const OPTIONS = {
  dryRun: false,
  withRegistrations: false,
  organizerEmail: null,
};

describe('demo-data seed (never users, idempotent, through the database rules)', () => {
  let test: TestApp;
  let seed: SeedService;

  /** @returns the rows the seed must never change, and the catalog sizes */
  const snapshot = async () => {
    const [row] = await test.sql<Record<string, number>>(
      `SELECT (SELECT count(*)::int FROM public.users) AS users,
              (SELECT count(*)::int FROM public.user_roles) AS "userRoles",
              (SELECT count(*)::int FROM public.roles) AS roles,
              (SELECT count(*)::int FROM public.role_permissions) AS "rolePermissions",
              (SELECT count(*)::int FROM public.face_profiles) AS faces,
              (SELECT count(*)::int FROM public.categories) AS categories,
              (SELECT count(*)::int FROM public.venues) AS venues,
              (SELECT count(*)::int FROM public.events) AS events`,
    );
    return row;
  };

  beforeAll(async () => {
    test = await startTestApp();
    seed = new SeedService(test.app.get(Sequelize));
  });
  afterAll(() => test.close());

  it('--dry-run reports what it would create and changes nothing', async () => {
    const before = await snapshot();
    const report = await seed.run({ ...OPTIONS, dryRun: true });
    expect(report.events.created).toBe(SEED_EVENTS.length);
    expect(await snapshot()).toEqual(before);
  });

  it('a first run creates the catalog without touching any account', async () => {
    const before = await snapshot();
    const report = await seed.run(OPTIONS);
    const after = await snapshot();
    expect(report.events.created + report.events.existing).toBe(
      SEED_EVENTS.length,
    );
    expect(after.events).toBe(before.events + report.events.created);
    for (const key of [
      'users',
      'userRoles',
      'roles',
      'rolePermissions',
      'faces',
    ]) {
      expect(after[key], key).toBe(before[key]);
    }
  });

  it('a second run creates nothing', async () => {
    const before = await snapshot();
    const report = await seed.run(OPTIONS);
    expect(
      report.categories.created + report.venues.created + report.events.created,
    ).toBe(0);
    expect(await snapshot()).toEqual(before);
  });

  it('every seeded event respects the rules: capacity ≤ venue, no overlap in a venue', async () => {
    const [{ overCapacity }] = await test.sql<{ overCapacity: number }>(
      `SELECT count(*)::int AS "overCapacity" FROM public.events e
       JOIN public.venues v ON v.id = e.venue_id WHERE e.capacity > v.max_capacity`,
    );
    const [{ overlaps }] = await test.sql<{ overlaps: number }>(
      `SELECT count(*)::int AS overlaps FROM public.events a
       JOIN public.events b ON a.id < b.id AND a.venue_id = b.venue_id
       WHERE a.status IN ('draft', 'published') AND b.status IN ('draft', 'published')
         AND tstzrange(a.start_time, a.end_time) && tstzrange(b.start_time, b.end_time)`,
    );
    expect({ overCapacity, overlaps }).toEqual({
      overCapacity: 0,
      overlaps: 0,
    });
  });

  it('--with-registrations fills the small event, never above its capacity, and twice creates nothing more', async () => {
    const first = await seed.run({ ...OPTIONS, withRegistrations: true });
    expect(first.registrations!.created).toBeGreaterThan(0);
    const [small] = await test.sql<{ capacity: number; taken: number }>(
      `SELECT e.capacity, (SELECT count(*)::int FROM public.registrations r
                           WHERE r.event_id = e.id AND r.status = 'confirmed') AS taken
       FROM public.events e WHERE e.title LIKE 'Startup Pitch Night%'`,
    );
    expect(small.taken).toBe(small.capacity);
    const second = await seed.run({ ...OPTIONS, withRegistrations: true });
    expect(second.registrations!.created).toBe(0);
    expect(second.registrations!.checkIns).toBe(0);
  });
});
