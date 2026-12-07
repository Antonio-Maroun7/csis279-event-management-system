import { UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
  Field,
  Int,
  Mutation,
  ObjectType,
  Resolver,
} from '@nestjs/graphql';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../auth/public.decorator.js';
import type { AuthPayload } from '../../auth/auth.service.js';
import { AuthPayloadType } from '../../auth/graphql/auth.types.js';
import type { AuthenticatedRequest } from '../../common/authenticated-request.js';
import {
  GqlThrottlerGuard,
  LOGIN_THROTTLE,
} from '../../common/gql-throttler.guard.js';
import { FaceLoginDto, SetFaceLoginDto } from '../dto/face-login.dto.js';
import {
  FaceLoginService,
  type FaceDirection,
  type FaceLoginChallenge,
} from '../face-login.service.js';
import type { FaceProfileRecord } from '../face-profiles.repository.js';
import { FaceProfileType } from './face-profile.type.js';

/** GraphQL type `FaceLoginChallenge`: the liveness challenge of a face sign-in. */
@ObjectType('FaceLoginChallenge', {
  description:
    'A liveness challenge: take a photo looking at the camera, then one with the head turned to `direction`; send both with `challengeToken` to loginWithFace',
})
export class FaceLoginChallengeType {
  @Field({
    description: 'Send it back to loginWithFace (valid 2 minutes, one use)',
  })
  challengeToken: string;

  @Field(() => String, {
    description:
      'LEFT or RIGHT: the direction the user turns their head to (their own left / right)',
  })
  direction: FaceDirection;

  @Field(() => Int, { description: 'Seconds before the challenge expires' })
  expiresInSeconds: number;
}

/**
 * "Sign in with face" (opt-in, 1:1 with the typed email, challenge liveness).
 * The two public mutations are rate limited per IP like login; the per-email
 * lockout (migration 016) applies on top.
 */
@Resolver()
export class FaceLoginResolver {
  /**
   * Creates the FaceLoginResolver; Nest provides the dependencies.
   * @param faceLoginService the FaceLoginService (injected by Nest)
   */
  constructor(private readonly faceLoginService: FaceLoginService) {}

  /**
   * @returns a new challenge (token + direction)
   */
  @Public()
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => FaceLoginChallengeType, {
    description:
      'Start a face sign-in: returns a one-use challenge (turn the head LEFT or RIGHT), valid 2 minutes',
  })
  faceLoginChallenge(): Promise<FaceLoginChallenge> {
    return this.faceLoginService.challenge();
  }

  /**
   * @param input the email, the challenge token and the two photos
   * @returns the same answer as login: a session, or the 2FA step
   */
  @Public()
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => AuthPayloadType, {
    description:
      'Sign in with face (must be turned on in Security). Same answer as login; every account-related failure says "Face sign-in failed. Try again or use your password."; a head turn that was not seen or an expired challenge has its own message (never account-related)',
  })
  loginWithFace(@Args('input') input: FaceLoginDto): Promise<AuthPayload> {
    return this.faceLoginService.login(input);
  }

  /**
   * @param input enabled, and the password when turning it on
   * @param request the HTTP request (AuthGuard set userId)
   * @returns the updated face profile
   */
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => FaceProfileType, {
    description:
      'Turn "sign in with face" on (needs the current password and an enrolled face) or off',
  })
  setFaceLogin(
    @Args('input') input: SetFaceLoginDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<FaceProfileRecord> {
    return this.faceLoginService.setFaceLogin(request.userId, input);
  }
}
