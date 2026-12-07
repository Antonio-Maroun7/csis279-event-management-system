import { Field, InputType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { trim, trimToNull } from '../../common/transforms.js';

const PERMISSIONS_MESSAGE = 'Permissions must be a list of permission codes';

/**
 * GraphQL input `RoleInput`, used by createRole and updateRole.
 */
@InputType('RoleInput', { description: 'The values of a role' })
export class RoleDto {
  @Field({ description: 'Role name (unique, case ignored)' })
  @Transform(trim)
  @IsString({ message: 'Name is required' })
  @IsNotEmpty({ message: 'Name is required' })
  @MaxLength(50, { message: 'Name must be at most 50 characters' })
  name: string;

  @Field(() => String, { description: 'What the role is for', nullable: true })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'Description must be text' })
  description?: string | null;

  @Field({
    nullable: true,
    description: 'Give this role to new accounts (defaults to false)',
  })
  @IsOptional()
  @IsBoolean({ message: 'isDefault must be true or false' })
  isDefault?: boolean;

  // whether each code exists is checked against the database by the service
  @Field(() => [String], {
    description: 'Permission codes, e.g. ["users:read"]',
  })
  @Transform(({ value }) =>
    Array.isArray(value) ? [...new Set(value)] : value,
  )
  @IsArray({ message: PERMISSIONS_MESSAGE })
  @IsString({ each: true, message: PERMISSIONS_MESSAGE })
  permissions: string[];
}
