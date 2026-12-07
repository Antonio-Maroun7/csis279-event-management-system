import { Field, Int, ObjectType } from '@nestjs/graphql';
import { EventType } from './event.type.js';

/** GraphQL type `EventPage`: one page of events. */
@ObjectType('EventPage', { description: 'One page of events' })
export class EventPageType {
  @Field(() => [EventType], { description: 'The rows of this page' })
  items: EventType[];

  @Field(() => Int, { description: 'Events matching the filter, on all pages' })
  total: number;

  @Field(() => Int, { description: "This page's number (the first is 1)" })
  page: number;

  @Field(() => Int, { description: 'Rows per page' })
  limit: number;

  @Field(() => Int, { description: 'At least 1, even when nothing matches' })
  totalPages: number;
}

/** GraphQL type `EventCounts`: the numbers at the top of the organizer page. */
@ObjectType('EventCounts', {
  description: "How many of the organizer's events are in each status",
})
export class EventCountsType {
  @Field(() => Int, { description: "All the organizer's events" })
  total: number;

  @Field(() => Int, { description: 'Draft events (not public yet)' })
  draft: number;

  @Field(() => Int, { description: 'Published events' })
  published: number;

  @Field(() => Int, { description: 'Cancelled events' })
  cancelled: number;

  @Field(() => Int, { description: 'Events that are over' })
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
@ObjectType('ManagedEventPage', {
  description: "One page of the organizer's events, with the counts per status",
})
export class ManagedEventPageType extends EventPageType {
  @Field(() => EventCountsType, {
    description: 'Counted over every page, ignoring the filter',
  })
  counts: EventCountsType;
}
