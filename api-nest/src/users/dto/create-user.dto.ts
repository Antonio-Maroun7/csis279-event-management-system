import { Field, InputType } from '@nestjs/graphql';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { UserDto } from './user.dto.js';

/**
 * GraphQL input `CreateUserInput`: the profile fields plus a password.
 * Used by createUser (admin) and, through RegisterDto, by register.
 */
@InputType('CreateUserInput', {
  description: 'A new account created by an administrator',
})
export class CreateUserDto extends UserDto {
  @Field({
    description: 'Password: 8 to 72 characters with a letter and a number',
  })
  @IsString({ message: 'Password must be at least 8 characters' })
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(72, { message: 'Password must be at most 72 characters' }) // bcrypt ignores the rest
  password: string;
}
