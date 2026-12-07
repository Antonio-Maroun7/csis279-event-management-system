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
import { CategoriesLoader } from '../../categories/graphql/categories.loader.js';
import { CategoryRecord } from '../../categories/categories.repository.js';
import type { AuthenticatedRequest } from '../../common/authenticated-request.js';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { RequirePermissions } from '../../permissions/require-permissions.decorator.js';
import { UsersLoader } from '../../users/graphql/users.loader.js';
import { UserSummary } from '../../users/users.repository.js';
import { VenuesLoader } from '../../venues/graphql/venues.loader.js';
import { VenueRecord } from '../../venues/venues.repository.js';
import { CreateEventDto } from '../dto/create-event.dto.js';
import { EventFilterDto } from '../dto/event-filter.dto.js';
import { EventDto } from '../dto/event.dto.js';
import { ManagedEventFilterDto } from '../dto/managed-event-filter.dto.js';
// import type: EventRecord is an interface used as a decorated parameter type (@Parent)
import type { EventPage, EventRecord } from '../events.repository.js';
import { EventsService, ManagedEventPage } from '../events.service.js';
import { EventPageType, ManagedEventPageType } from './event-page.types.js';
import { EventType } from './event.type.js';

/**
 * GraphQL operations for events.
 */
@Resolver(() => EventType)
export class EventsResolver {
  /**
   * Creates the EventsResolver; Nest provides the dependencies.
   * @param eventsService the business rules
   * @param categoriesLoader batches the categories of all events in one query
   * @param venuesLoader batches the venues
   * @param usersLoader batches the organizers' names
   */
  constructor(
    private readonly eventsService: EventsService,
    private readonly categoriesLoader: CategoriesLoader,
    private readonly venuesLoader: VenuesLoader,
    private readonly usersLoader: UsersLoader,
  ) {}

  // ── Queries ────────────────────────────────────────────────

  /**
   * @param filter optional search, categoryId, city, page, limit
   * @returns published events that have not ended, soonest first
   */
  @Public()
  @Query(() => EventPageType, {
    description: 'Public events page: published, not ended, soonest first',
  })
  events(
    @Args('filter', { type: () => EventFilterDto, nullable: true })
    filter?: EventFilterDto,
  ): Promise<EventPage> {
    return this.eventsService.findPublic(filter);
  }

  /**
   * Public, but with a token the organizer (or an admin) can also open drafts.
   * @param id the event id
   * @param request the HTTP request (userId is set when a valid token was sent)
   * @returns the event
   */
  @Public()
  @Query(() => EventType, {
    description:
      'One event. Public; a draft only for its organizer (NOT_FOUND for anybody else)',
  })
  event(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<EventRecord> {
    return this.eventsService.findOne(id, request.userId);
  }

  /**
   * @param filter optional status, search, page, limit
   * @param request the HTTP request (AuthGuard set userId)
   * @returns the organizer's events (every event for events:manage_any) and the counts – needs events:create
   */
  @Query(() => ManagedEventPageType, {
    description: 'Organizer / admin events page',
  })
  @RequirePermissions('events:create')
  myEvents(
    @Args('filter', { type: () => ManagedEventFilterDto, nullable: true })
    filter: ManagedEventFilterDto | undefined,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<ManagedEventPage> {
    return this.eventsService.findManaged(request.userId, filter);
  }

  // ── Mutations (needs events:create; the service checks ownership) ──

  /**
   * @param input the event, and publish (default false: a draft)
   * @param request the HTTP request (the user becomes the organizer)
   * @returns the new event
   */
  @Mutation(() => EventType, {
    description:
      'Create an event, as a draft or published at once with publish: true (events:create). CONFLICT on double booking',
  })
  @RequirePermissions('events:create')
  createEvent(
    @Args('input') input: CreateEventDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<EventRecord> {
    return this.eventsService.create(request.userId, input);
  }

  /**
   * @param id the event id
   * @param input every editable field
   * @param request the HTTP request
   * @returns the updated event
   */
  @Mutation(() => EventType, {
    description:
      'Change an event (its organizer, or events:manage_any). The database checks the times, the venue and the seats already taken',
  })
  @RequirePermissions('events:create')
  updateEvent(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Args('input') input: EventDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<EventRecord> {
    return this.eventsService.update(id, request.userId, input);
  }

  /**
   * @param id a draft event
   * @param request the HTTP request
   * @returns the published event
   */
  @Mutation(() => EventType, {
    description:
      'Publish a draft (its organizer, or events:manage_any): it becomes public and open for registration',
  })
  @RequirePermissions('events:create')
  publishEvent(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<EventRecord> {
    return this.eventsService.publish(id, request.userId);
  }

  /**
   * @param id a draft or published event
   * @param request the HTTP request
   * @returns the cancelled event
   */
  @Mutation(() => EventType, {
    description:
      'Cancel an event (its organizer, or events:manage_any). Confirmed attendees are notified; registrations stay in the history',
  })
  @RequirePermissions('events:create')
  cancelEvent(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<EventRecord> {
    return this.eventsService.cancel(id, request.userId);
  }

  /**
   * @param id a draft event
   * @param request the HTTP request
   * @returns true
   */
  @Mutation(() => Boolean, {
    description: 'Only drafts; cancel a published event instead',
  })
  @RequirePermissions('events:create')
  async deleteEvent(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<boolean> {
    await this.eventsService.remove(id, request.userId);
    return true;
  }

  // ── Fields loaded only when asked for ─────────────────────
  // @Public: the event itself was already checked by the query that returned it.

  /**
   * @param event the parent event
   * @returns its category (batched with the other events of the query)
   */
  @Public()
  @ResolveField()
  category(@Parent() event: EventRecord): Promise<CategoryRecord | null> {
    return this.categoriesLoader.load(event.categoryId);
  }

  /**
   * @param event the parent event
   * @returns its venue (batched)
   */
  @Public()
  @ResolveField()
  venue(@Parent() event: EventRecord): Promise<VenueRecord | null> {
    return this.venuesLoader.load(event.venueId);
  }

  /**
   * @param event the parent event
   * @returns the organizer's name (batched)
   */
  @Public()
  @ResolveField()
  organizer(@Parent() event: EventRecord): Promise<UserSummary | null> {
    return this.usersLoader.load(event.organizerId);
  }
}
