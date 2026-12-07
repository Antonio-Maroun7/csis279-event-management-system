import { Injectable } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import {
  LOCAL_OFFSET,
  SEED_CATEGORIES,
  SEED_EVENTS,
  SEED_VENUES,
  SeedEvent,
} from './seed-data.js';
import {
  chooseAttendees,
  chooseOrganizers,
  SeedError,
  SeedOptions,
  SeedUser,
} from './seed-options.js';

/** What one section did. */
export interface SectionReport {
  created: number;
  existing: number;
  skipped: { name: string; reason: string }[];
}

/** What the whole seed did (or would do, with --dry-run). */
export interface SeedReport {
  dryRun: boolean;
  categories: SectionReport;
  venues: SectionReport;
  events: SectionReport;
  /** null without --with-registrations */
  registrations: (SectionReport & { checkIns: number }) | null;
  /** proof that no account was touched */
  users: { before: number; after: number };
  userRoles: { before: number; after: number };
}

/** A seeded event, as the registrations section needs it. */
interface SeededEvent {
  id: number;
  title: string;
  organizerId: number;
  spec: SeedEvent;
}

/** PostgreSQL codes of a rule refusing ONE row: the row is skipped, the seed goes on. */
const SKIPPABLE = new Set([
  '23P01', // EXCLUDE: the venue is already booked at that time (an existing event)
  'P0001', // a rule of a trigger (hidden category, capacity above the venue...)
  'EM409', // registration refused (sold out, already registered, closed)
  'EM404',
]);

/** @returns an empty section report */
const emptySection = (): SectionReport => ({
  created: 0,
  existing: 0,
  skipped: [],
});

/**
 * @param error what a query threw
 * @returns the PostgreSQL SQLSTATE and message, when there is one
 */
const pgError = (error: unknown): { code?: string; message: string } => {
  const parent = (error as { parent?: { code?: string; message?: string } })
    .parent;
  return {
    code: parent?.code,
    message: parent?.message ?? (error as Error).message,
  };
};

/**
 * Start and end of a seeded event, from "N days from now at HH:MM" (Beirut
 * time) or "N hours from now" (rounded up to the next full hour).
 * @param spec the event of seed-data.ts
 * @param now the current time (for tests)
 * @returns ISO start and end with their time zone
 */
export const eventTimes = (
  spec: SeedEvent,
  now: Date = new Date(),
): { start: string; end: string } => {
  let start: Date;
  if (spec.hoursFromNow !== undefined) {
    start = new Date(now.getTime() + spec.hoursFromNow * 3_600_000);
    start.setUTCMinutes(0, 0, 0);
    start = new Date(start.getTime() + 3_600_000);
  } else {
    const offsetHours = Number(LOCAL_OFFSET.slice(0, 3));
    // today's date in Beirut, then the wanted day at the local time
    const local = new Date(now.getTime() + offsetHours * 3_600_000);
    const day = new Date(
      Date.UTC(
        local.getUTCFullYear(),
        local.getUTCMonth(),
        local.getUTCDate() + (spec.daysFromNow ?? 1),
      ),
    );
    const date = day.toISOString().slice(0, 10);
    start = new Date(`${date}T${spec.start ?? '10:00'}:00${LOCAL_OFFSET}`);
  }
  const end = new Date(start.getTime() + spec.hours * 3_600_000);
  return { start: start.toISOString(), end: end.toISOString() };
};

/**
 * The demo-data seed (`npm run seed`): categories, venues, events and,
 * on request, registrations. It NEVER writes users, roles, permissions,
 * 2FA data or face profiles: it only reads the accounts.
 *
 * Every row goes through the database rules (no trigger is disabled): the
 * triggers normalize names, check the event rules, create the tickets and
 * write the notifications. Each section is one transaction; inside it, each
 * row has a SAVEPOINT, so a row refused by a rule (venue already booked by an
 * existing event...) is skipped and reported, while any other error rolls the
 * whole section back. Matching existing rows: categories by LOWER(name),
 * venues by (LOWER(name), LOWER(city)), events by title + organizer.
 */
