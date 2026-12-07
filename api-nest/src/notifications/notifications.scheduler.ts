import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationsRepository } from './notifications.repository.js';

/**
 * Background job: every 5 minutes, attendees of events starting within
 * 24 hours get a reminder (SQL function send_event_reminders, migration 011).
 * The database makes sure nobody gets the same reminder twice.
 */
@Injectable()
export class NotificationsScheduler {
  private readonly logger = new Logger(NotificationsScheduler.name);

  /**
   * Creates the NotificationsScheduler; Nest provides the dependencies.
   * @param notificationsRepository calls the SQL function
   */
  constructor(
    private readonly notificationsRepository: NotificationsRepository,
  ) {}

  /**
   * Runs every 5 minutes (ScheduleModule in app.module.ts).
   * @returns when the reminders are written
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async sendReminders(): Promise<void> {
    const sent = await this.notificationsRepository.sendReminders();
    if (sent > 0) this.logger.log(`${sent} event reminder(s) sent`);
  }
}
