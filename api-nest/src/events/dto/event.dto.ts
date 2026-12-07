import { Field, Float, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsDate,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { toCents, trim, trimToNull } from '../../common/transforms.js';

const CAPACITY_MESSAGE = 'Capacity must be a whole number between 1 and 100000';
const PRICE_MESSAGE = 'Price must be a number between 0 and 100000';

/**
 * GraphQL input `EventInput`, used by updateEvent (and createEvent through CreateEventDto).
 * The limits match the database (title varchar(120), chk_events_limits).
 * Rules that need other rows (venue capacity, double booking, hidden category,
 * start in the future) are checked by the database trigger.
 */
@InputType('EventInput', { description: 'The values of an event' })
export class EventDto {
  @Field({ description: 'Event title (at most 120 characters)' })
  @Transform(trim)
  @IsString({ message: 'Event title is required' })
  @IsNotEmpty({ message: 'Event title is required' })
  @MaxLength(120, { message: 'Event title must be at most 120 characters' })
  title: string;

  @Field(() => String, {
    description:
      'What attendees will see and learn (optional, at most 5000 characters)',
    nullable: true,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'Description must be text' })
  @MaxLength(5000, { message: 'Description must be at most 5000 characters' })
  description?: string | null;

  @Field(() => Int, { description: 'Id of the category' })
  @IsInt({ message: 'Category is required' })
  @Min(1, { message: 'Category is required' })
  categoryId: number;

  @Field(() => Int, { description: 'Id of the venue' })
  @IsInt({ message: 'Venue is required' })
  @Min(1, { message: 'Venue is required' })
  venueId: number;

  @Field({ description: 'ISO date and time, e.g. "2026-12-20T18:00:00+02:00"' })
  @IsDate({ message: 'Start time must be a valid date and time' })
  startTime: Date;

  @Field({ description: 'Must be after startTime' })
  @IsDate({ message: 'End time must be a valid date and time' })
  endTime: Date;

  @Field(() => Int, {
    description: "Number of seats (at most the venue's capacity)",
  })
  @IsInt({ message: CAPACITY_MESSAGE })
  @Min(1, { message: CAPACITY_MESSAGE })
  @Max(100000, { message: CAPACITY_MESSAGE })
  capacity: number;

  @Field(() => Float, {
    description: 'Ticket price, 0 for free (rounded to cents)',
  })
  @Transform(toCents)
  @IsNumber({}, { message: PRICE_MESSAGE })
  @Min(0, { message: PRICE_MESSAGE })
  @Max(100000, { message: PRICE_MESSAGE })
  price: number;
}
