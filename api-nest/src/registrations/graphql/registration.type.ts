import { Field, Int, ObjectType } from '@nestjs/graphql';
import { EventType } from '../../events/graphql/event.type.js';
import { RegistrationStatus } from '../registration-status.enum.js';

/** GraphQL type `Ticket`: created by the database with each registration. */
@ObjectType('Ticket', {
  description:
    'The ticket of a registration: its code (shown as a QR code) and when it was checked in',
})
export class TicketType {
  @Field({ description: 'e.g. EVT-X8K2P9T, shown at the door' })
  code: string;

  @Field(() => Date, {
    nullable: true,
    description: 'Set by the database at check-in',
  })
  checkedInAt: Date | null;
}

/**
 * GraphQL type `Registration`. event is resolved by RegistrationsResolver
 * with a DataLoader, only when the query asks for it.
 */
@ObjectType('Registration', {
  description: 'A seat taken by a user at an event, with its ticket',
})
export class RegistrationType {
  @Field(() => Int, { description: 'Unique id' })
  id: number;

  @Field(() => Int, { description: 'Id of the event' })
  eventId: number;

  @Field(() => Int, { description: 'Id of the user' })
  userId: number;

  @Field(() => RegistrationStatus, { description: 'CONFIRMED or CANCELLED' })
  status: RegistrationStatus;

  @Field({ description: 'When the registration was made' })
  registeredAt: Date;

  @Field(() => Date, {
    description: 'When the registration was cancelled; null while confirmed',
    nullable: true,
  })
  cancelledAt: Date | null;

  @Field(() => TicketType, {
    description: 'The ticket of this registration (code and check-in time)',
  })
  ticket: TicketType;

  @Field(() => EventType, { description: 'The event' })
  event: EventType;
}

/** GraphQL type `Attendee`: a registration with who made it (attendee list, check-in). */
@ObjectType('Attendee', {
  description:
    "A registration as the organizer's attendee list shows it: the attendee, the status and the ticket",
})
export class AttendeeType extends RegistrationType {
  @Field({ description: 'First name' })
  firstName: string;

  @Field({ description: 'Last name' })
  lastName: string;

  @Field({ description: 'Email address (unique, case ignored)' })
  email: string;
}
