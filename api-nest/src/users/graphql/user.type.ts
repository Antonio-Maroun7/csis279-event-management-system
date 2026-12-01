import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `RoleSummary`: a role as shown on a user. */
@ObjectType('RoleSummary')
export class RoleSummaryType {
  @Field(() => Int)
  id: number;

  @Field()
  name: string;
}

/** GraphQL type `User`. There is no password field, so it can never be sent. */
@ObjectType('User', {
  description: 'An account (attendee, organizer or admin)',
})
export class UserType {
  @Field(() => Int)
  id: number;

  @Field()
  firstName: string;

  @Field()
  lastName: string;

  @Field()
  email: string;

  @Field({ description: 'Whether login asks for a 2FA code' })
  twoFactorEnabled: boolean;

  @Field()
  createdAt: Date;

  @Field()
  updatedAt: Date;

  @Field(() => [RoleSummaryType])
  roles: RoleSummaryType[];
}
