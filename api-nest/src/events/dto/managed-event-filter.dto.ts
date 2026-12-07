import { Field, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trimToNull } from '../../common/transforms.js';
import { EventStatus } from '../event-status.enum.js';

/**
 * GraphQL input `ManagedEventFilterInput` for the organizer / admin events page.
 */
@InputType('ManagedEventFilterInput', {
  description: "Filters of the organizer's event list",
})
export class ManagedEventFilterDto {
  @Field(() => EventStatus, {
    description: 'Only the events in this status',
    nullable: true,
  })
  @IsOptional()
  @IsEnum(EventStatus, { message: 'Unknown status' })
  status?: EventStatus | null;

  @Field(() => String, {
    nullable: true,
    description: 'Part of the title, ignoring case',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'Search must be text' })
  @MaxLength(100, { message: 'Search must be at most 100 characters' })
  search?: string | null;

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
    description: 'Events per page, 1 to 50 (default 10)',
  })
  @IsOptional()
  @IsInt({ message: 'Limit must be between 1 and 50' })
  @Min(1, { message: 'Limit must be between 1 and 50' })
  @Max(50, { message: 'Limit must be between 1 and 50' })
  limit?: number | null;
}
