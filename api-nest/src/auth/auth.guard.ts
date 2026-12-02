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
 * Operations marked @Public() skip it.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  /**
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
   * @param context the query or mutation being executed
   * @returns true when the operation is public or the token is valid
   * @throws UnauthorizedException when the token is missing, invalid, expired or only a 2FA token
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = getRequest(context);
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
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
    // a 2FA token proves the password only, not the 2FA code
    if (payload.purpose === '2fa') {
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

    request.userId = payload.sub;
    return true;
  }
}
