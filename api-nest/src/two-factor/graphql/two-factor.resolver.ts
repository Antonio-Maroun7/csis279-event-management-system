import { UseGuards } from '@nestjs/common';
import { Args, Context, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Throttle } from '@nestjs/throttler';
import { AuthPayload } from '../../auth/auth.service.js';
import { AuthPayloadType } from '../../auth/graphql/auth.types.js';
import { Public } from '../../auth/public.decorator.js';
import type { AuthenticatedRequest } from '../../common/authenticated-request.js';
import {
  GqlThrottlerGuard,
  LOGIN_THROTTLE,
} from '../../common/gql-throttler.guard.js';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { RequirePermissions } from '../../permissions/require-permissions.decorator.js';
import { UserType } from '../../users/graphql/user.type.js';
import { UserRecord } from '../../users/users.repository.js';
import {
  TwoFactorCodeDto,
  TwoFactorCodeOrBackupDto,
  VerifyTwoFactorLoginDto,
} from '../dto/two-factor-code.dto.js';
import {
  TwoFactorEnabled,
  TwoFactorService,
  TwoFactorSetup,
  TwoFactorStatus,
} from '../two-factor.service.js';
import {
  TwoFactorEnabledType,
  TwoFactorSetupType,
  TwoFactorStatusType,
} from './two-factor.types.js';

/**
 * GraphQL operations for two-factor authentication.
 * Everything acts on the logged-in user, except verifyTwoFactorLogin (public,
 * second step of the login) and resetUserTwoFactor (admin).
 */
@Resolver()
export class TwoFactorResolver {
  /**
   * Creates the TwoFactorResolver; Nest provides the dependencies.
   * @param twoFactorService the TwoFactorService (injected by Nest)
   */
  constructor(private readonly twoFactorService: TwoFactorService) {}

  /**
   * @param request the HTTP request (AuthGuard set userId)
   * @returns whether 2FA is on and how many backup codes are left
   */
  @Query(() => TwoFactorStatusType, {
    description: "The logged-in user's 2FA status",
  })
  twoFactorStatus(
    @Context('req') request: AuthenticatedRequest,
  ): Promise<TwoFactorStatus> {
    return this.twoFactorService.status(request.userId);
  }

  /**
   * @param request the HTTP request (AuthGuard set userId)
   * @returns the secret, the otpauth URL and the QR code to scan
   */
  @Mutation(() => TwoFactorSetupType, {
    description: 'Step 1: get a QR code for the authenticator app',
  })
  setupTwoFactor(
    @Context('req') request: AuthenticatedRequest,
  ): Promise<TwoFactorSetup> {
    return this.twoFactorService.setup(request.userId);
  }

  /**
   * Rate limited (5 per minute): a stolen token must not be able to guess the 6-digit code.
   * @param input the 6-digit code from the app
   * @param request the HTTP request (AuthGuard set userId)
   * @returns the updated user and the backup codes (shown only once)
   */
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => TwoFactorEnabledType, {
    description: 'Step 2: confirm a code to turn 2FA on',
  })
  enableTwoFactor(
    @Args('input') input: TwoFactorCodeDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<TwoFactorEnabled> {
    return this.twoFactorService.enable(request.userId, input.code);
  }

  /**
   * Rate limited (5 per minute), like enableTwoFactor.
   * @param input a 6-digit code or a backup code
   * @param request the HTTP request (AuthGuard set userId)
   * @returns the updated user
   */
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => UserType, { description: 'Turn 2FA off (needs a code)' })
  disableTwoFactor(
    @Args('input') input: TwoFactorCodeOrBackupDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<UserRecord> {
    return this.twoFactorService.disable(request.userId, input.code);
  }

  /**
   * Rate limited (5 per minute), like enableTwoFactor.
   * @param input the 6-digit code from the app
   * @param request the HTTP request (AuthGuard set userId)
   * @returns 10 new backup codes; the old ones stop working
   */
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => [String], { description: 'Replace all backup codes' })
  regenerateBackupCodes(
    @Args('input') input: TwoFactorCodeDto,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<string[]> {
    return this.twoFactorService.regenerateBackupCodes(
      request.userId,
      input.code,
    );
  }

  /**
   * Public and rate limited: 5 attempts per minute, so the 6-digit code can't be guessed.
   * @param input the twoFactorToken from login and a code
   * @returns a session
   */
  @Public()
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => AuthPayloadType, {
    description: 'Second step of the login for accounts with 2FA',
  })
  verifyTwoFactorLogin(
    @Args('input') input: VerifyTwoFactorLoginDto,
  ): Promise<AuthPayload> {
    return this.twoFactorService.verifyLogin(input.twoFactorToken, input.code);
  }

  /**
   * @param id the user who lost their phone and backup codes
   * @param request the HTTP request (to know which admin is doing it)
   * @returns the updated user – needs users:reset_two_factor
   */
  @Mutation(() => UserType, {
    description: "Admin: turn off another user's 2FA",
  })
  @RequirePermissions('users:reset_two_factor')
  resetUserTwoFactor(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Context('req') request: AuthenticatedRequest,
  ): Promise<UserRecord> {
    return this.twoFactorService.resetForUser(request.userId, id);
  }
}
