import { UseGuards } from '@nestjs/common';
import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import { Throttle } from '@nestjs/throttler';
import { AuthPayload } from '../../auth/auth.service.js';
import { AuthPayloadType } from '../../auth/graphql/auth.types.js';
import type { AuthenticatedRequest } from '../../common/authenticated-request.js';
import {
  GqlThrottlerGuard,
  LOGIN_THROTTLE,
} from '../../common/gql-throttler.guard.js';
import { UserType } from '../../users/graphql/user.type.js';
import { UserRecord } from '../../users/users.repository.js';
import { ChangePasswordDto } from '../dto/change-password.dto.js';
import { ProfileDto } from '../dto/profile.dto.js';
import { ProfileService } from '../profile.service.js';

/**
 * GraphQL operations on the logged-in user's own account.
 * (Reading it is `me`, in the auth module.)
 */
@Resolver()
export class ProfileResolver {
  /**
   * Creates the ProfileResolver; Nest provides the dependencies.
   * @param profileService the ProfileService (injected by Nest)
   */
  constructor(private readonly profileService: ProfileService) {}

  /**
   * @param input first and last name
   * @param request the HTTP request (AuthGuard set userId)
   * @returns the updated user
   */
  @Mutation(() => UserType, {
    description: "Change the logged-in user's first and last name",
  })
  updateMyProfile(
    @Args('input') input: ProfileDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<UserRecord> {
    return this.profileService.updateProfile(request.userId, input);
  }

  /**
   * Rate limited like login, because it checks a password.
   * @param input current and new password
   * @param request the HTTP request (AuthGuard set userId)
   * @returns a new token: the old tokens, on every device, stop working
   */
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => AuthPayloadType, {
    description:
      'Change the password. Every other device is logged out: use the new token',
  })
  changeMyPassword(
    @Args('input') input: ChangePasswordDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<AuthPayload> {
    return this.profileService.changePassword(
      request.userId,
      input.currentPassword,
      input.newPassword,
    );
  }
}
