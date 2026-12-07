import { Field, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trimToNull } from '../../common/transforms.js';

/**
 * GraphQL input `AttendeeFilterInput` for the attendee list of an event.
 */
@InputType('AttendeeFilterInput', {
  description: 'Filters of the attendee list',
})
export class AttendeeFilterDto {
  @Field(() => String, {
    nullable: true,
    description: 'Part of the name, email or ticket code, ignoring case',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'Search must be text' })
  @MaxLength(100, { message: 'Search must be at most 100 characters' })
  search?: string | null;

  // explicit type: "boolean | null" can't be guessed by GraphQL (UndefinedTypeError)
  @Field(() => Boolean, {
    nullable: true,
    description: 'true: only checked in, false: only not yet, empty: everybody',
  })
  @IsOptional()
  @IsBoolean({ message: 'checkedIn must be true or false' })
  checkedIn?: boolean | null;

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
    description: 'Attendees per page, 1 to 50 (default 10)',
  })
  @IsOptional()
  @IsInt({ message: 'Limit must be between 1 and 50' })
  @Min(1, { message: 'Limit must be between 1 and 50' })
  @Max(50, { message: 'Limit must be between 1 and 50' })
  limit?: number | null;
}
