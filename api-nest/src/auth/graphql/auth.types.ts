import { Field, ObjectType } from '@nestjs/graphql';
import { UserType } from '../../users/graphql/user.type.js';

/** GraphQL type `SessionUser`: the logged-in user, with their permission codes. */
@ObjectType('SessionUser', {
  description:
    'The logged-in user. The frontend uses `permissions` to hide what the user cannot do',
})
export class SessionUserType extends UserType {
  @Field(() => [String])
  permissions: string[];
}

/** GraphQL type `AuthPayload`: the answer of register and login. */
@ObjectType('AuthPayload')
export class AuthPayloadType {
  @Field(() => String, {
    nullable: true,
    description: 'Send it as "Authorization: Bearer <token>"',
  })
  token: string | null;

  @Field(() => SessionUserType, { nullable: true })
  user: SessionUserType | null;

  @Field({
    description:
      'True when the account has 2FA: send the code with twoFactorToken (step 4)',
  })
  requiresTwoFactor: boolean;

  @Field(() => String, {
    nullable: true,
    description: 'Short-lived token that only allows sending the 2FA code',
  })
  twoFactorToken: string | null;
}
