import { Field, Float, ObjectType } from '@nestjs/graphql';
import { CheckInResultType } from '../../registrations/graphql/registration-page.types.js';

/** GraphQL type `FaceProfile`: face check-in is on for the user (the embedding is never sent). */
@ObjectType('FaceProfile', {
  description:
    'Face check-in of the logged-in user. Only an embedding (512 numbers) is stored, never the photo',
})
export class FaceProfileType {
  @Field({
    description:
      'The model that computed the embedding (inceptionresnetv1-vggface2)',
  })
  model: string;

  @Field({ description: 'When the user agreed to the use of their face' })
  consentedAt: Date;

  @Field({ description: 'When face check-in was first turned on' })
  createdAt: Date;

  @Field({ description: 'When the photo was last replaced' })
  updatedAt: Date;

  @Field(() => Boolean, {
    description:
      '"Sign in with face" is on (turned on with the password; turned off again when the face is replaced)',
  })
  faceLoginEnabled: boolean;

  @Field(() => Date, {
    nullable: true,
    description: 'When "sign in with face" was turned on; null when it is off',
  })
  faceLoginEnabledAt: Date | null;
}

/** GraphQL type `FaceCheckInResult`: a check-in by face, with how similar the face was. */
@ObjectType('FaceCheckInResult', {
  description: 'A successful check-in by face',
})
export class FaceCheckInResultType extends CheckInResultType {
  @Field(() => Float, {
    description:
      'How similar the face is to the enrolled one, 0-100: (1 - cosine distance) × 100',
  })
  similarity: number;
}
