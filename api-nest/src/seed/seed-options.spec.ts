import { SEED_EVENTS, SEED_VENUES } from './seed-data.js';
import {
  chooseAttendees,
  chooseOrganizers,
  parseSeedOptions,
  SeedError,
  SeedUser,
} from './seed-options.js';
import { eventTimes } from './seed.service.js';

/**
 * @param id the user id
 * @param email the email
 * @param permissions the permission codes
 * @param isAdmin has the admin role
 * @returns a user as readUsers() returns it
 */
const user = (
  id: number,
  email: string,
  permissions: string[],
  isAdmin = false,
): SeedUser => ({ id, email, permissions, isAdmin });

const admin = user(
  1,
  'admin@x.com',
  ['events:create', 'registrations:create'],
  true,
);
const organizerB = user(5, 'org-b@x.com', ['events:create']);
const organizerA = user(3, 'org-a@x.com', ['events:create']);
const attendee = user(4, 'att@x.com', ['registrations:create']);

describe('parseSeedOptions', () => {
  it('reads the flags and the organizer option', () => {
    expect(
      parseSeedOptions([
        '--dry-run',
        '--with-registrations',
        '--organizer=o@x.com',
      ]),
    ).toEqual({
      dryRun: true,
      withRegistrations: true,
      organizerEmail: 'o@x.com',
    });
  });

  it('uses SEED_ORGANIZER_EMAIL when there is no --organizer, the option wins otherwise', () => {
    expect(
      parseSeedOptions([], { SEED_ORGANIZER_EMAIL: 'env@x.com' })
        .organizerEmail,
    ).toBe('env@x.com');
    expect(
      parseSeedOptions(['--organizer=opt@x.com'], {
        SEED_ORGANIZER_EMAIL: 'env@x.com',
      }).organizerEmail,
    ).toBe('opt@x.com');
    expect(
      parseSeedOptions([], { SEED_ORGANIZER_EMAIL: '  ' }).organizerEmail,
    ).toBeNull();
  });

  it('refuses an unknown option (a typo must not seed the wrong way)', () => {
    expect(() => parseSeedOptions(['--dryrun'])).toThrow(SeedError);
  });
});

describe('chooseOrganizers', () => {
  it('uses the requested organizer (email, case ignored)', () => {
    expect(chooseOrganizers([admin, organizerA], 'ORG-A@x.com')).toEqual([
      organizerA,
    ]);
  });

  it('refuses an email without an account, or without events:create', () => {
    expect(() => chooseOrganizers([admin], 'nobody@x.com')).toThrow(
      'the seed never creates users',
    );
    expect(() => chooseOrganizers([attendee], 'att@x.com')).toThrow(
      'cannot create events',
    );
  });

  it('otherwise spreads the events over the non-admin organizers, by id', () => {
    expect(
      chooseOrganizers([organizerB, admin, attendee, organizerA], null),
    ).toEqual([organizerA, organizerB]);
  });

  it('falls back to the first admin when there is no organizer', () => {
    expect(chooseOrganizers([attendee, admin], null)).toEqual([admin]);
  });

  it('stops when nobody can organize', () => {
    expect(() => chooseOrganizers([attendee], null)).toThrow(
      'Create an organizer account first',
    );
  });
});

describe('chooseAttendees', () => {
  it('keeps the users who may register, never the admins', () => {
    expect(chooseAttendees([admin, organizerA, attendee])).toEqual([attendee]);
  });
});

describe('seed data', () => {
  it('every event fits its venue and two events never share a venue on the same day', () => {
    const venues = new Map(SEED_VENUES.map((v) => [`${v.name}|${v.city}`, v]));
    const days = new Set<string>();
    for (const event of SEED_EVENTS) {
      const venue = venues.get(`${event.venue.name}|${event.venue.city}`);
      expect(venue, event.title).toBeDefined();
      expect(event.capacity).toBeLessThanOrEqual(venue!.maxCapacity);
      const day = `${event.venue.name}|${event.daysFromNow ?? `h${event.hoursFromNow}`}`;
      expect(days.has(day), `${event.title} shares its venue and day`).toBe(
        false,
      );
      days.add(day);
    }
  });
});

describe('eventTimes', () => {
  const now = new Date('2026-12-07T10:15:00Z'); // 12:15 in Beirut

  it('puts "N days from now at HH:MM" on the right Beirut day and hour', () => {
    const times = eventTimes(
      { daysFromNow: 3, start: '19:00', hours: 2 } as never,
      now,
    );
    expect(times).toEqual({
      start: '2026-12-10T17:00:00.000Z',
      end: '2026-12-10T19:00:00.000Z',
    });
  });

  it('rounds "N hours from now" up to the next full hour, always in the future', () => {
    const times = eventTimes({ hoursFromNow: 20, hours: 2 } as never, now);
    expect(times.start).toBe('2026-12-08T07:00:00.000Z');
    expect(new Date(times.start).getTime()).toBeGreaterThan(now.getTime());
  });
});
