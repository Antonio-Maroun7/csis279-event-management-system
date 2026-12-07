import { Field, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trimToNull } from '../../common/transforms.js';

/**
 * GraphQL input `UserFilterInput` for the admin users list. Every field is optional.
 */
@InputType('UserFilterInput', { description: 'Filters of the user list' })
export class UserFilterDto {
  @Field(() => String, {
    nullable: true,
    description:
      'Matches first name, last name, full name or email (ignoring case)',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'Search must be text' })
  @MaxLength(100, { message: 'Search must be at most 100 characters' })
  search?: string | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Only users who have this role',
  })
  @IsOptional()
  @IsInt({ message: 'roleId must be a role id' })
  @Min(1, { message: 'roleId must be a role id' })
  roleId?: number | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Page number, from 1 (default 1)',
  })
  @IsOptional()
  @IsInt({ message: 'Page must be a whole number' })
  @Min(1, { message: 'Page must be 1 or more' })
  page?: number | null;

  @Field(() => Int, {
    nullable: true,
    description: 'Users per page, 1 to 100 (default 10)',
  })
  @IsOptional()
  @IsInt({ message: 'Limit must be between 1 and 100' })
  @Min(1, { message: 'Limit must be between 1 and 100' })
  @Max(100, { message: 'Limit must be between 1 and 100' })
  limit?: number | null;
}
