import { Field, InputType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches } from 'class-validator';
import { trim } from '../../common/transforms.js';

/** 6 digits from the authenticator app. */
const TOTP_CODE = /^\d{6}$/;
/** 6 digits, or a backup code like K7QF-M2XA (dash optional, any letter case). */
const TOTP_OR_BACKUP_CODE = /^(\d{6}|[A-Za-z0-9]{4}-?[A-Za-z0-9]{4})$/;

/**
 * GraphQL input `TwoFactorCodeInput`: only an authenticator code.
 * Used by enableTwoFactor and regenerateBackupCodes.
 */
@InputType('TwoFactorCodeInput', {
  description: 'A 6-digit code from the authenticator app',
})
export class TwoFactorCodeDto {
  @Field({ description: 'The 6-digit code shown in the authenticator app' })
  @Transform(trim)
  @IsString({ message: 'Code is required' })
  @Matches(TOTP_CODE, { message: 'Code must be exactly 6 digits' })
  code: string;
}

/**
 * GraphQL input `TwoFactorCodeOrBackupInput`: an authenticator code or a backup code.
 * Used by disableTwoFactor.
 */
@InputType('TwoFactorCodeOrBackupInput', {
  description: 'A 6-digit code, or one of the backup codes',
})
export class TwoFactorCodeOrBackupDto {
  @Field({
    description:
      'The 6-digit code, or one of the backup codes (e.g. K7QF-M2XA)',
  })
  @Transform(trim)
  @IsString({ message: 'Code is required' })
  @Matches(TOTP_OR_BACKUP_CODE, {
    message: 'Enter the 6-digit code or a backup code',
  })
  code: string;
}

/**
 * GraphQL input `VerifyTwoFactorLoginInput`: second step of the login.
 */
@InputType('VerifyTwoFactorLoginInput', {
  description: 'Step 2 of a 2FA login',
})
export class VerifyTwoFactorLoginDto extends TwoFactorCodeOrBackupDto {
  @Field({ description: 'The twoFactorToken returned by login' })
  @IsString({ message: 'twoFactorToken is required' })
  @IsNotEmpty({ message: 'twoFactorToken is required' })
  twoFactorToken: string;
}
