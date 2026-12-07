import { Field, InputType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';
import { trim } from '../../common/transforms.js';

/**
 * GraphQL input `LoginInput`.
 */
@InputType('LoginInput', { description: 'Email and password' })
export class LoginDto {
  @Field({ description: 'Email address of the account (case ignored)' })
  @Transform(trim)
  @IsString({ message: 'Email is required' })
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @Field({ description: "The account's password" })
  @IsString({ message: 'Password is required' })
  @IsNotEmpty({ message: 'Password is required' })
  password: string;
}
