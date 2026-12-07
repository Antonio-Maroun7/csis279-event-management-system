import { Field, InputType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { trim } from '../../common/transforms.js';

/**
 * GraphQL input `UserInput`: the profile fields, used by updateUser.
 * The lengths match the columns of the users table.
 */
@InputType('UserInput', {
  description: 'The values of a user changed by an administrator',
})
export class UserDto {
  @Field({ description: 'First name' })
  @Transform(trim)
  @IsString({ message: 'First name is required' })
  @IsNotEmpty({ message: 'First name is required' })
  @MaxLength(60, { message: 'First name must be at most 60 characters' })
  firstName: string;

  @Field({ description: 'Last name' })
  @Transform(trim)
  @IsString({ message: 'Last name is required' })
  @IsNotEmpty({ message: 'Last name is required' })
  @MaxLength(60, { message: 'Last name must be at most 60 characters' })
  lastName: string;

  @Field({ description: 'Email address (unique, case ignored)' })
  @Transform(trim)
  @IsString({ message: 'Email is required' })
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Invalid email' })
  @MaxLength(255, { message: 'Email must be at most 255 characters' })
  email: string;
}
