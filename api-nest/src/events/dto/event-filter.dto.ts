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
 * GraphQL input `EventFilterInput` for the public events page. Every field is optional.
 */
@InputType('EventFilterInput', {
  description: 'Filters of the public event list',
})
export class EventFilterDto {
  @Field(() => String, {
    nullable: true,
    description: 'Part of the title, description or venue name, ignoring case',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'Search must be text' })
  @MaxLength(100, { message: 'Search must be at most 100 characters' })
  search?: string | null;

  @Field(() => Int, {
    description: 'Only the events of this category',
    nullable: true,
  })
  @IsOptional()
  @IsInt({ message: 'categoryId must be a category id' })
  @Min(1, { message: 'categoryId must be a category id' })
  categoryId?: number | null;

  @Field(() => String, {
    nullable: true,
    description: "The venue's city, ignoring case",
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'City must be text' })
  @MaxLength(100, { message: 'City must be at most 100 characters' })
  city?: string | null;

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
    description: 'Events per page, 1 to 50 (default 9)',
  })
  @IsOptional()
  @IsInt({ message: 'Limit must be between 1 and 50' })
  @Min(1, { message: 'Limit must be between 1 and 50' })
  @Max(50, { message: 'Limit must be between 1 and 50' })
  limit?: number | null;
}
