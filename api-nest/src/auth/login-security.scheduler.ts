import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LoginAttemptsRepository } from './login-attempts.repository.js';

/**
 * Background job of the login security (migration 016): every hour, forgets
 * the failed attempts of emails idle for a day (no active lock) and the
 * expired face-login challenges.
 */
@Injectable()
export class LoginSecurityScheduler {
  private readonly logger = new Logger(LoginSecurityScheduler.name);

  /**
   * Creates the LoginSecurityScheduler; Nest provides the dependencies.
   * @param loginAttemptsRepository the LoginAttemptsRepository (injected by Nest)
   */
  constructor(
    private readonly loginAttemptsRepository: LoginAttemptsRepository,
  ) {}

  /**
   * Runs login_attempts_cleanup().
   * @returns resolves once done
   */
  @Cron(CronExpression.EVERY_HOUR)
  async cleanup(): Promise<void> {
    const count = await this.loginAttemptsRepository.cleanup();
    if (count > 0)
      this.logger.log(
        `${count} old sign-in attempt / challenge row(s) deleted`,
      );
  }
}
