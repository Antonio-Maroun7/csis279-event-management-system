import { Field, InputType } from '@nestjs/graphql';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * GraphQL input `ChangePasswordInput`.
 */
@InputType('ChangePasswordInput')
export class ChangePasswordDto {
  @Field()
  @IsString({ message: 'Current password is required' })
  @IsNotEmpty({ message: 'Current password is required' })
  currentPassword: string;

  @Field()
  @IsString({ message: 'New password must be at least 8 characters' })
  @MinLength(8, { message: 'New password must be at least 8 characters' })
  @MaxLength(72, { message: 'New password must be at most 72 characters' })
  newPassword: string;
}
