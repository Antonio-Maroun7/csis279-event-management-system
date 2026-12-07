import { Field, Int, ObjectType } from '@nestjs/graphql';
import { EventStatus } from '../event-status.enum.js';

/** GraphQL type `EventSeats`: the live seat numbers of one event. */
@ObjectType('EventSeats', {
  description:
    'The seat numbers of an event, pushed live when a registration or the event changes',
})
export class EventSeatsType {
  @Field(() => Int, { description: 'The event' })
  eventId: number;

  @Field(() => Int, { description: 'Confirmed registrations' })
  seatsTaken: number;

  @Field(() => Int, {
    description: 'Capacity minus seatsTaken (never below 0)',
  })
  seatsLeft: number;

  @Field(() => EventStatus, {
    description: 'The status now (e.g. CANCELLED when the event was cancelled)',
  })
  status: EventStatus;
}
