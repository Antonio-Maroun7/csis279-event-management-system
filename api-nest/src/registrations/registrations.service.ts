import { Injectable, NotFoundException } from '@nestjs/common';
import { EventsService } from '../events/events.service.js';
import { AttendeeFilterDto } from './dto/attendee-filter.dto.js';
import { CheckInDto } from './dto/check-in.dto.js';
import { MyRegistrationFilterDto } from './dto/my-registration-filter.dto.js';
import { RegistrationTab } from './registration-status.enum.js';
import {
  AttendeeRecord,
  AttendeeStats,
  MyRegistrationCounts,
  Page,
  RegistrationsRepository,
} from './registrations.repository.js';

/** "My tickets": one page of a tab, plus the number in each tab. */
export interface MyRegistrationPage extends Page<AttendeeRecord> {
  counts: MyRegistrationCounts;
}

/** The numbers at the top of an event's attendee list. */
export interface AttendeePageStats extends AttendeeStats {
  capacity: number;
  /** checked in / registered, in percent (0 when nobody registered) */
  checkInRate: number;
}

/** An event's attendee list: one page, plus the numbers at the top. */
export interface AttendeePage extends Page<AttendeeRecord> {
  stats: AttendeePageStats;
}

/** What the door scanner shows after a successful check-in. */
export interface CheckInResult {
  message: string;
  registration: AttendeeRecord;
}

/**
 * Who may do what with registrations. The rules about seats, dates and
 * check-in are enforced by the database (migration 010) and reach the client
 * through SequelizeExceptionFilter (EM404 -> NOT_FOUND, EM409 -> CONFLICT);
 * this service decides WHO may act.
 *
 * - registrations:create (attendees): register, cancel their own registration
 * - any logged-in user: their own registrations ("My tickets")
 * - the event's organizer, or events:manage_any: attendee list and check-in
 */
@Injectable()
export class RegistrationsService {
  /**
   * Creates the RegistrationsService; Nest provides the dependencies.
   * @param registrationsRepository the RegistrationsRepository (injected by Nest)
   * @param eventsService the EventsService (injected by Nest)
   */
  constructor(
    private readonly registrationsRepository: RegistrationsRepository,
    private readonly eventsService: EventsService,
  ) {}

  /**
   * Takes a seat. Safe when two people ask for the last seat at the same moment:
   * the database locks the event row, the second one gets "This event is sold out".
   * @param userId the logged-in attendee
   * @param eventId a published event that has not started
   * @returns the new registration with its ticket
   * @throws NOT_FOUND (no such event, or a draft) / CONFLICT (not open, already registered, sold out)
   */
  async register(userId: number, eventId: number): Promise<AttendeeRecord> {
    const id = await this.registrationsRepository.create(eventId, userId);
    return (await this.registrationsRepository.findById(id))!;
  }

  /**
   * @param userId the logged-in attendee
   * @param id one of their registrations
   * @returns the cancelled registration (the seat is free again)
   * @throws NotFoundException (not theirs) / CONFLICT (already cancelled, checked in, event started)
   */
  async cancel(userId: number, id: number): Promise<AttendeeRecord> {
    const registration = await this.registrationsRepository.findById(id);
    // someone else's registration doesn't exist for this user
    if (!registration || registration.userId !== userId) {
      throw new NotFoundException('Registration not found');
    }
    await this.registrationsRepository.cancel(id);
    return (await this.registrationsRepository.findById(id))!;
  }

  /**
   * @param userId the logged-in user
   * @param filter optional tab (UPCOMING), page (1), limit (10)
   * @returns one page of the tab and the number in each tab
   */
  async findMine(
    userId: number,
    filter?: MyRegistrationFilterDto | null,
  ): Promise<MyRegistrationPage> {
    const [page, counts] = await Promise.all([
      this.registrationsRepository.findMinePage({
        userId,
        tab: filter?.tab ?? RegistrationTab.UPCOMING,
        page: filter?.page ?? 1,
        limit: filter?.limit ?? 10,
      }),
      this.registrationsRepository.countMine(userId),
    ]);
    return { ...page, counts };
  }

  /**
   * Used by the event page to show "You're going" or the Register button.
   * @param userId the logged-in user
   * @param eventId the event
   * @returns the user's confirmed registration for the event, or null
   */
  async findMineForEvent(
    userId: number,
    eventId: number,
  ): Promise<AttendeeRecord | null> {
    return (
      (await this.registrationsRepository.findConfirmed(eventId, userId)) ??
      null
    );
  }

  /**
   * @param userId the logged-in user (organizer of the event, or events:manage_any)
   * @param eventId the event
   * @param filter optional search, checkedIn, page (1), limit (10)
   * @returns one page of confirmed attendees and the check-in numbers
   * @throws NotFoundException / ForbiddenException (not their event)
   */
  async findAttendees(
    userId: number,
    eventId: number,
    filter?: AttendeeFilterDto | null,
  ): Promise<AttendeePage> {
    const event = await this.eventsService.findManageable(eventId, userId);
    const [page, stats] = await Promise.all([
      this.registrationsRepository.findAttendeesPage({
        eventId,
        search: filter?.search ?? null,
        checkedIn: filter?.checkedIn ?? null,
        page: filter?.page ?? 1,
        limit: filter?.limit ?? 10,
      }),
      this.registrationsRepository.countAttendees(eventId),
    ]);
    const checkInRate =
      stats.registered === 0
        ? 0
        : Math.round((stats.checkedIn / stats.registered) * 100);
    return {
      ...page,
      stats: { ...stats, capacity: event.capacity, checkInRate },
    };
  }

  /**
   * Checks in the ticket scanned at the door (SQL function check_in_ticket).
   * @param userId the logged-in user (organizer of the event, or events:manage_any)
   * @param input eventId and ticketCode
   * @returns "<Name> checked in" and the registration
   * @throws NotFoundException / ForbiddenException (not their event) / NOT_FOUND (unknown code)
   *   / CONFLICT (already checked in, cancelled registration or event)
   */
  async checkIn(userId: number, input: CheckInDto): Promise<CheckInResult> {
    await this.eventsService.findManageable(input.eventId, userId);
    const id = await this.registrationsRepository.checkIn(
      input.eventId,
      input.ticketCode,
    );
    return this.describeCheckIn(id);
  }

  /**
   * What the door shows after a check-in (by ticket code or by face).
   * Used by the face-recognition module too, so both answers look the same.
   * @param registrationId the registration that was just checked in
   * @returns "<First> <Last> checked in" and the registration with its ticket
   */
  async describeCheckIn(registrationId: number): Promise<CheckInResult> {
    const registration =
      (await this.registrationsRepository.findById(registrationId))!;
    return {
      message: `${registration.firstName} ${registration.lastName} checked in`,
      registration,
    };
  }
}
