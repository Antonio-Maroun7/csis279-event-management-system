import { Field, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trim } from '../../common/transforms.js';

const CAPACITY_MESSAGE =
  'Max capacity must be a whole number between 1 and 100000';

/**
 * GraphQL input `VenueInput`, used by createVenue and updateVenue.
 * The limits match the database (column lengths, chk_venues_max_capacity_limit).
 */
@InputType('VenueInput', { description: 'The values of a venue' })
export class VenueDto {
  @Field({ description: 'Venue name (unique within its city)' })
  @Transform(trim)
  @IsString({ message: 'Name is required' })
  @IsNotEmpty({ message: 'Name is required' })
  @MaxLength(120, { message: 'Name must be at most 120 characters' })
  name: string;

  @Field({ description: 'Street address' })
  @Transform(trim)
  @IsString({ message: 'Address is required' })
  @IsNotEmpty({ message: 'Address is required' })
  @MaxLength(255, { message: 'Address must be at most 255 characters' })
  address: string;

  @Field({ description: 'City (e.g. Koura, Beirut)' })
  @Transform(trim)
  @IsString({ message: 'City is required' })
  @IsNotEmpty({ message: 'City is required' })
  @MaxLength(100, { message: 'City must be at most 100 characters' })
  city: string;

  @Field(() => Int, { description: 'Largest number of seats (1 to 100000)' })
  @IsInt({ message: CAPACITY_MESSAGE })
  @Min(1, { message: CAPACITY_MESSAGE })
  @Max(100000, { message: CAPACITY_MESSAGE })
  maxCapacity: number;
}
