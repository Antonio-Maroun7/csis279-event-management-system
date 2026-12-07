import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { AttendeeType, RegistrationType } from './registration.type.js';

/** GraphQL type `MyRegistrationCounts`: the number in each tab of "My tickets". */
@ObjectType('MyRegistrationCounts', {
  description: "How many of the user's registrations are in each tab",
})
export class MyRegistrationCountsType {
  @Field(() => Int, {
    description: 'Confirmed registrations of events that are not over yet',
  })
  upcoming: number;

  @Field(() => Int, { description: 'Registrations of events that are over' })
  past: number;

  @Field(() => Int, {
    description:
      'Cancelled registrations, and registrations of cancelled events',
  })
  cancelled: number;
}

/** GraphQL type `MyRegistrationPage`: one page of a tab of "My tickets". */
@ObjectType('MyRegistrationPage', {
  description: "One page of the user's registrations, with the counts per tab",
})
export class MyRegistrationPageType {
  @Field(() => [RegistrationType], { description: 'The rows of this page' })
  items: RegistrationType[];

  @Field(() => Int, { description: 'Registrations in this tab, on all pages' })
  total: number;

  @Field(() => Int, { description: "This page's number (the first is 1)" })
  page: number;

  @Field(() => Int, { description: 'Rows per page' })
  limit: number;

  @Field(() => Int, { description: 'At least 1, even when nothing matches' })
  totalPages: number;

  @Field(() => MyRegistrationCountsType, {
    description: 'How many registrations are in each tab',
  })
  counts: MyRegistrationCountsType;
}

/** GraphQL type `AttendeeStats`: the numbers at the top of the attendee list. */
@ObjectType('AttendeeStats', {
  description: 'The check-in numbers of an event',
})
export class AttendeeStatsType {
  @Field(() => Int, { description: 'Confirmed registrations' })
  registered: number;

  @Field(() => Int, { description: "The event's capacity" })
  capacity: number;

  @Field(() => Int, { description: 'Tickets already checked in' })
  checkedIn: number;

  @Field(() => Float, { description: 'checkedIn / registered, in percent' })
  checkInRate: number;
}

/** GraphQL type `AttendeePage`: one page of an event's attendees. */
@ObjectType('AttendeePage', {
  description: "One page of an event's attendees, with the check-in numbers",
})
export class AttendeePageType {
  @Field(() => [AttendeeType], { description: 'The rows of this page' })
  items: AttendeeType[];

  @Field(() => Int, { description: 'Attendees matching the filter' })
  total: number;

  @Field(() => Int, { description: "This page's number (the first is 1)" })
  page: number;

  @Field(() => Int, { description: 'Rows per page' })
  limit: number;

  @Field(() => Int, { description: 'At least 1, even when nothing matches' })
  totalPages: number;

  @Field(() => AttendeeStatsType, { description: 'Ignoring the filter' })
  stats: AttendeeStatsType;
}

/** GraphQL type `CheckInResult`: what the door scanner shows. */
@ObjectType('CheckInResult', {
  description: 'What the door shows after a successful check-in',
})
export class CheckInResultType {
  @Field({ description: 'e.g. "Sara Haddad checked in"' })
  message: string;

  @Field(() => AttendeeType, {
    description:
      'The registration that was checked in, with its attendee and ticket',
  })
  registration: AttendeeType;
}
