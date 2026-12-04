import { Field, Int, ObjectType } from '@nestjs/graphql';
import { EventType } from './event.type.js';

/** GraphQL type `EventPage`: one page of events. */
@ObjectType('EventPage')
export class EventPageType {
  @Field(() => [EventType])
  items: EventType[];

  @Field(() => Int, { description: 'Events matching the filter, on all pages' })
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  limit: number;

  @Field(() => Int, { description: 'At least 1, even when nothing matches' })
  totalPages: number;
}

/** GraphQL type `EventCounts`: the numbers at the top of the organizer page. */
@ObjectType('EventCounts')
export class EventCountsType {
  @Field(() => Int)
  total: number;

  @Field(() => Int)
  draft: number;

  @Field(() => Int)
  published: number;

  @Field(() => Int)
  cancelled: number;

  @Field(() => Int)
  completed: number;

  @Field(() => Int, {
    description: 'Published events that have not started yet',
  })
  upcoming: number;

  @Field(() => Date, {
    nullable: true,
    description: 'Start of the next upcoming event',
  })
  nextStartTime: Date | null;
}

/** GraphQL type `ManagedEventPage`: one page of the organizer / admin list, plus the counts. */
@ObjectType('ManagedEventPage')
export class ManagedEventPageType extends EventPageType {
  @Field(() => EventCountsType, {
    description: 'Counted over every page, ignoring the filter',
  })
  counts: EventCountsType;
}
