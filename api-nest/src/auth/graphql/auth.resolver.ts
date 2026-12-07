import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { AuthenticatedRequest } from '../../common/authenticated-request.js';
import { AuthPayload, AuthService, SessionUser } from '../auth.service.js';
import { LoginDto } from '../dto/login.dto.js';
import { RegisterDto } from '../dto/register.dto.js';
import { Public } from '../public.decorator.js';
import { AuthPayloadType, SessionUserType } from './auth.types.js';
import { UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  GqlThrottlerGuard,
  LOGIN_THROTTLE,
} from '../../common/gql-throttler.guard.js';

/**
 * GraphQL operations for signing up, logging in and reading the current user.
 */
@Resolver()
export class AuthResolver {
  /**
   * Creates the AuthResolver; Nest provides the dependencies.
   * @param authService the AuthService (injected by Nest)
   */
  constructor(private readonly authService: AuthService) {}

  /**
   * @param input first name, last name, email, password
   * @returns a token and the new user (role: attendee)
   */
  @Public()
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => AuthPayloadType, {
    description: 'Create an account and log in',
  })
  register(@Args('input') input: RegisterDto): Promise<AuthPayload> {
    return this.authService.register(input);
  }

  /**
   * @param input email and password
   * @returns a token and the user, or requiresTwoFactor + twoFactorToken
   */
  @Public()
  @UseGuards(GqlThrottlerGuard)
  @Throttle(LOGIN_THROTTLE)
  @Mutation(() => AuthPayloadType, {
    description: 'Log in with email and password',
  })
  login(@Args('input') input: LoginDto): Promise<AuthPayload> {
    return this.authService.login(input.email, input.password);
  }

  /**
   * @param request the HTTP request (AuthGuard set userId)
   * @returns the logged-in user with their permissions
   */
  @Query(() => SessionUserType, { description: 'The logged-in user' })
  me(@Context('req') request: AuthenticatedRequest): Promise<SessionUser> {
    return this.authService.getCurrentUser(request.userId);
  }
}
