import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Order, QueryTypes, WhereOptions, literal } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { EventDto } from './dto/event.dto.js';
import { EventStatus } from './event-status.enum.js';
import { Event } from './event.model.js';

/** An event as the API returns it. */
export interface EventRecord {
  id: number;
  organizerId: number;
  venueId: number;
  categoryId: number;
  title: string;
  description: string | null;
  startTime: Date;
  endTime: Date;
  capacity: number;
  price: number;
  status: EventStatus;
  seatsTaken: number;
  seatsLeft: number;
  isPast: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** One page of events. */
export interface EventPage {
  items: EventRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Filters of the public events page (defaults already applied). */
export interface PublicEventFilter {
  search: string | null;
  categoryId: number | null;
  city: string | null;
  page: number;
  limit: number;
}

/** Filters of the organizer / admin events page (defaults already applied). */
export interface ManagedEventFilter {
  organizerId: number | null; // null = every organizer (admin)
  status: EventStatus | null;
  search: string | null;
  page: number;
  limit: number;
}

/** The numbers at the top of the organizer / admin events page. */
export interface EventCounts {
  total: number;
  draft: number;
  published: number;
  cancelled: number;
  completed: number;
  upcoming: number;
  nextStartTime: Date | null;
}

/** An event that blocks a venue at the requested time. */
export interface OverlappingEvent {
  title: string;
  organizerId: number;
  venueName: string;
}

// every event comes with its confirmed registrations
const withSeatsTaken = {
  attributes: {
    include: [
      [
        literal(
          `(SELECT count(*)::int FROM registrations
            WHERE registrations.event_id = "Event"."id" AND registrations.status = 'confirmed')`,
        ),
        'seatsTaken',
      ],
    ],
  } as never,
};

/**
 * @param event an event loaded with withSeatsTaken
 * @returns the event with price as a number, seats left and whether it ended
 */
const toRecord = (event: Event): EventRecord => {
  const plain = event.get({ plain: true });
  return {
    ...plain,
    price: Number(plain.price), // NUMERIC comes back as a string
    seatsLeft: Math.max(0, plain.capacity - plain.seatsTaken),
    isPast: new Date(plain.endTime).getTime() <= Date.now(),
  };
};

/**
 * @param event the validated input
 * @returns the columns an organizer can write
 */
const toRow = (event: EventDto) => ({
  title: event.title,
  description: event.description ?? null,
  categoryId: event.categoryId,
  venueId: event.venueId,
  startTime: event.startTime,
  endTime: event.endTime,
  capacity: event.capacity,
  price: event.price,
});

/**
 * @param text what the user typed
 * @returns an ILIKE pattern where % and _ are searched as text, not as wildcards
 */
const containsPattern = (text: string) =>
  `%${text.replace(/[\\%_]/g, '\\$&')}%`;

/**
 * Database access for events. The business rules are in the database
 * (migration 009); this class only reads and writes rows.
 */
@Injectable()
export class EventsRepository {
  /**
   * Creates the EventsRepository; Nest provides the dependencies.
   * @param eventModel the typeof Event (injected by Nest)
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(
    @InjectModel(Event) private readonly eventModel: typeof Event,
    private readonly sequelize: Sequelize,
  ) {}

  /**
   * Public page: published events that have not ended, soonest first.
   * @param filter search, categoryId, city, page, limit
   * @returns one page of events
   */
  findPublicPage(filter: PublicEventFilter): Promise<EventPage> {
    const conditions: WhereOptions[] = [
      { status: EventStatus.PUBLISHED },
      { endTime: { [Op.gt]: literal('NOW()') } },
    ];
    if (filter.search) {
      const pattern = this.sequelize.escape(containsPattern(filter.search));
      conditions.push({
        [Op.or]: [
          { title: { [Op.iLike]: containsPattern(filter.search) } },
          { description: { [Op.iLike]: containsPattern(filter.search) } },
          {
            venueId: {
              [Op.in]: literal(
                `(SELECT id FROM venues WHERE name ILIKE ${pattern})`,
              ),
            },
          },
        ],
      });
    }
    if (filter.categoryId) conditions.push({ categoryId: filter.categoryId });
    if (filter.city) {
      const city = this.sequelize.escape(filter.city);
      conditions.push({
        venueId: {
          [Op.in]: literal(
            `(SELECT id FROM venues WHERE lower(city) = lower(${city}))`,
          ),
        },
      });
    }
    return this.findPage(
      conditions,
      [
        ['startTime', 'ASC'],
        ['id', 'ASC'],
      ],
      filter.page,
      filter.limit,
    );
  }

  /**
   * Organizer / admin page: every status, newest start first.
   * @param filter organizerId (null = everybody), status, search, page, limit
   * @returns one page of events
   */
  findManagedPage(filter: ManagedEventFilter): Promise<EventPage> {
    const conditions: WhereOptions[] = [];
    if (filter.organizerId)
      conditions.push({ organizerId: filter.organizerId });
    if (filter.status) conditions.push({ status: filter.status });
    if (filter.search)
      conditions.push({
        title: { [Op.iLike]: containsPattern(filter.search) },
      });
    return this.findPage(
      conditions,
      [
        ['startTime', 'DESC'],
        ['id', 'DESC'],
      ],
      filter.page,
      filter.limit,
    );
  }

