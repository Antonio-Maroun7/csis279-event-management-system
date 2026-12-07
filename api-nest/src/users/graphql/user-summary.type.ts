import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `UserSummary`: a user's public name, e.g. an event's organizer. */
@ObjectType('UserSummary', {
  description: "A user as other objects show it (e.g. an event's organizer)",
})
export class UserSummaryType {
  @Field(() => Int, { description: 'Unique id' })
  id: number;

  @Field({ description: 'First name' })
  firstName: string;

  @Field({ description: 'Last name' })
  lastName: string;
}
