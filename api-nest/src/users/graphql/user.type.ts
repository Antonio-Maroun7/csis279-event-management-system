import { Field, Int, ObjectType } from '@nestjs/graphql';

/** GraphQL type `RoleSummary`: a role as shown on a user. */
@ObjectType('RoleSummary', {
  description: "A role as it appears in a user's role list",
})
export class RoleSummaryType {
  @Field(() => Int, { description: 'Unique id' })
  id: number;

  @Field({ description: 'Role name' })
  name: string;
}

/** GraphQL type `User`. There is no password field, so it can never be sent. */
@ObjectType('User', {
  description: 'An account (attendee, organizer or admin)',
})
export class UserType {
  @Field(() => Int, { description: 'Unique id' })
  id: number;

  @Field({ description: 'First name' })
  firstName: string;

  @Field({ description: 'Last name' })
  lastName: string;

  @Field({ description: 'Email address (unique, case ignored)' })
  email: string;

  @Field({ description: 'Whether login asks for a 2FA code' })
  twoFactorEnabled: boolean;

  @Field({ description: 'When it was created' })
  createdAt: Date;

  @Field({ description: 'When it was last changed' })
  updatedAt: Date;

  @Field(() => [RoleSummaryType], { description: "The user's roles" })
  roles: RoleSummaryType[];
}
