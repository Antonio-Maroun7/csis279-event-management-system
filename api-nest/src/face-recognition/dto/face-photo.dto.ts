import { Field, InputType, Int } from '@nestjs/graphql';
import {
  Equals,
  IsBoolean,
  IsInt,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

/** The longest photo accepted (base64 characters), the same limit as the face service. */
export const MAX_PHOTO_LENGTH = 6_000_000;

/** base64, optionally with a data URL prefix (what canvas.toDataURL gives). */
export const PHOTO_PATTERN =
  /^(data:image\/(jpeg|png|webp);base64,)?[A-Za-z0-9+/]+={0,2}$/;

/**
 * GraphQL input `EnrollFaceInput`: the user's own photo, with their consent.
 * Only the embedding computed from it is kept, never the photo.
 */
@InputType('EnrollFaceInput', {
  description: 'A photo of the logged-in user, to turn face check-in on',
})
export class EnrollFaceDto {
  @Field({
    description:
      'The photo: JPEG / PNG / WebP as base64 or a data URL (data:image/jpeg;base64,...), at most 6,000,000 characters',
  })
  @IsString({ message: 'The photo must be text (base64)' })
  @MaxLength(MAX_PHOTO_LENGTH, { message: 'The photo is too large' })
  @Matches(PHOTO_PATTERN, {
    message: 'The photo must be a base64 JPEG, PNG or WebP image',
  })
  image: string;

  @Field(() => Boolean, {
    description:
      'Must be true: the user agrees that an embedding of their face is stored for check-in',
  })
  @IsBoolean({ message: 'Please agree to the use of your face for check-in' })
  @Equals(true, {
    message: 'Please agree to the use of your face for check-in',
  })
  consent: boolean;
}

/** GraphQL input `CheckInByFaceInput`: the photo taken at the door of an event. */
@InputType('CheckInByFaceInput', {
  description: 'A photo of an attendee taken at the door of an event',
})
export class CheckInByFaceDto {
  @Field(() => Int, { description: 'The event the attendee is entering' })
  @IsInt({ message: 'eventId must be an event id' })
  @Min(1, { message: 'eventId must be an event id' })
  eventId: number;

  @Field({
    description:
      'The photo: JPEG / PNG / WebP as base64 or a data URL, at most 6,000,000 characters',
  })
  @IsString({ message: 'The photo must be text (base64)' })
  @MaxLength(MAX_PHOTO_LENGTH, { message: 'The photo is too large' })
  @Matches(PHOTO_PATTERN, {
    message: 'The photo must be a base64 JPEG, PNG or WebP image',
  })
  image: string;
}
