import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { AttendeeType, RegistrationType } from './registration.type.js';

/** GraphQL type `MyRegistrationCounts`: the number in each tab of "My tickets". */
@ObjectType('MyRegistrationCounts')
export class MyRegistrationCountsType {
  @Field(() => Int)
  upcoming: number;

  @Field(() => Int)
  past: number;

  @Field(() => Int)
  cancelled: number;
}

/** GraphQL type `MyRegistrationPage`: one page of a tab of "My tickets". */
@ObjectType('MyRegistrationPage')
export class MyRegistrationPageType {
  @Field(() => [RegistrationType])
  items: RegistrationType[];

  @Field(() => Int, { description: 'Registrations in this tab, on all pages' })
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  limit: number;

  @Field(() => Int, { description: 'At least 1, even when nothing matches' })
  totalPages: number;

  @Field(() => MyRegistrationCountsType)
  counts: MyRegistrationCountsType;
}

/** GraphQL type `AttendeeStats`: the numbers at the top of the attendee list. */
@ObjectType('AttendeeStats')
export class AttendeeStatsType {
  @Field(() => Int, { description: 'Confirmed registrations' })
  registered: number;

  @Field(() => Int, { description: "The event's capacity" })
  capacity: number;

  @Field(() => Int)
  checkedIn: number;

  @Field(() => Float, { description: 'checkedIn / registered, in percent' })
  checkInRate: number;
}

/** GraphQL type `AttendeePage`: one page of an event's attendees. */
@ObjectType('AttendeePage')
export class AttendeePageType {
  @Field(() => [AttendeeType])
  items: AttendeeType[];

  @Field(() => Int, { description: 'Attendees matching the filter' })
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  limit: number;

  @Field(() => Int, { description: 'At least 1, even when nothing matches' })
  totalPages: number;

  @Field(() => AttendeeStatsType, { description: 'Ignoring the filter' })
  stats: AttendeeStatsType;
}

/** GraphQL type `CheckInResult`: what the door scanner shows. */
@ObjectType('CheckInResult')
export class CheckInResultType {
  @Field({ description: 'e.g. "Sara Haddad checked in"' })
  message: string;

  @Field(() => AttendeeType)
  registration: AttendeeType;
}
