import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PubSub } from 'graphql-subscriptions';
import { PgListenerService } from '../realtime/pg-listener.service.js';
import {
  NOTIFICATIONS_PUB_SUB,
  notificationChannel,
} from './notifications.pubsub.js';
import { NotificationsRepository } from './notifications.repository.js';

/** The pg_notify channel of the trigger trg_notifications_publish (migration 011). */
export const NOTIFICATION_CHANNEL = 'notification_added';

/**
 * Forwards the notifications written by the database to the browsers.
 *
 * Notifications are created by database triggers (an event is cancelled, a
 * ticket is checked in...), so the API doesn't know when they appear. The
 * shared PgListenerService LISTENs to `notification_added`: after each COMMIT
 * that created a notification, PostgreSQL sends its id, this class reads the
 * row and publishes it on its user's channel; the `notificationAdded`
 * subscription forwards it over the WebSocket.
 */
@Injectable()
export class NotificationsListener implements OnModuleInit {
  private readonly logger = new Logger(NotificationsListener.name);

  /**
   * Creates the NotificationsListener; Nest provides the dependencies.
   * @param pgListener the shared LISTEN connection
   * @param notificationsRepository reads the new notification
   * @param pubSub delivers it to the subscriptions
   */
  constructor(
    private readonly pgListener: PgListenerService,
    private readonly notificationsRepository: NotificationsRepository,
    @Inject(NOTIFICATIONS_PUB_SUB) private readonly pubSub: PubSub,
  ) {}

  /** Registers the channel before the connection opens (onApplicationBootstrap). */
  onModuleInit(): void {
    this.pgListener.listen(NOTIFICATION_CHANNEL, (payload) =>
      this.forward(payload),
    );
  }

  /**
   * @param payload the JSON sent by pg_notify: {"id": 18, "userId": 6}
   * @returns resolves once the notification was published (or skipped)
   */
  async forward(payload: string | undefined): Promise<void> {
    try {
      const { id } = JSON.parse(payload ?? '{}') as { id?: number };
      if (!id) return;
      const notification = await this.notificationsRepository.findById(id);
      if (!notification) return;
      await this.pubSub.publish(notificationChannel(notification.userId), {
        notificationAdded: notification,
      });
    } catch (error) {
      this.logger.error(
        `Could not forward notification ${payload}: ${String(error)}`,
      );
    }
  }
}
