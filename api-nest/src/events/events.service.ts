import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ExclusionConstraintError } from 'sequelize';
import { PermissionsRepository } from '../permissions/permissions.repository.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { EventFilterDto } from './dto/event-filter.dto.js';
import { EventDto } from './dto/event.dto.js';
import { ManagedEventFilterDto } from './dto/managed-event-filter.dto.js';
import { EventStatus } from './event-status.enum.js';
import {
  EventCounts,
  EventPage,
  EventRecord,
  EventsRepository,
} from './events.repository.js';

/** The organizer / admin events page: one page plus the numbers at the top. */
export interface ManagedEventPage extends EventPage {
  counts: EventCounts;
}

/**
 * Who may do what with events. The rules about the event itself (dates,
 * capacity, double booking, status moves) are enforced by the database
 * (migration 009); this service decides WHO may act, and turns the
 * database's refusals into clear messages.
 *
 * - everybody: the published events, and any event that isn't a draft
 * - events:create (organizers): create events, manage their own
 * - events:manage_any (admin): manage every event
 */
@Injectable()
export class EventsService {
  /**
   * Creates the EventsService; Nest provides the dependencies.
   * @param eventsRepository the EventsRepository (injected by Nest)
   * @param permissionsRepository the PermissionsRepository (injected by Nest)
   */
  constructor(
    private readonly eventsRepository: EventsRepository,
    private readonly permissionsRepository: PermissionsRepository,
  ) {}

  /**
   * @param filter optional search, categoryId, city, page (1), limit (9)
   * @returns published events that have not ended, soonest first
   */
  findPublic(filter?: EventFilterDto | null): Promise<EventPage> {
    return this.eventsRepository.findPublicPage({
      search: filter?.search ?? null,
      categoryId: filter?.categoryId ?? null,
      city: filter?.city ?? null,
      page: filter?.page ?? 1,
      limit: filter?.limit ?? 9,
    });
  }

  /**
   * Organizer: their own events. Admin (events:manage_any): every event.
   * @param userId the logged-in user
   * @param filter optional status, search, page (1), limit (10)
   * @returns one page of events and the numbers per status
   */
  async findManaged(
    userId: number,
    filter?: ManagedEventFilterDto | null,
  ): Promise<ManagedEventPage> {
    const organizerId = (await this.canManageAny(userId)) ? null : userId;
    const [page, counts] = await Promise.all([
      this.eventsRepository.findManagedPage({
        organizerId,
        status: filter?.status ?? null,
        search: filter?.search ?? null,
        page: filter?.page ?? 1,
        limit: filter?.limit ?? 10,
      }),
      this.eventsRepository.countByStatus(organizerId),
    ]);
    return { ...page, counts };
  }

  /**
   * A draft only exists for its organizer and the admins: for everybody else it is a 404.
   * @param id the event id
   * @param userId the logged-in user, or undefined for a visitor
   * @returns the event
   * @throws NotFoundException
   */
  async findOne(id: number, userId?: number): Promise<EventRecord> {
    const event = await this.eventsRepository.findById(id);
    if (
      !event ||
      (event.status === EventStatus.DRAFT &&
        !(await this.canManage(event, userId)))
    ) {
      throw new NotFoundException('Event not found');
    }
    return event;
  }

  /**
   * @param userId the logged-in organizer (becomes the event's organizer)
   * @param input the event, and publish (default: saved as a draft)
   * @returns the new event
   * @throws BadRequestException (dates, or a rule refused by the database) / ConflictException (venue booked)
   */
  async create(userId: number, input: CreateEventDto): Promise<EventRecord> {
    this.checkTimes(input);
    const status = input.publish ? EventStatus.PUBLISHED : EventStatus.DRAFT;
    try {
      return await this.eventsRepository.create(userId, input, status);
    } catch (error) {
      throw await this.explainDoubleBooking(error, input, null, userId);
    }
  }

