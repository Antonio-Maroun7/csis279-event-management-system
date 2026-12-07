import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import QRCode from 'qrcode';
import { AuthPayload, AuthService } from '../auth/auth.service.js';
import { LoginAttemptsRepository } from '../auth/login-attempts.repository.js';
import { UserRecord, UsersRepository } from '../users/users.repository.js';
import { decryptSecret, encryptSecret } from './secret-cipher.js';
import { generateSecret, otpauthUrl, verifyCode } from './totp.js';
import { TwoFactorRepository, TwoFactorUser } from './two-factor.repository.js';

/** What the user needs to add the account to the authenticator app. */
export interface TwoFactorSetup {
  secret: string;
  otpauthUrl: string;
  qrCode: string;
}

/** Whether 2FA is on, and how many backup codes are left. */
export interface TwoFactorStatus {
  enabled: boolean;
  backupCodesLeft: number;
}

/** The answer of enable(): the updated user and the backup codes. */
export interface TwoFactorEnabled {
  user: UserRecord;
  backupCodes: string[];
}

/**
 * Two-factor authentication: setup, enable, disable, backup codes,
 * the second step of the login, and the admin reset.
 */
@Injectable()
export class TwoFactorService {
  /** TWO_FACTOR_ENCRYPTION_KEY: encrypts the secrets saved in the database. */
  private readonly encryptionKey: string;

  /**
   * Creates the TwoFactorService; Nest provides the dependencies.
   * @param twoFactorRepository the TwoFactorRepository (injected by Nest)
   * @param usersRepository the UsersRepository (injected by Nest)
   * @param authService the AuthService (injected by Nest)
   * @param config the ConfigService (injected by Nest)
   * @param loginAttempts the per-email lockout (migration 016)
   */
  constructor(
    private readonly twoFactorRepository: TwoFactorRepository,
    private readonly usersRepository: UsersRepository,
    private readonly authService: AuthService,
    config: ConfigService,
    private readonly loginAttempts: LoginAttemptsRepository,
  ) {
    this.encryptionKey = config.getOrThrow<string>('TWO_FACTOR_ENCRYPTION_KEY');
  }

  /**
   * @param userId the logged-in user
   * @returns whether 2FA is on and how many backup codes are left
   */
  async status(userId: number): Promise<TwoFactorStatus> {
    const user = await this.getUser(userId);
    return {
      enabled: user.twoFactorEnabled,
      backupCodesLeft: user.twoFactorEnabled
        ? await this.twoFactorRepository.countUnusedBackupCodes(userId)
        : 0,
    };
  }

  /**
   * Step 1 of turning 2FA on: creates a secret and a QR code to scan.
   * 2FA is not active until the user confirms a code with enable().
   *
   * @param userId the logged-in user
   * @returns the secret, the otpauth URL and the QR code image
   * @throws ConflictException when 2FA is already on
   */
  async setup(userId: number): Promise<TwoFactorSetup> {
    const user = await this.getUser(userId);
    if (user.twoFactorEnabled) {
      throw new ConflictException(
        'Two-factor authentication is already enabled',
      );
    }

    const secret = generateSecret();
    await this.twoFactorRepository.saveSecret(
      userId,
      encryptSecret(secret, this.encryptionKey),
    );

    const url = otpauthUrl(secret, user.email);
    return { secret, otpauthUrl: url, qrCode: await QRCode.toDataURL(url) };
  }

  /**
   * Step 2: the user proves the app works by typing its current code.
   *
   * @param userId the logged-in user
   * @param code the 6-digit code from the app
   * @returns the updated user and 10 backup codes (shown only once)
   * @throws ConflictException (already on) / BadRequestException (no setup, wrong code)
   */
  async enable(userId: number, code: string): Promise<TwoFactorEnabled> {
    const user = await this.getUser(userId);
    if (user.twoFactorEnabled) {
      throw new ConflictException(
        'Two-factor authentication is already enabled',
      );
    }
    if (!user.twoFactorSecret) {
      throw new BadRequestException('Start the setup first to get a QR code');
    }
    if (!this.isValidAppCode(user, code)) {
      throw new BadRequestException(
        'The code is not correct. Try the newest code in your app',
      );
    }

    const backupCodes = await this.twoFactorRepository.enable(userId);
    return {
      user: (await this.usersRepository.findById(userId))!,
      backupCodes,
    };
  }

  /**
   * Turns 2FA off after checking a code (from the app, or a backup code).
   *
   * @param userId the logged-in user
   * @param code a 6-digit code or a backup code
   * @returns the updated user
   * @throws ConflictException (2FA is off) / BadRequestException (wrong code)
   */
  async disable(userId: number, code: string): Promise<UserRecord> {
    const user = await this.getEnabledUser(userId);
    // BAD_REQUEST, not UNAUTHENTICATED: the user is logged in, only the code is wrong
    if (!(await this.checkCode(user, code))) {
      throw new BadRequestException('The code is not correct');
    }
    await this.twoFactorRepository.disable(userId);
    return (await this.usersRepository.findById(userId))!;
  }

