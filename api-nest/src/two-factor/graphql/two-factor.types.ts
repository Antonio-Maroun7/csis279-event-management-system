import { Field, Int, ObjectType } from '@nestjs/graphql';
import { UserType } from '../../users/graphql/user.type.js';

/** GraphQL type `TwoFactorStatus`. */
@ObjectType('TwoFactorStatus', {
  description: 'Whether 2FA is on, and how many backup codes are left',
})
export class TwoFactorStatusType {
  @Field({ description: 'Whether login asks for a code' })
  enabled: boolean;

  @Field(() => Int, {
    description: 'Backup codes not used yet (0 when 2FA is off)',
  })
  backupCodesLeft: number;
}

/** GraphQL type `TwoFactorSetup`: what the user needs to add the account to the app. */
@ObjectType('TwoFactorSetup', {
  description: 'Step 1 of the 2FA setup: the secret and its QR code',
})
export class TwoFactorSetupType {
  @Field({
    description: 'The secret in base32, for typing into the app by hand',
  })
  secret: string;

  @Field({ description: 'otpauth:// URL, the content of the QR code' })
  otpauthUrl: string;

  @Field({
    description: 'The QR code as an image: "data:image/png;base64,..."',
  })
  qrCode: string;
}

/** GraphQL type `TwoFactorEnabled`: the answer of enableTwoFactor. */
@ObjectType('TwoFactorEnabled', {
  description:
    'The answer of enableTwoFactor: the user and the backup codes (shown once)',
})
export class TwoFactorEnabledType {
  @Field(() => UserType, { description: 'The user, with 2FA now on' })
  user: UserType;

  @Field(() => [String], {
    description: 'Shown only once: the user must save them',
  })
  backupCodes: string[];
}
