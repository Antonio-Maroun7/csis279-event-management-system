import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { verifyPassword } from '../common/passwords.js';
import { PermissionsRepository } from '../permissions/permissions.repository.js';
import { UserRecord, UsersRepository } from '../users/users.repository.js';
import { UsersService } from '../users/users.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { TokenPayload } from './token-payload.js';

/** The logged-in user with their permission codes. */
export type SessionUser = UserRecord & { permissions: string[] };

/** What register and login return. */
export interface AuthPayload {
  token: string | null;
  user: SessionUser | null;
  requiresTwoFactor: boolean;
  twoFactorToken: string | null;
}

/**
 * Registration, login and the current user.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly usersRepository: UsersRepository,
    private readonly permissionsRepository: PermissionsRepository,
    private readonly jwtService: JwtService,
  ) {}

  /**
   * Creates an account (the database gives it the default role) and logs it in.
   * @param input first name, last name, email, password
   * @returns a token and the session user
   * @throws ConflictException when the email is taken
   */
  async register(input: RegisterDto): Promise<AuthPayload> {
    const user = await this.usersService.create(input);
    return this.session(user);
  }

  /**
   * Checks email and password. Accounts with 2FA get a short-lived 2FA token
   * instead of a session (the code is checked in step 4).
   *
   * @param email the email typed by the user (any letter case)
   * @param password the password typed by the user
   * @returns a session, or { requiresTwoFactor: true, twoFactorToken }
   * @throws UnauthorizedException "Invalid email or password" (same message for both, so emails can't be guessed)
   */
  async login(email: string, password: string): Promise<AuthPayload> {
    const found = await this.usersRepository.findByEmailWithSecrets(email);
    if (!found || !(await verifyPassword(password, found.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (found.twoFactorEnabled) {
      const payload: TokenPayload = { sub: found.id, purpose: '2fa' };
      return {
        token: null,
        user: null,
        requiresTwoFactor: true,
        twoFactorToken: await this.jwtService.signAsync(payload, {
          expiresIn: '1d',
        }),
      };
    }

    return this.session((await this.usersRepository.findById(found.id))!);
  }

  /**
   * @param userId from the token (set by AuthGuard)
   * @returns the user with their permissions
   * @throws UnauthorizedException when the account was deleted
   */
  async getCurrentUser(userId: number): Promise<SessionUser> {
    const user = await this.usersRepository.findById(userId);
    if (!user) throw new UnauthorizedException('Your account no longer exists');
    return this.withPermissions(user);
  }

  /**
   * @param user the user who just registered or logged in
   * @returns a signed JWT and the session user
   */
  private async session(user: UserRecord): Promise<AuthPayload> {
    const payload: TokenPayload = { sub: user.id, email: user.email };
    return {
      token: await this.jwtService.signAsync(payload),
      user: await this.withPermissions(user),
      requiresTwoFactor: false,
      twoFactorToken: null,
    };
  }

  /**
   * The permission codes let the frontend hide what the user can't do;
   * the API still checks every request on its own.
   */
  private async withPermissions(user: UserRecord): Promise<SessionUser> {
    return {
      ...user,
      permissions: await this.permissionsRepository.findCodesByUserId(user.id),
    };
  }
}
