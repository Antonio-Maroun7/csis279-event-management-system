import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { CategoryType } from '../../categories/graphql/category.type.js';
import { UserSummaryType } from '../../users/graphql/user-summary.type.js';
import { VenueType } from '../../venues/graphql/venue.type.js';
import { EventStatus } from '../event-status.enum.js';

/**
 * GraphQL type `Event`. category, venue and organizer are resolved by
 * EventsResolver with DataLoaders, only when the query asks for them.
 */
@ObjectType('Event', {
  description: 'An event: when, where, how many seats, and who organizes it',
})
export class EventType {
  @Field(() => Int, { description: 'Unique id' })
  id: number;

  @Field({ description: 'Event title (at most 120 characters)' })
  title: string;

  @Field(() => String, {
    description:
      'What attendees will see and learn (optional, at most 5000 characters)',
    nullable: true,
  })
  description: string | null;

  @Field({
    description: 'When the event starts (always in the future for a new event)',
  })
  startTime: Date;

  @Field({ description: 'When the event ends (after startTime)' })
  endTime: Date;

  @Field(() => Int, {
    description: "Number of seats (at most the venue's capacity)",
  })
  capacity: number;

  @Field(() => Float, { description: '0 means free' })
  price: number;

  @Field(() => EventStatus, {
    description: 'DRAFT, PUBLISHED, CANCELLED or COMPLETED',
  })
  status: EventStatus;

  @Field(() => Int, { description: 'Confirmed registrations' })
  seatsTaken: number;

  @Field(() => Int, { description: 'capacity - seatsTaken' })
  seatsLeft: number;

  @Field({ description: 'true once the end time has passed' })
  isPast: boolean;

  @Field(() => Int, { description: 'Id of the category' })
  categoryId: number;

  @Field(() => Int, { description: 'Id of the venue' })
  venueId: number;

  @Field(() => Int, { description: 'Id of the organizer' })
  organizerId: number;

  @Field(() => CategoryType, { description: "The event's category" })
  category: CategoryType;

  @Field(() => VenueType, { description: 'Where the event takes place' })
  venue: VenueType;

  @Field(() => UserSummaryType, {
    description: 'The user who organizes the event',
  })
  organizer: UserSummaryType;

  @Field({ description: 'When it was created' })
  createdAt: Date;

  @Field({ description: 'When it was last changed' })
  updatedAt: Date;
}