  /**
   * @param id the event id
   * @param userId the logged-in user (must be the organizer, or have events:manage_any)
   * @param input every editable field
   * @returns the updated event
   * @throws NotFoundException / ForbiddenException / BadRequestException / ConflictException
   */
  async update(
    id: number,
    userId: number,
    input: EventDto,
  ): Promise<EventRecord> {
    const event = await this.findManageable(id, userId);
    this.checkTimes(input);
    try {
      await this.eventsRepository.update(id, input);
    } catch (error) {
      throw await this.explainDoubleBooking(
        error,
        input,
        id,
        event.organizerId,
      );
    }
    return (await this.eventsRepository.findById(id))!;
  }

  /**
   * draft -> published. The database refuses it when the start has passed.
   * @param id the event id
   * @param userId the logged-in user
   * @returns the published event
   */
  async publish(id: number, userId: number): Promise<EventRecord> {
    await this.findManageable(id, userId);
    await this.eventsRepository.setStatus(id, EventStatus.PUBLISHED);
    return (await this.eventsRepository.findById(id))!;
  }

  /**
   * draft / published -> cancelled. Registrations and tickets stay for history.
   * @param id the event id
   * @param userId the logged-in user
   * @returns the cancelled event
   */
  async cancel(id: number, userId: number): Promise<EventRecord> {
    await this.findManageable(id, userId);
    await this.eventsRepository.setStatus(id, EventStatus.CANCELLED);
    return (await this.eventsRepository.findById(id))!;
  }

  /**
   * Only drafts can be deleted (trigger trg_events_only_delete_drafts).
   * @param id the event id
   * @param userId the logged-in user
   */
  async remove(id: number, userId: number): Promise<void> {
    await this.findManageable(id, userId);
    await this.eventsRepository.remove(id);
  }

  /**
   * Also used by the registrations module (attendee list, check-in).
   * @param id the event id
   * @param userId the logged-in user
   * @returns the event, when the user is its organizer or has events:manage_any
   * @throws NotFoundException (missing, or someone else's draft) / ForbiddenException (someone else's event)
   */
  async findManageable(id: number, userId: number): Promise<EventRecord> {
    const event = await this.eventsRepository.findById(id);
    const allowed = event ? await this.canManage(event, userId) : false;
    // someone else's draft doesn't even exist for this user
    if (!event || (event.status === EventStatus.DRAFT && !allowed)) {
      throw new NotFoundException('Event not found');
    }
    if (!allowed)
      throw new ForbiddenException('You can only manage your own events');
    return event;
  }

  /**
   * @returns true for the event's organizer, and for users with events:manage_any
   */
  private async canManage(
    event: EventRecord,
    userId?: number,
  ): Promise<boolean> {
    if (!userId) return false;
    if (event.organizerId === userId) return true;
    return this.canManageAny(userId);
  }

  /**
   * @returns true when the user has events:manage_any (read from the database)
   */
  private async canManageAny(userId: number): Promise<boolean> {
    const codes = await this.permissionsRepository.findCodesByUserId(userId);
    return codes.includes('events:manage_any');
  }

  /**
   * A clearer message than the CHECK constraint chk_event_times.
   * @throws BadRequestException when the end is not after the start
   */
  private checkTimes(input: EventDto): void {
    if (input.endTime.getTime() <= input.startTime.getTime()) {
      throw new BadRequestException('End time must be after the start time');
    }
  }

  /**
   * When the EXCLUDE constraint refused the slot, finds the event in the way.
   * Its title is only shown to its own organizer.
   * @returns a ConflictException for a double booking, otherwise the error unchanged
   */
  private async explainDoubleBooking(
    error: unknown,
    input: EventDto,
    excludeId: number | null,
    organizerId: number,
  ): Promise<unknown> {
    if (!(error instanceof ExclusionConstraintError)) return error;
    const other = await this.eventsRepository.findOverlapping(
      input.venueId,
      input.startTime,
      input.endTime,
      excludeId,
    );
    const booked = `${other?.venueName ?? 'This venue'} is already booked at that time`;
    return new ConflictException(
      other && other.organizerId === organizerId
        ? `${booked} for "${other.title}"`
        : booked,
    );
  }
}
