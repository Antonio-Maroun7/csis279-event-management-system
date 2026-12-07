import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

/** Consecutive failed sign-ins allowed per email before the lock (LOGIN_MAX_FAILED_ATTEMPTS). */
export const DEFAULT_MAX_FAILED_ATTEMPTS = 5;

/** How long an email stays locked, in minutes (LOGIN_LOCK_MINUTES; decimals allowed, e.g. 0.05 = 3 s for the tests). */
export const DEFAULT_LOCK_MINUTES = 15;

/**
 * The per-email sign-in lockout (migration 016). The rules are in SQL; this
 * class only calls them in the right order around every credential check:
 *
 *   begin(email)  →  check the password / face / 2FA code  →  release (2FA pending)
 *                                                           or succeeded (session)
 *                                                           (a failure: nothing more, it is already counted)
 *
 * The key is the email, never the IP address, so changing IP doesn't help, and
 * unknown emails are counted exactly like real ones.
 */
@Injectable()
export class LoginAttemptsRepository {
  private readonly maxAttempts: number;
  private readonly lockSeconds: number;

  /**
   * Creates the LoginAttemptsRepository; Nest provides the dependencies.
   * @param sequelize the Sequelize connection (injected by Nest)
   * @param config LOGIN_MAX_FAILED_ATTEMPTS and LOGIN_LOCK_MINUTES of api-nest/.env (defaults 5 and 15)
   */
  constructor(
    private readonly sequelize: Sequelize,
    config: ConfigService,
  ) {
    const max = Number(config.get('LOGIN_MAX_FAILED_ATTEMPTS'));
    const minutes = Number(config.get('LOGIN_LOCK_MINUTES'));
    this.maxAttempts =
      Number.isInteger(max) && max > 0 ? max : DEFAULT_MAX_FAILED_ATTEMPTS;
    this.lockSeconds =
      Number.isFinite(minutes) && minutes > 0
        ? minutes * 60
        : DEFAULT_LOCK_MINUTES * 60;
  }

  /**
   * Reserves one attempt for this email BEFORE the credential check
   * (SQL login_attempt_begin). Concurrent calls for the same email queue on a
   * row lock, so at most LOGIN_MAX_FAILED_ATTEMPTS checks can ever run before the lock.
   * @param email the email as typed
   * @returns resolves when the check may run
   * @throws DatabaseError EM429 "Too many failed sign-in attempts. Please try again in N minutes."
   *   (TOO_MANY_REQUESTS through SequelizeExceptionFilter)
   */
  async begin(email: string): Promise<void> {
    await this.sequelize.query(
      'SELECT public.login_attempt_begin(:email, :max, make_interval(secs => :seconds))',
      {
        replacements: {
          email,
          max: this.maxAttempts,
          seconds: this.lockSeconds,
        },
        type: QueryTypes.SELECT,
      },
    );
  }

  /**
   * The first factor was right but 2FA is pending: gives the reserved attempt
   * back without resetting the counter (SQL login_attempt_release).
   * @param email the email as typed
   * @returns resolves once saved
   */
  async release(email: string): Promise<void> {
    await this.sequelize.query(
      'SELECT public.login_attempt_release(:email, :max)',
      {
        replacements: { email, max: this.maxAttempts },
        type: QueryTypes.SELECT,
      },
    );
  }

  /**
   * A full session was created: forgets the failures of this email
   * (SQL login_attempt_succeeded).
   * @param email the email as typed (or the account's email)
   * @returns resolves once saved
   */
  async succeeded(email: string): Promise<void> {
    await this.sequelize.query(
      'SELECT public.login_attempt_succeeded(:email)',
      {
        replacements: { email },
        type: QueryTypes.SELECT,
      },
    );
  }

  /**
   * Deletes idle rows and expired face-login challenges (SQL login_attempts_cleanup).
   * @returns how many rows were deleted
   */
  async cleanup(): Promise<number> {
    const row = await this.sequelize.query<{ count: number }>(
      'SELECT public.login_attempts_cleanup() AS count',
      { type: QueryTypes.SELECT, plain: true },
    );
    return Number(row?.count ?? 0);
  }
}
