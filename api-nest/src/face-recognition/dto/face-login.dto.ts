import { Field, InputType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { trim } from '../../common/transforms.js';
import { MAX_PHOTO_LENGTH, PHOTO_PATTERN } from './face-photo.dto.js';

/** GraphQL input `FaceLoginInput`: the email and the two photos of the liveness challenge. */
@InputType('FaceLoginInput', {
  description:
    'Sign in with face: the email of the account and two photos (looking at the camera, then the head turned as the challenge asked)',
})
export class FaceLoginDto {
  @Field({ description: 'Email address of the account (case ignored)' })
  @Transform(trim)
  @IsEmail({}, { message: 'Email is not valid' })
  @MaxLength(255, { message: 'Email is not valid' })
  email: string;

  @Field({
    description:
      'The token returned by faceLoginChallenge (valid 2 minutes, one use)',
  })
  @IsString({ message: 'The challenge is missing' })
  @MaxLength(2000, { message: 'The challenge is not valid' })
  challengeToken: string;

  @Field({
    description:
      'Photo 1, looking straight at the camera: JPEG / PNG / WebP as base64 or a data URL, at most 6,000,000 characters',
  })
  @IsString({ message: 'The photo must be text (base64)' })
  @MaxLength(MAX_PHOTO_LENGTH, { message: 'The photo is too large' })
  @Matches(PHOTO_PATTERN, {
    message: 'The photo must be a base64 JPEG, PNG or WebP image',
  })
  frontImage: string;

  @Field({
    description:
      'Photo 2, the head turned in the direction of the challenge (same format and limit)',
  })
  @IsString({ message: 'The photo must be text (base64)' })
  @MaxLength(MAX_PHOTO_LENGTH, { message: 'The photo is too large' })
  @Matches(PHOTO_PATTERN, {
    message: 'The photo must be a base64 JPEG, PNG or WebP image',
  })
  turnedImage: string;
}

/** GraphQL input `SetFaceLoginInput`: turn "sign in with face" on (with the password) or off. */
@InputType('SetFaceLoginInput', {
  description:
    'Turn "sign in with face" on (needs the current password) or off (no password needed)',
})
export class SetFaceLoginDto {
  @Field(() => Boolean, { description: 'true: on, false: off' })
  @IsBoolean({ message: 'enabled must be true or false' })
  enabled: boolean;

  @Field(() => String, {
    nullable: true,
    description: 'The current password: required to turn it on',
  })
  @IsOptional()
  @IsString({ message: 'Password must be text' })
  @MaxLength(200, { message: 'Password is too long' })
  password?: string | null;
}