@Injectable()
export class SeedService {
  /**
   * Creates the SeedService; Nest provides the dependencies.
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(private readonly sequelize: Sequelize) {}

  /**
   * Runs every section.
   * @param options --dry-run, --with-registrations, --organizer
   * @returns what was created / already there / skipped
   * @throws SeedError (no organizer...) or the database error that rolled a section back
   */
  async run(options: SeedOptions): Promise<SeedReport> {
    const before = await this.countAccounts();
    const users = await this.readUsers();
    const organizers = chooseOrganizers(users, options.organizerEmail);

    // --dry-run: ONE transaction for everything, rolled back at the end
    const shared = options.dryRun ? await this.sequelize.transaction() : null;
    /**
     * Runs a section in its own transaction (or in the dry-run one).
     * @param work the section
     * @returns what the section returned
     */
    const section = async <T>(
      work: (t: Transaction) => Promise<T>,
    ): Promise<T> => {
      if (shared) return work(shared);
      const t = await this.sequelize.transaction();
      try {
        const result = await work(t);
        await t.commit();
        return result;
      } catch (error) {
        await t.rollback();
        throw error;
      }
    };

    try {
      const categories = await section((t) => this.seedCategories(t));
      const venues = await section((t) => this.seedVenues(t));
      const events = await section((t) =>
        this.seedEvents(t, organizers, categories.ids, venues.ids),
      );
      const registrations = options.withRegistrations
        ? await section((t) =>
            this.seedRegistrations(t, chooseAttendees(users), events.seeded),
          )
        : null;

      if (shared) await shared.rollback();
      const after = await this.countAccounts();
      return {
        dryRun: options.dryRun,
        categories: categories.report,
        venues: venues.report,
        events: events.report,
        registrations,
        users: { before: before.users, after: after.users },
        userRoles: { before: before.userRoles, after: after.userRoles },
      };
    } catch (error) {
      if (shared) await shared.rollback().catch(() => undefined);
      throw error;
    }
  }

  /**
   * @returns how many users and role assignments exist (checked before and after)
   */
  async countAccounts(): Promise<{ users: number; userRoles: number }> {
    const row = await this.sequelize.query<{
      users: number;
      userRoles: number;
    }>(
      `SELECT (SELECT count(*)::int FROM public.users) AS users,
              (SELECT count(*)::int FROM public.user_roles) AS "userRoles"`,
      { type: QueryTypes.SELECT, plain: true },
    );
    return row!;
  }

  /**
   * Reads every account with its permissions (user_permission_codes) and
   * whether it is an admin. Read only.
   * @returns the accounts
   */
  async readUsers(): Promise<SeedUser[]> {
    return this.sequelize.query<SeedUser>(
      `SELECT u.id, u.email,
              coalesce((SELECT array_agg(c) FROM public.user_permission_codes(u.id) c), '{}') AS permissions,
              EXISTS (
                SELECT 1 FROM public.user_roles ur
                JOIN public.roles r ON r.id = ur.role_id
                WHERE ur.user_id = u.id AND lower(r.name) = 'admin'
              ) AS "isAdmin"
       FROM public.users u
       ORDER BY u.id`,
      { type: QueryTypes.SELECT },
    );
  }

  /**
   * Runs one row's work inside a SAVEPOINT: a rule refusing that row only
   * skips it (reported); any other error is thrown (the section rolls back).
   * @param t the section's transaction
   * @param report where a skip is written
   * @param name the row, for the report
   * @param work the row's queries
   * @returns what work returned, or undefined when the row was skipped
   */
  private async row<T>(
    t: Transaction,
    report: SectionReport,
    name: string,
    work: () => Promise<T>,
  ): Promise<T | undefined> {
    await this.sequelize.query('SAVEPOINT seed_row', { transaction: t });
    try {
      const result = await work();
      await this.sequelize.query('RELEASE SAVEPOINT seed_row', {
        transaction: t,
      });
      return result;
    } catch (error) {
      const { code, message } = pgError(error);
      await this.sequelize.query('ROLLBACK TO SAVEPOINT seed_row', {
        transaction: t,
      });
      if (code && SKIPPABLE.has(code)) {
        report.skipped.push({ name, reason: message });
        return undefined;
      }
      throw error;
    }
  }

  /**
   * @param sql a SELECT returning one row, or none
   * @param replacements its :parameters
   * @param t the transaction
   * @returns the first row's id, or undefined
   */
  private async findId(
    sql: string,
    replacements: Record<string, unknown>,
    t: Transaction,
  ): Promise<number | undefined> {
    const rows = await this.sequelize.query<{ id: number }>(sql, {
      replacements,
      type: QueryTypes.SELECT,
      transaction: t,
    });
    return rows[0]?.id;
  }

