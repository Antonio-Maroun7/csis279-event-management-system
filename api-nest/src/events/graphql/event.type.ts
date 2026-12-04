import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { CategoryType } from '../../categories/graphql/category.type.js';
import { UserSummaryType } from '../../users/graphql/user-summary.type.js';
import { VenueType } from '../../venues/graphql/venue.type.js';
import { EventStatus } from '../event-status.enum.js';

/**
 * GraphQL type `Event`. category, venue and organizer are resolved by
 * EventsResolver with DataLoaders, only when the query asks for them.
 */
@ObjectType('Event')
export class EventType {
  @Field(() => Int)
  id: number;

  @Field()
  title: string;

  @Field(() => String, { nullable: true })
  description: string | null;

  @Field()
  startTime: Date;

  @Field()
  endTime: Date;

  @Field(() => Int)
  capacity: number;

  @Field(() => Float, { description: '0 means free' })
  price: number;

  @Field(() => EventStatus)
  status: EventStatus;

  @Field(() => Int, { description: 'Confirmed registrations' })
  seatsTaken: number;

  @Field(() => Int, { description: 'capacity - seatsTaken' })
  seatsLeft: number;

  @Field({ description: 'true once the end time has passed' })
  isPast: boolean;

  @Field(() => Int)
  categoryId: number;

  @Field(() => Int)
  venueId: number;

  @Field(() => Int)
  organizerId: number;

  @Field(() => CategoryType)
  category: CategoryType;

  @Field(() => VenueType)
  venue: VenueType;

  @Field(() => UserSummaryType)
  organizer: UserSummaryType;

  @Field()
  createdAt: Date;

  @Field()
  updatedAt: Date;
}