  /**
   * Replaces all backup codes (the old ones stop working).
   *
   * @param userId the logged-in user
   * @param code the 6-digit code from the app
   * @returns 10 new backup codes
   * @throws ConflictException (2FA is off) / BadRequestException (wrong code)
   */
  async regenerateBackupCodes(userId: number, code: string): Promise<string[]> {
    const user = await this.getEnabledUser(userId);
    if (!this.isValidAppCode(user, code)) {
      throw new BadRequestException('The code is not correct');
    }
    return this.twoFactorRepository.generateBackupCodes(userId);
  }

  /**
   * Second step of the login: checks the 2FA token from login and the code,
   * then starts the session.
   *
   * Every code goes through the per-email lockout of the account (migration
   * 016): 5 wrong codes lock it like 5 wrong passwords, so a 6-digit code
   * can't be brute-forced from many IP addresses. A right code forgets the
   * failures (a full session is created).
   *
   * @param twoFactorToken the token returned by login
   * @param code a 6-digit code or a backup code
   * @returns a session; when a backup code was used, also how many are left
   * @throws UnauthorizedException when the token expired or the code is wrong
   * @throws DatabaseError EM429 → TOO_MANY_REQUESTS while the account's email is locked
   */
  async verifyLogin(
    twoFactorToken: string,
    code: string,
  ): Promise<AuthPayload> {
    const userId = await this.authService.verifyTwoFactorToken(twoFactorToken);
    const user = await this.twoFactorRepository.findUser(userId);
    if (!user?.twoFactorEnabled) {
      throw new UnauthorizedException(
        'Your sign-in session expired. Please sign in again',
      );
    }

    await this.loginAttempts.begin(user.email);
    const method = await this.checkCode(user, code);
    // a wrong code is already counted by begin
    if (!method) throw new UnauthorizedException('Invalid verification code');
    await this.loginAttempts.succeeded(user.email);

    const session = await this.authService.createSession(
      (await this.usersRepository.findById(userId))!,
    );
    if (method === 'backup') {
      session.usedBackupCode = true;
      session.backupCodesLeft =
        await this.twoFactorRepository.countUnusedBackupCodes(userId);
    }
    return session;
  }

  /**
   * Admin: turns 2FA off for a user who lost their phone and their backup codes.
   *
   * @param adminId the logged-in admin
   * @param userId the user to reset
   * @returns the updated user
   * @throws BadRequestException (own account) / NotFoundException / ConflictException (2FA is off)
   */
  async resetForUser(adminId: number, userId: number): Promise<UserRecord> {
    if (adminId === userId) {
      throw new BadRequestException(
        'Use your own security settings to change your 2FA',
      );
    }
    const user = await this.getUser(userId);
    if (!user.twoFactorEnabled) {
      throw new ConflictException(
        'Two-factor authentication is not enabled for this user',
      );
    }
    await this.twoFactorRepository.disable(userId);
    return (await this.usersRepository.findById(userId))!;
  }

  /**
   * Accepts a 6-digit app code, or an unused backup code (which is then used up).
   * @returns how the user was verified, or null when the code is wrong
   */
  private async checkCode(
    user: TwoFactorUser,
    code: string,
  ): Promise<'app' | 'backup' | null> {
    if (/^\d{6}$/.test(code))
      return this.isValidAppCode(user, code) ? 'app' : null;
    return (await this.twoFactorRepository.useBackupCode(user.id, code))
      ? 'backup'
      : null;
  }

  /**
   * @returns true when the code matches the user's secret (±30 seconds)
   * @throws ConflictException when the secret can't be decrypted (TWO_FACTOR_ENCRYPTION_KEY changed)
   */
  private isValidAppCode(user: TwoFactorUser, code: string): boolean {
    let secret: string;
    try {
      secret = decryptSecret(user.twoFactorSecret!, this.encryptionKey);
    } catch {
      throw new ConflictException(
        "Your 2FA secret can't be read. Ask an admin to reset your two-factor authentication",
      );
    }
    return verifyCode(secret, code);
  }

  /**
   * @throws NotFoundException when the account doesn't exist
   */
  private async getUser(userId: number): Promise<TwoFactorUser> {
    const user = await this.twoFactorRepository.findUser(userId);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /**
   * @throws NotFoundException / ConflictException when 2FA is off
   */
  private async getEnabledUser(userId: number): Promise<TwoFactorUser> {
    const user = await this.getUser(userId);
    if (!user.twoFactorEnabled) {
      throw new ConflictException('Two-factor authentication is not enabled');
    }
    return user;
  }
}
