import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { getRequest } from '../common/get-request.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';
import { TokenPayload } from './token-payload.js';
import { UsersRepository } from '../users/users.repository.js';

/**
 * Global guard: expects the header "Authorization: Bearer <token>" and sets request.userId.
 * Operations marked @Public() also work without a token (request.userId is then
 * set only when a valid token was sent anyway).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  /**
   * Creates the AuthGuard; Nest provides the dependencies.
   * @param reflector reads the @Public() metadata
   * @param jwtService verifies the token with JWT_SECRET
   * @param usersRepository checks that the account still exists and when its password changed
   */
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly usersRepository: UsersRepository,
  ) {}

  /**
   * @param context the query, mutation or field being executed
   * @returns true when the operation is public or the token is valid
   * @throws UnauthorizedException when the token is missing, invalid, expired, only a 2FA token,
   *   older than the last password change, or the account was deleted
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = getRequest(context);

    // The guard also runs for every resolved field (events { category } ...).
    // The token is checked once per HTTP request and the result is reused.
    request.authCheck ??= this.authenticate(request.headers.authorization).then(
      (userId) => ({ userId }),
      (error: unknown) => ({ error }),
    );
    const result = await request.authCheck;
    if ('userId' in result) request.userId = result.userId;

    // public operations work without a token; when a valid one is sent anyway,
    // the user is known (e.g. an organizer can open their own draft event)
    if (isPublic) return true;
    if ('error' in result) throw result.error;
    return true;
  }

  /**
   * Checks the "Authorization: Bearer <token>" header.
   *
   * @param header the Authorization header, if any
   * @returns the id of the logged-in user
   * @throws UnauthorizedException when the token is missing, invalid, expired, only a 2FA token,
   *   older than the last password change, or the account was deleted
   */
  private async authenticate(header: string | undefined): Promise<number> {
    const [scheme, token] = (header ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Please log in to continue');
    }

    let payload: TokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<TokenPayload>(token);
    } catch {
      throw new UnauthorizedException(
        'Your session has expired, please log in again',
      );
    }
    // a 2FA token proves the password only; a face-challenge token proves
    // nothing: any token with a purpose is not a session
    if (payload.purpose) {
      throw new UnauthorizedException(
        'Please finish two-factor authentication',
      );
    }
    // a token created before the last password change no longer works,
    // so changing the password logs out every other device
    const passwordChangedAt = await this.usersRepository.findPasswordChangedAt(
      payload.sub,
    );
    if (!passwordChangedAt) {
      throw new UnauthorizedException('Your account no longer exists');
    }
    const changedAtSeconds = Math.floor(passwordChangedAt.getTime() / 1000);
    if (payload.iat !== undefined && payload.iat < changedAtSeconds) {
      throw new UnauthorizedException(
        'Your password was changed. Please log in again',
      );
    }
    return payload.sub;
  }
}