  /**
   * Creates the categories that don't exist yet (by LOWER(name)).
   * @param t the transaction
   * @returns the report and the id of every seed category, by lower-case name
   */
  async seedCategories(
    t: Transaction,
  ): Promise<{ report: SectionReport; ids: Map<string, number> }> {
    const report = emptySection();
    const ids = new Map<string, number>();
    for (const category of SEED_CATEGORIES) {
      const existing = await this.findId(
        'SELECT id FROM public.categories WHERE lower(name) = lower(:name)',
        { name: category.name },
        t,
      );
      if (existing) {
        report.existing += 1;
        ids.set(category.name.toLowerCase(), existing);
        continue;
      }
      const id = await this.row(t, report, category.name, () =>
        this.findId(
          `INSERT INTO public.categories (name, description, is_active)
           VALUES (:name, :description, :isActive) RETURNING id`,
          { ...category },
          t,
        ),
      );
      if (id) {
        report.created += 1;
        ids.set(category.name.toLowerCase(), id);
      }
    }
    return { report, ids };
  }

  /**
   * Creates the venues that don't exist yet (by LOWER(name) + LOWER(city)).
   * @param t the transaction
   * @returns the report and the id of every seed venue, by "name|city" in lower case
   */
  async seedVenues(
    t: Transaction,
  ): Promise<{ report: SectionReport; ids: Map<string, number> }> {
    const report = emptySection();
    const ids = new Map<string, number>();
    for (const venue of SEED_VENUES) {
      const key = `${venue.name}|${venue.city}`.toLowerCase();
      const existing = await this.findId(
        `SELECT id FROM public.venues
         WHERE lower(name) = lower(:name) AND lower(city) = lower(:city)`,
        { name: venue.name, city: venue.city },
        t,
      );
      if (existing) {
        report.existing += 1;
        ids.set(key, existing);
        continue;
      }
      const id = await this.row(t, report, `${venue.name}, ${venue.city}`, () =>
        this.findId(
          `INSERT INTO public.venues (name, address, city, max_capacity)
           VALUES (:name, :address, :city, :maxCapacity) RETURNING id`,
          { ...venue },
          t,
        ),
      );
      if (id) {
        report.created += 1;
        ids.set(key, id);
      }
    }
    return { report, ids };
  }

  /**
   * Creates the events their organizer doesn't have yet (by title). The
   * organizers take turns (event 1 → organizer 1, event 2 → organizer 2...).
   * A cancelled event is inserted published, then cancelled (a legal move).
   * @param t the transaction
   * @param organizers who owns the events
   * @param categoryIds the category ids by lower-case name
   * @param venueIds the venue ids by "name|city"
   * @returns the report and every seeded event (created or already there)
   */
  async seedEvents(
    t: Transaction,
    organizers: SeedUser[],
    categoryIds: Map<string, number>,
    venueIds: Map<string, number>,
  ): Promise<{ report: SectionReport; seeded: SeededEvent[] }> {
    const report = emptySection();
    const seeded: SeededEvent[] = [];

    for (const [index, spec] of SEED_EVENTS.entries()) {
      const organizer = organizers[index % organizers.length];
      const existing = await this.findId(
        `SELECT id FROM public.events
         WHERE lower(title) = lower(:title) AND organizer_id = :organizerId`,
        { title: spec.title, organizerId: organizer.id },
        t,
      );
      if (existing) {
        report.existing += 1;
        seeded.push({
          id: existing,
          title: spec.title,
          organizerId: organizer.id,
          spec,
        });
        continue;
      }

      const categoryId = categoryIds.get(spec.category.toLowerCase());
      const venueId = venueIds.get(
        `${spec.venue.name}|${spec.venue.city}`.toLowerCase(),
      );
      if (!categoryId || !venueId) {
        report.skipped.push({
          name: spec.title,
          reason: 'its category or venue could not be created',
        });
        continue;
      }

      const { start, end } = eventTimes(spec);
      const id = await this.row(t, report, spec.title, async () => {
        const newId = await this.findId(
          `INSERT INTO public.events
             (organizer_id, venue_id, category_id, title, description,
              start_time, end_time, capacity, price, status)
           VALUES (:organizerId, :venueId, :categoryId, :title, :description,
                   :start, :end, :capacity, :price, :status)
           RETURNING id`,
          {
            organizerId: organizer.id,
            venueId,
            categoryId,
            title: spec.title,
            description: spec.description,
            start,
            end,
            capacity: spec.capacity,
            price: spec.price,
            status: spec.status === 'draft' ? 'draft' : 'published',
          },
          t,
        );
        if (spec.status === 'cancelled') {
          await this.sequelize.query(
            `UPDATE public.events SET status = 'cancelled' WHERE id = :id`,
            { replacements: { id: newId }, transaction: t },
          );
        }
        return newId;
      });
      if (id) {
        report.created += 1;
        seeded.push({ id, title: spec.title, organizerId: organizer.id, spec });
      }
    }
    return { report, seeded };
  }

