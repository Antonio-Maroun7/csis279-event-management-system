import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `UserSummary`: a user's public name, e.g. an event's organizer. */
@ObjectType('UserSummary')
export class UserSummaryType {
  @Field(() => Int)
  id: number;

  @Field()
  firstName: string;

  @Field()
  lastName: string;
}