  /**
   * @param organizerId null = every organizer (admin)
   * @returns events per status, upcoming published events and the next start time
   */
  async countByStatus(organizerId: number | null): Promise<EventCounts> {
    const row = await this.sequelize.query<EventCounts>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'draft')::int AS draft,
              count(*) FILTER (WHERE status = 'published')::int AS published,
              count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
              count(*) FILTER (WHERE status = 'completed')::int AS completed,
              count(*) FILTER (WHERE status = 'published' AND start_time > NOW())::int AS upcoming,
              min(start_time) FILTER (WHERE status = 'published' AND start_time > NOW()) AS "nextStartTime"
       FROM public.events
       WHERE CAST(:organizerId AS integer) IS NULL OR organizer_id = :organizerId`,
      { replacements: { organizerId }, type: QueryTypes.SELECT, plain: true },
    );
    return row!;
  }

  /**
   * @param id the event id
   * @returns the event, or undefined
   */
  async findById(id: number): Promise<EventRecord | undefined> {
    const event = await this.eventModel.findOne({
      ...withSeatsTaken,
      where: { id },
    });
    return event ? toRecord(event) : undefined;
  }

  /**
   * Used by EventsLoader (the event of each registration, step 9).
   * @param ids event ids
   * @returns those events, in any order
   */
  async findByIds(ids: number[]): Promise<EventRecord[]> {
    const events = await this.eventModel.findAll({
      ...withSeatsTaken,
      where: { id: { [Op.in]: ids } },
    });
    return events.map(toRecord);
  }

  /**
   * Used after the EXCLUDE constraint refused a time slot, to say which event is in the way.
   * @param venueId the venue
   * @param startTime start of the requested slot
   * @param endTime end of the requested slot
   * @param excludeId the event being edited (it can't block itself)
   * @returns the first draft/published event at that venue overlapping the slot, or undefined
   */
  async findOverlapping(
    venueId: number,
    startTime: Date,
    endTime: Date,
    excludeId: number | null,
  ): Promise<OverlappingEvent | undefined> {
    const row = await this.sequelize.query<OverlappingEvent>(
      `SELECT e.title, e.organizer_id AS "organizerId", v.name AS "venueName"
       FROM public.events e
       JOIN public.venues v ON v.id = e.venue_id
       WHERE e.venue_id = :venueId
         AND e.status IN ('draft', 'published')
         AND tstzrange(e.start_time, e.end_time, '[)') && tstzrange(:startTime, :endTime, '[)')
         AND (CAST(:excludeId AS integer) IS NULL OR e.id <> :excludeId)
       ORDER BY e.start_time
       LIMIT 1`,
      {
        replacements: { venueId, startTime, endTime, excludeId },
        type: QueryTypes.SELECT,
        plain: true,
      },
    );
    return row ?? undefined;
  }

  /**
   * @param organizerId the logged-in organizer
   * @param event the validated input
   * @param status draft or published
   * @returns the new event
   * @throws ExclusionConstraintError (double booking) / DatabaseError P0001 (a rule of the trigger)
   */
  async create(
    organizerId: number,
    event: EventDto,
    status: EventStatus,
  ): Promise<EventRecord> {
    const created = await this.eventModel.create({
      ...toRow(event),
      organizerId,
      status,
    });
    return (await this.findById(created.id))!;
  }

  /**
   * @param id the event id
   * @param event the validated input
   * @throws ExclusionConstraintError (double booking) / DatabaseError P0001 (a rule of the trigger)
   */
  async update(id: number, event: EventDto): Promise<void> {
    await this.eventModel.update(toRow(event), { where: { id } });
  }

  /**
   * Publishes, cancels or completes an event.
   * @param id the event id
   * @param status the new status (the trigger refuses moves that aren't allowed)
   * @returns resolves once saved
   */
  async setStatus(id: number, status: EventStatus): Promise<void> {
    await this.eventModel.update({ status }, { where: { id } });
  }

  /**
   * @param id the event id
   * @throws DatabaseError P0001 when it isn't a draft (trigger trg_events_only_delete_drafts)
   */
  async remove(id: number): Promise<void> {
    await this.eventModel.destroy({ where: { id } });
  }

  /**
   * Marks ended published events as completed (SQL function complete_past_events).
   * @returns how many events were completed
   */
  async completePastEvents(): Promise<number> {
    const row = await this.sequelize.query<{ count: number }>(
      'SELECT public.complete_past_events() AS count',
      { type: QueryTypes.SELECT, plain: true },
    );
    return row?.count ?? 0;
  }

  /**
   * One page of events matching the conditions, with the total, in one query.
   */
  private async findPage(
    conditions: WhereOptions[],
    order: Order,
    page: number,
    limit: number,
  ): Promise<EventPage> {
    const { rows, count } = await this.eventModel.findAndCountAll({
      ...withSeatsTaken,
      where: { [Op.and]: conditions },
      order,
      limit,
      offset: (page - 1) * limit,
    });
    return {
      items: rows.map(toRecord),
      total: count,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(count / limit)),
    };
  }
}