  /**
   * With --with-registrations: registers existing attendees to the seeded
   * published events that have not started (2 to 5 each, the "fill" event up
   * to its capacity), then checks in the tickets asked for (check_in_ticket).
   * Normal INSERTs: the triggers create the tickets and the notifications.
   * @param t the transaction
   * @param attendees who may register (never the event's own organizer)
   * @param events the seeded events
   * @returns the report (created, already registered, refused) and the check-ins done
   */
  async seedRegistrations(
    t: Transaction,
    attendees: SeedUser[],
    events: SeededEvent[],
  ): Promise<SectionReport & { checkIns: number }> {
    const report = emptySection();
    let checkIns = 0;

    for (const [index, event] of events.entries()) {
      const state = await this.sequelize.query<{
        status: string;
        capacity: number;
        open: boolean;
        taken: number;
      }>(
        `SELECT e.status, e.capacity, e.start_time > NOW() AS open,
                (SELECT count(*)::int FROM public.registrations r
                 WHERE r.event_id = e.id AND r.status = 'confirmed') AS taken
         FROM public.events e WHERE e.id = :id`,
        {
          replacements: { id: event.id },
          type: QueryTypes.SELECT,
          plain: true,
          transaction: t,
        },
      );
      if (!state || state.status !== 'published' || !state.open) continue;

      const candidates = attendees.filter(
        (attendee) => attendee.id !== event.organizerId,
      );
      const wanted = event.spec.fill
        ? event.spec.capacity
        : Math.min(event.spec.capacity, 2 + (index % 4));
      let seats = state.capacity - state.taken;
      // a different first attendee per event, so registrations are spread
      const rotated = candidates.map(
        (_, i) => candidates[(i + index) % candidates.length],
      );

      for (const attendee of rotated.slice(0, wanted)) {
        if (seats <= 0) break;
        const already = await this.findId(
          `SELECT id FROM public.registrations
           WHERE event_id = :eventId AND user_id = :userId AND status = 'confirmed'`,
          { eventId: event.id, userId: attendee.id },
          t,
        );
        if (already) {
          report.existing += 1;
          continue;
        }
        const id = await this.row(
          t,
          report,
          `${attendee.email} → ${event.title}`,
          () =>
            this.findId(
              `INSERT INTO public.registrations (event_id, user_id)
               VALUES (:eventId, :userId) RETURNING id`,
              { eventId: event.id, userId: attendee.id },
              t,
            ),
        );
        if (id) {
          report.created += 1;
          seats -= 1;
        }
      }

      if (event.spec.checkIns) {
        // checkIns is a total: a second run checks in nobody more
        const codes = await this.sequelize.query<{ code: string }>(
          `SELECT t.ticket_code AS code
           FROM public.registrations r
           JOIN public.tickets t ON t.registration_id = r.id
           WHERE r.event_id = :eventId AND r.status = 'confirmed'
             AND t.checked_in_at IS NULL
           ORDER BY r.id
           LIMIT GREATEST(0, :limit - (
             SELECT count(*) FROM public.registrations r2
             JOIN public.tickets t2 ON t2.registration_id = r2.id
             WHERE r2.event_id = :eventId AND t2.checked_in_at IS NOT NULL
           ))`,
          {
            replacements: { eventId: event.id, limit: event.spec.checkIns },
            type: QueryTypes.SELECT,
            transaction: t,
          },
        );
        for (const { code } of codes) {
          const done = await this.row(t, report, `check-in ${code}`, () =>
            this.sequelize.query(
              'SELECT public.check_in_ticket(:eventId, :code)',
              {
                replacements: { eventId: event.id, code },
                transaction: t,
              },
            ),
          );
          if (done) checkIns += 1;
        }
      }
    }
    return { ...report, checkIns };
  }
}

export { SeedError };
