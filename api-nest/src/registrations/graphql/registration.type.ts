import { Field, Int, ObjectType } from '@nestjs/graphql';
import { EventType } from '../../events/graphql/event.type.js';
import { RegistrationStatus } from '../registration-status.enum.js';

/** GraphQL type `Ticket`: created by the database with each registration. */
@ObjectType('Ticket')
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
@ObjectType('Registration')
export class RegistrationType {
  @Field(() => Int)
  id: number;

  @Field(() => Int)
  eventId: number;

  @Field(() => Int)
  userId: number;

  @Field(() => RegistrationStatus)
  status: RegistrationStatus;

  @Field()
  registeredAt: Date;

  @Field(() => Date, { nullable: true })
  cancelledAt: Date | null;

  @Field(() => TicketType)
  ticket: TicketType;

  @Field(() => EventType)
  event: EventType;
}

/** GraphQL type `Attendee`: a registration with who made it (attendee list, check-in). */
@ObjectType('Attendee')
export class AttendeeType extends RegistrationType {
  @Field()
  firstName: string;

  @Field()
  lastName: string;

  @Field()
  email: string;
}
