import { Field, InputType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { trimToNull } from '../../common/transforms.js';

/**
 * GraphQL input `VenueFilterInput`. Every field is optional.
 */
@InputType('VenueFilterInput', { description: 'Filters of the venue list' })
export class VenueFilterDto {
  @Field(() => String, {
    nullable: true,
    description: 'Part of the name, address or city, ignoring case',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'Search must be text' })
  @MaxLength(100, { message: 'Search must be at most 100 characters' })
  search?: string | null;

  @Field(() => String, {
    nullable: true,
    description: 'Exact city, ignoring case',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'City must be text' })
  @MaxLength(100, { message: 'City must be at most 100 characters' })
  city?: string | null;
}
