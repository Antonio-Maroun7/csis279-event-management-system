import {
  Args,
  Context,
  Int,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { Public } from '../../auth/public.decorator.js';
import type { AuthenticatedRequest } from '../../common/authenticated-request.js';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { EventType } from '../../events/graphql/event.type.js';
import { EventsLoader } from '../../events/graphql/events.loader.js';
import type { EventRecord } from '../../events/events.repository.js';
import { RequirePermissions } from '../../permissions/require-permissions.decorator.js';
import { AttendeeFilterDto } from '../dto/attendee-filter.dto.js';
import { CheckInDto } from '../dto/check-in.dto.js';
import { MyRegistrationFilterDto } from '../dto/my-registration-filter.dto.js';
// import type: interfaces used as decorated parameter types (@Parent)
import type { RegistrationRecord } from '../registrations.repository.js';
import type {
  AttendeePage,
  CheckInResult,
  MyRegistrationPage,
} from '../registrations.service.js';
import { RegistrationsService } from '../registrations.service.js';
import {
  AttendeePageType,
  CheckInResultType,
  MyRegistrationPageType,
} from './registration-page.types.js';
import { AttendeeType, RegistrationType } from './registration.type.js';

/**
 * GraphQL operations for registrations and tickets.
 */
@Resolver(() => RegistrationType)
export class RegistrationsResolver {
  /**
   * Creates the RegistrationsResolver; Nest provides the dependencies.
   * @param registrationsService the business rules
   * @param eventsLoader batches the events of all registrations in one query
   */
  constructor(
    private readonly registrationsService: RegistrationsService,
    private readonly eventsLoader: EventsLoader,
  ) {}

  // ── Attendee ───────────────────────────────────────────────

  /**
   * @param filter optional tab, page, limit
   * @param request the HTTP request (AuthGuard set userId)
   * @returns one tab of the user's registrations and the number in each tab
   */
  @Query(() => MyRegistrationPageType, {
    description: '"My tickets": UPCOMING, PAST or CANCELLED',
  })
  myRegistrations(
    @Args('filter', { type: () => MyRegistrationFilterDto, nullable: true })
    filter: MyRegistrationFilterDto | undefined,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<MyRegistrationPage> {
    return this.registrationsService.findMine(request.userId, filter);
  }

  /**
   * @param eventId the event
   * @param request the HTTP request
   * @returns the user's confirmed registration for this event, or null
   */
  @Query(() => RegistrationType, {
    nullable: true,
    description: 'null when the user is not registered for this event',
  })
  myRegistration(
    @Args('eventId', { type: () => Int }, ParseIdPipe) eventId: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<RegistrationRecord | null> {
    return this.registrationsService.findMineForEvent(request.userId, eventId);
  }

  /**
   * @param eventId a published event that has not started
   * @param request the HTTP request
   * @returns the new registration and its ticket – needs registrations:create
   */
  @Mutation(() => RegistrationType, {
    description:
      'Take a seat at an event (registrations:create). CONFLICT: sold out, already registered or registration closed',
  })
  @RequirePermissions('registrations:create')
  registerForEvent(
    @Args('eventId', { type: () => Int }, ParseIdPipe) eventId: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<RegistrationRecord> {
    return this.registrationsService.register(request.userId, eventId);
  }

  /**
   * @param id one of the user's registrations
   * @param request the HTTP request
   * @returns the cancelled registration – needs registrations:create
   */
  @Mutation(() => RegistrationType, {
    description:
      'Cancel your own registration before the event starts: the seat is given back',
  })
  @RequirePermissions('registrations:create')
  cancelRegistration(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<RegistrationRecord> {
    return this.registrationsService.cancel(request.userId, id);
  }

  // ── Organizer / admin (needs events:create; the service checks ownership) ──

  /**
   * @param eventId an event the user manages
   * @param filter optional search, checkedIn, page, limit
   * @param request the HTTP request
   * @returns one page of confirmed attendees and the check-in numbers
   */
  @Query(() => AttendeePageType, {
    description:
      'The attendees of an event with the check-in numbers (organizer of the event, or events:manage_any)',
  })
  @RequirePermissions('events:create')
  eventAttendees(
    @Args('eventId', { type: () => Int }, ParseIdPipe) eventId: number,
    @Args('filter', { type: () => AttendeeFilterDto, nullable: true })
    filter: AttendeeFilterDto | undefined,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<AttendeePage> {
    return this.registrationsService.findAttendees(
      request.userId,
      eventId,
      filter,
    );
  }

  /**
   * @param input eventId and the ticket code scanned at the door
   * @param request the HTTP request
   * @returns "<Name> checked in" and the registration
   */
  @Mutation(() => CheckInResultType, {
    description:
      'Check in a ticket at the door by its code (organizer of the event, or events:manage_any). CONFLICT when already checked in or cancelled',
  })
  @RequirePermissions('events:create')
  checkInTicket(
    @Args('input') input: CheckInDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<CheckInResult> {
    return this.registrationsService.checkIn(request.userId, input);
  }

  // ── Fields loaded only when asked for ─────────────────────
  // @Public: the registration itself was already checked by the query that returned it.

  /**
   * @param registration the parent registration
   * @returns its event (batched with the other registrations of the query)
   */
  @Public()
  @ResolveField(() => EventType)
  event(
    @Parent() registration: RegistrationRecord,
  ): Promise<EventRecord | null> {
    return this.eventsLoader.load(registration.eventId);
  }
}

/**
 * The same `event` field for the `Attendee` type (a GraphQL type gets its
 * field resolvers from the resolver of that exact type, not from its parent class).
 */
@Resolver(() => AttendeeType)
export class AttendeesResolver {
  /**
   * Creates the AttendeesResolver; Nest provides the dependencies.
   * @param eventsLoader batches the events
   */
  constructor(private readonly eventsLoader: EventsLoader) {}

  /**
   * @param attendee the parent registration
   * @returns its event (batched)
   */
  @Public()
  @ResolveField(() => EventType)
  event(@Parent() attendee: RegistrationRecord): Promise<EventRecord | null> {
    return this.eventsLoader.load(attendee.eventId);
  }
}
