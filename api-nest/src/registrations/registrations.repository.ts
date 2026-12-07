import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { Registration } from './registration.model.js';
import {
  RegistrationStatus,
  RegistrationTab,
} from './registration-status.enum.js';

/** The ticket of a registration (created by the trigger trg_registrations_create_ticket). */
export interface TicketRecord {
  code: string;
  checkedInAt: Date | null;
}

/** A registration as the API returns it. */
export interface RegistrationRecord {
  id: number;
  eventId: number;
  userId: number;
  status: RegistrationStatus;
  registeredAt: Date;
  cancelledAt: Date | null;
  ticket: TicketRecord;
}

/** A registration in an event's attendee list: with the attendee's name and email. */
export interface AttendeeRecord extends RegistrationRecord {
  firstName: string;
  lastName: string;
  email: string;
}

/** One page of rows. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** How many registrations the user has in each tab of "My tickets". */
export interface MyRegistrationCounts {
  upcoming: number;
  past: number;
  cancelled: number;
}

/** The numbers at the top of an event's attendee list. */
export interface AttendeeStats {
  registered: number;
  checkedIn: number;
}

/** Filters of "My tickets" (defaults already applied). */
export interface MyRegistrationFilter {
  userId: number;
  tab: RegistrationTab;
  page: number;
  limit: number;
}

/** Filters of the attendee list (defaults already applied). */
export interface AttendeeFilter {
  eventId: number;
  search: string | null;
  checkedIn: boolean | null;
  page: number;
  limit: number;
}

/** A row of the queries below, before toRecord. */
interface RegistrationRow {
  id: number;
  eventId: number;
  userId: number;
  status: RegistrationStatus;
  registeredAt: Date;
  cancelledAt: Date | null;
  ticketCode: string;
  checkedInAt: Date | null;
  firstName: string;
  lastName: string;
  email: string;
}

// the columns every query below selects (r = registrations, t = tickets, u = users)
const COLUMNS = `
  r.id, r.event_id AS "eventId", r.user_id AS "userId", r.status,
  r.registered_at AS "registeredAt", r.cancelled_at AS "cancelledAt",
  t.ticket_code AS "ticketCode", t.checked_in_at AS "checkedInAt",
  u.first_name AS "firstName", u.last_name AS "lastName", u.email`;

const FROM = `
  FROM public.registrations r
  JOIN public.tickets t ON t.registration_id = r.id
  JOIN public.users u ON u.id = r.user_id
  JOIN public.events e ON e.id = r.event_id`;

// each tab of "My tickets": which registrations, in which order (e = events).
// Fixed SQL, never built from user input.
const TABS: Record<RegistrationTab, { where: string; order: string }> = {
  [RegistrationTab.UPCOMING]: {
    where: `r.status = 'confirmed' AND e.status <> 'cancelled' AND e.end_time >= NOW()`,
    order: 'e.start_time ASC, r.id ASC',
  },
  [RegistrationTab.PAST]: {
    where: `r.status = 'confirmed' AND e.status <> 'cancelled' AND e.end_time < NOW()`,
    order: 'e.start_time DESC, r.id DESC',
  },
  [RegistrationTab.CANCELLED]: {
    where: `(r.status = 'cancelled' OR e.status = 'cancelled')`,
    order: 'COALESCE(r.cancelled_at, r.registered_at) DESC, r.id DESC',
  },
};

/**
 * @param row a row of the queries below
 * @returns the registration with its ticket nested, and the attendee's name
 */
const toRecord = ({
  ticketCode,
  checkedInAt,
  ...row
}: RegistrationRow): AttendeeRecord => ({
  ...row,
  ticket: { code: ticketCode, checkedInAt },
});

/**
 * @param text what the user typed
 * @returns an ILIKE pattern where % and _ are searched as text, not as wildcards
 */
const containsPattern = (text: string) =>
  `%${text.replace(/[\\%_]/g, '\\$&')}%`;

/**
 * Database access for registrations and tickets. The rules (seats, dates,
 * check-in) are in the database (migration 010); this class only reads and writes rows.
 */
@Injectable()
export class RegistrationsRepository {
  /**
   * Creates the RegistrationsRepository; Nest provides the dependencies.
   * @param registrationModel the typeof Registration (injected by Nest)
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(
    @InjectModel(Registration)
    private readonly registrationModel: typeof Registration,
    private readonly sequelize: Sequelize,
  ) {}

  /**
   * @param id the registration id
   * @returns the registration with its ticket and attendee, or undefined
   */
  async findById(id: number): Promise<AttendeeRecord | undefined> {
    const rows = await this.select('r.id = :id', { id });
    return rows[0];
  }

  /**
   * @param eventId the event
   * @param userId the user
   * @returns the user's confirmed registration for the event, or undefined
   */
  async findConfirmed(
    eventId: number,
    userId: number,
  ): Promise<AttendeeRecord | undefined> {
    const rows = await this.select(
      `r.event_id = :eventId AND r.user_id = :userId AND r.status = 'confirmed'`,
      { eventId, userId },
    );
    return rows[0];
  }

  /**
   * One tab of "My tickets".
   * @param filter userId, tab, page, limit
   * @returns one page of the user's registrations
   */
  findMinePage(filter: MyRegistrationFilter): Promise<Page<AttendeeRecord>> {
    const tab = TABS[filter.tab];
    return this.findPage(
      `r.user_id = :userId AND ${tab.where}`,
      tab.order,
      { userId: filter.userId },
      filter.page,
      filter.limit,
    );
  }

