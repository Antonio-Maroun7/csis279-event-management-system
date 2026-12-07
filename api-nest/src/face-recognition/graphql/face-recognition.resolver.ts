import { UseGuards } from '@nestjs/common';
import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedRequest } from '../../common/authenticated-request.js';
import {
  GqlThrottlerGuard,
  LOGIN_THROTTLE,
} from '../../common/gql-throttler.guard.js';
import { RequirePermissions } from '../../permissions/require-permissions.decorator.js';
import { CheckInByFaceDto, EnrollFaceDto } from '../dto/face-photo.dto.js';
import type { FaceProfileRecord } from '../face-profiles.repository.js';
import {
  FaceCheckInResult,
  FaceRecognitionService,
} from '../face-recognition.service.js';
import { FaceCheckInResultType, FaceProfileType } from './face-profile.type.js';

/**
 * Face-recognition check-in: the attendee's own face (any logged-in user) and
 * the camera at the door (events:create, own events only).
 */
@Resolver()
export class FaceRecognitionResolver {
  /**
   * Creates the FaceRecognitionResolver; Nest provides the dependencies.
   * @param faceRecognitionService the FaceRecognitionService (injected by Nest)
   */
  constructor(
    private readonly faceRecognitionService: FaceRecognitionService,
  ) {}

  /**
   * @param request the HTTP request (AuthGuard set userId)
   * @returns the user's face profile, or null when face check-in is off
   */
  @Query(() => FaceProfileType, {
    nullable: true,
    description: 'Face check-in of the logged-in user, or null when it is off',
  })
  myFaceProfile(
    @Context('req') request: AuthenticatedRequest,
  ): Promise<FaceProfileRecord | null> {
    return this.faceRecognitionService.findMine(request.userId);
  }

  /**
   * Rate limited (5 per minute): each call runs the face networks.
   * @param input the photo and consent: true
   * @param request the HTTP request
   * @returns the saved profile
   */
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => FaceProfileType, {
    description:
      'Turn face check-in on, or replace the photo. Needs consent: true and exactly one clear face. Only the embedding is stored',
  })
  enrollMyFace(
    @Args('input') input: EnrollFaceDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<FaceProfileRecord> {
    return this.faceRecognitionService.enroll(request.userId, input);
  }

  /**
   * @param request the HTTP request
   * @returns true
   */
  @Mutation(() => Boolean, {
    description: 'Turn face check-in off and delete the stored embedding',
  })
  deleteMyFace(
    @Context('req') request: AuthenticatedRequest,
  ): Promise<boolean> {
    return this.faceRecognitionService.remove(request.userId);
  }

  /**
   * @param input the event and the photo taken at its door
   * @param request the HTTP request
   * @returns "<Name> checked in", the registration and the similarity
   */
  @Mutation(() => FaceCheckInResultType, {
    description:
      'Check in the attendee whose face is in the photo (organizer of the event, or events:manage_any). NOT_FOUND: nobody matches; CONFLICT: lookalikes or already checked in; SERVICE_UNAVAILABLE: use the ticket code',
  })
  @RequirePermissions('events:create')
  checkInByFace(
    @Args('input') input: CheckInByFaceDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<FaceCheckInResult> {
    return this.faceRecognitionService.checkIn(request.userId, input);
  }
}
