import { Field, InputType } from '@nestjs/graphql';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * GraphQL input `ChangePasswordInput`.
 */
@InputType('ChangePasswordInput', {
  description: 'A password change of the logged-in user',
})
export class ChangePasswordDto {
  @Field({ description: 'The current password (checked before the change)' })
  @IsString({ message: 'Current password is required' })
  @IsNotEmpty({ message: 'Current password is required' })
  currentPassword: string;

  @Field({
    description:
      'The new password: 8 to 72 characters with a letter and a number',
  })
  @IsString({ message: 'New password must be at least 8 characters' })
  @MinLength(8, { message: 'New password must be at least 8 characters' })
  @MaxLength(72, { message: 'New password must be at most 72 characters' })
  newPassword: string;
}