  /**
   * @param userId the user
   * @returns how many registrations the user has in each tab
   */
  async countMine(userId: number): Promise<MyRegistrationCounts> {
    const row = await this.sequelize.query<MyRegistrationCounts>(
      `SELECT count(*) FILTER (WHERE ${TABS.upcoming.where})::int AS upcoming,
              count(*) FILTER (WHERE ${TABS.past.where})::int AS past,
              count(*) FILTER (WHERE ${TABS.cancelled.where})::int AS cancelled
       FROM public.registrations r
       JOIN public.events e ON e.id = r.event_id
       WHERE r.user_id = :userId`,
      { replacements: { userId }, type: QueryTypes.SELECT, plain: true },
    );
    return row!;
  }

  /**
   * The confirmed attendees of an event, by last name.
   * @param filter eventId, search (name, email, ticket code), checkedIn, page, limit
   * @returns one page of attendees
   */
  findAttendeesPage(filter: AttendeeFilter): Promise<Page<AttendeeRecord>> {
    return this.findPage(
      `r.event_id = :eventId AND r.status = 'confirmed'
       AND (CAST(:pattern AS text) IS NULL
            OR u.first_name || ' ' || u.last_name ILIKE :pattern
            OR u.email ILIKE :pattern
            OR t.ticket_code ILIKE :pattern)
       AND (CAST(:checkedIn AS boolean) IS NULL
            OR (t.checked_in_at IS NOT NULL) = :checkedIn)`,
      'u.last_name, u.first_name, r.id',
      {
        eventId: filter.eventId,
        pattern: filter.search ? containsPattern(filter.search) : null,
        checkedIn: filter.checkedIn,
      },
      filter.page,
      filter.limit,
    );
  }

  /**
   * @param eventId the event
   * @returns its confirmed registrations and how many are checked in
   */
  async countAttendees(eventId: number): Promise<AttendeeStats> {
    const row = await this.sequelize.query<AttendeeStats>(
      `SELECT count(*)::int AS registered,
              count(t.checked_in_at)::int AS "checkedIn"
       FROM public.registrations r
       JOIN public.tickets t ON t.registration_id = r.id
       WHERE r.event_id = :eventId AND r.status = 'confirmed'`,
      { replacements: { eventId }, type: QueryTypes.SELECT, plain: true },
    );
    return row!;
  }

  /**
   * The trigger trg_registrations_check_rules checks the event and takes the seat;
   * trg_registrations_create_ticket creates the ticket.
   * @param eventId the event
   * @param userId the attendee
   * @returns the new registration's id
   * @throws DatabaseError EM404 (no such event) / EM409 (not open, already registered, sold out)
   */
  async create(eventId: number, userId: number): Promise<number> {
    const created = await this.registrationModel.create({ eventId, userId });
    return created.id;
  }

  /**
   * confirmed -> cancelled. The trigger trg_registrations_check_update sets cancelled_at.
   * @param id the registration id
   * @throws DatabaseError EM409 (already cancelled, checked in, event started)
   */
  async cancel(id: number): Promise<void> {
    await this.registrationModel.update(
      { status: RegistrationStatus.CANCELLED },
      { where: { id } },
    );
  }

  /**
   * Calls the SQL function check_in_ticket(event, code).
   * @param eventId the event at whose door the code was scanned
   * @param ticketCode the code
   * @returns the id of the registration that was checked in
   * @throws DatabaseError EM404 (no ticket with this code for this event) / EM409 (already checked in, cancelled)
   */
  async checkIn(eventId: number, ticketCode: string): Promise<number> {
    const row = await this.sequelize.query<{ id: number }>(
      'SELECT public.check_in_ticket(:eventId, :ticketCode) AS id',
      {
        replacements: { eventId, ticketCode },
        type: QueryTypes.SELECT,
        plain: true,
      },
    );
    return row!.id;
  }

  /**
   * Runs a SELECT of the registration columns.
   * @param where the WHERE condition (r = registrations, t = tickets, u = users, e = events)
   * @param replacements the values of its :parameters
   */
  private async select(
    where: string,
    replacements: Record<string, unknown>,
  ): Promise<AttendeeRecord[]> {
    const rows = await this.sequelize.query<RegistrationRow>(
      `SELECT ${COLUMNS} ${FROM} WHERE ${where}`,
      { replacements, type: QueryTypes.SELECT },
    );
    return rows.map(toRecord);
  }

  /**
   * One page of the registrations matching the condition, and how many match in all.
   * @param where the WHERE condition (fixed SQL with :parameters)
   * @param order the ORDER BY (fixed SQL)
   * @param replacements the values of the :parameters
   */
  private async findPage(
    where: string,
    order: string,
    replacements: Record<string, unknown>,
    page: number,
    limit: number,
  ): Promise<Page<AttendeeRecord>> {
    const [items, count] = await Promise.all([
      this.select(`${where} ORDER BY ${order} LIMIT :limit OFFSET :offset`, {
        ...replacements,
        limit,
        offset: (page - 1) * limit,
      }),
      this.sequelize.query<{ total: number }>(
        `SELECT count(*)::int AS total ${FROM} WHERE ${where}`,
        { replacements, type: QueryTypes.SELECT, plain: true },
      ),
    ]);
    const total = count?.total ?? 0;
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }
}
