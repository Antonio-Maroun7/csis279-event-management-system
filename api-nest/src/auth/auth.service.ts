import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DUMMY_HASH, verifyPassword } from '../common/passwords.js';
import { PermissionsRepository } from '../permissions/permissions.repository.js';
import { UserRecord, UsersRepository } from '../users/users.repository.js';
import { UsersService } from '../users/users.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { TokenPayload } from './token-payload.js';

/** The 2FA token only bridges the password step and the code step. */
const TWO_FACTOR_TOKEN_TTL = '5m';

/** The logged-in user with their permission codes. */
export type SessionUser = UserRecord & { permissions: string[] };

/** What register, login and verifyTwoFactorLogin return. */
export interface AuthPayload {
  token: string | null;
  user: SessionUser | null;
  requiresTwoFactor: boolean;
  twoFactorToken: string | null;
  usedBackupCode: boolean;
  backupCodesLeft: number | null;
}

/**
 * Registration, login, the current user, and the JWTs.
 */
@Injectable()
export class AuthService {
  /**
   * Creates the AuthService; Nest provides the dependencies.
   * @param usersService the UsersService (injected by Nest)
   * @param usersRepository the UsersRepository (injected by Nest)
   * @param permissionsRepository the PermissionsRepository (injected by Nest)
   * @param jwtService the JwtService (injected by Nest)
   */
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
    return this.createSession(user);
  }

  /**
   * Checks email and password. Accounts with 2FA get a short-lived 2FA token
   * instead of a session; the code is then sent with verifyTwoFactorLogin.
   *
   * @param email the email typed by the user (any letter case)
   * @param password the password typed by the user
   * @returns a session, or { requiresTwoFactor: true, twoFactorToken }
   * @throws UnauthorizedException "Invalid email or password" (same message for both, so emails can't be guessed)
   */
  async login(email: string, password: string): Promise<AuthPayload> {
    const found = await this.usersRepository.findByEmailWithSecrets(email);
    // always run one bcrypt comparison, even for an unknown email (see DUMMY_HASH)
    const passwordOk = await verifyPassword(
      password,
      found?.passwordHash ?? DUMMY_HASH,
    );
    if (!found || !passwordOk) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (found.twoFactorEnabled) {
      const payload: TokenPayload = { sub: found.id, purpose: '2fa' };
      return {
        token: null,
        user: null,
        requiresTwoFactor: true,
        twoFactorToken: await this.jwtService.signAsync(payload, {
          expiresIn: TWO_FACTOR_TOKEN_TTL,
        }),
        usedBackupCode: false,
        backupCodesLeft: null,
      };
    }

    return this.createSession((await this.usersRepository.findById(found.id))!);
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
   * Signs a session JWT for a user who proved who they are.
   * Used by register, login and verifyTwoFactorLogin.
   *
   * @param user the user who just registered or logged in
   * @returns a signed JWT and the session user
   */
  async createSession(user: UserRecord): Promise<AuthPayload> {
    const payload: TokenPayload = { sub: user.id, email: user.email };
    return {
      token: await this.jwtService.signAsync(payload),
      user: await this.withPermissions(user),
      requiresTwoFactor: false,
      twoFactorToken: null,
      usedBackupCode: false,
      backupCodesLeft: null,
    };
  }

  /**
   * @param token the twoFactorToken returned by login
   * @returns the id of the user who passed the password step
   * @throws UnauthorizedException when the token is invalid, expired, or not a 2FA token
   */
  async verifyTwoFactorToken(token: string): Promise<number> {
    try {
      const payload = await this.jwtService.verifyAsync<TokenPayload>(token);
      if (payload.purpose === '2fa') return payload.sub;
    } catch {
      // expired or tampered: same answer as below
    }
    throw new UnauthorizedException(
      'Your sign-in session expired. Please sign in again',
    );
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
