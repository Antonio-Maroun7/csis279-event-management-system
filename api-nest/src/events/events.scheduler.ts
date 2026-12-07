import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventsRepository } from './events.repository.js';

/**
 * Background job: every 5 minutes, published events that have ended become
 * "completed" (SQL function complete_past_events, migration 009).
 */
@Injectable()
export class EventsScheduler {
  private readonly logger = new Logger(EventsScheduler.name);

  /**
   * Creates the EventsScheduler; Nest provides the dependencies.
   * @param eventsRepository calls the SQL function
   */
  constructor(private readonly eventsRepository: EventsRepository) {}

  /**
   * Runs every 5 minutes (ScheduleModule in app.module.ts).
   * @returns when the update is done
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async completePastEvents(): Promise<void> {
    const count = await this.eventsRepository.completePastEvents();
    if (count > 0)
      this.logger.log(`${count} ended event(s) marked as completed`);
  }
}
