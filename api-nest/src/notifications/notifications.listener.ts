import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PubSub } from 'graphql-subscriptions';
import pg from 'pg';
import {
  NOTIFICATIONS_PUB_SUB,
  notificationChannel,
} from './notifications.pubsub.js';
import { NotificationsRepository } from './notifications.repository.js';

/** The pg_notify channel of the trigger trg_notifications_publish (migration 011). */
const CHANNEL = 'notification_added';

/** Wait before connecting again after the connection was lost. */
const RECONNECT_DELAY_MS = 5_000;

type PgClient = InstanceType<typeof pg.Client>;

/**
 * The bridge between PostgreSQL and the browsers.
 *
 * Notifications are created by database triggers (an event is cancelled, a
 * ticket is checked in...), so the API doesn't know when they appear. This
 * service keeps ONE dedicated connection open with `LISTEN notification_added`:
 * after each COMMIT that created a notification, PostgreSQL sends its id here,
 * the row is read and published to its user's channel; the `notificationAdded`
 * subscription forwards it over the WebSocket.
 */
@Injectable()
export class NotificationsListener
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(NotificationsListener.name);
  private client?: PgClient;
  private reconnectTimer?: NodeJS.Timeout;
  private stopped = false;

  /**
   * @param config the DB_* settings of api-nest/.env
   * @param notificationsRepository reads the new notification
   * @param pubSub delivers it to the subscriptions
   */
  constructor(
    private readonly config: ConfigService,
    private readonly notificationsRepository: NotificationsRepository,
    @Inject(NOTIFICATIONS_PUB_SUB) private readonly pubSub: PubSub,
  ) {}

  /** Starts listening once the app is ready. */
  async onApplicationBootstrap(): Promise<void> {
    await this.connect();
  }

  /** Closes the connection when the app stops. */
  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    await this.client?.end().catch(() => undefined);
  }

  /**
   * Opens the connection and runs LISTEN. On failure, tries again later:
   * the API keeps working, only the live push waits.
   */
  private async connect(): Promise<void> {
    const client = new pg.Client({
      host: this.config.get<string>('DB_HOST'),
      port: Number(this.config.get('DB_PORT') ?? 5432),
      user: this.config.get<string>('DB_USER'),
      password: this.config.get<string>('DB_PASSWORD'),
      database: this.config.get<string>('DB_NAME'),
    });

    // "error" and "end" can both happen for one lost connection: retry once
    let lost = false;
    const onLost = (reason: string) => {
      if (lost) return;
      lost = true;
      this.reconnectLater(client, reason);
    };
    client.on('notification', (message) => void this.forward(message.payload));
    client.on('error', (error) => onLost(error.message));
    client.on('end', () => onLost('connection closed'));

    try {
      await client.connect();
      await client.query(`LISTEN ${CHANNEL}`);
      this.client = client;
      this.logger.log(`Listening to PostgreSQL channel "${CHANNEL}"`);
    } catch (error) {
      onLost(error instanceof Error ? error.message : String(error));
    }
  }

  /**
   * @param client the connection that was lost
   * @param reason why, for the log
   */
  private reconnectLater(client: PgClient, reason: string): void {
    if (this.client === client) this.client = undefined;
    void client.end().catch(() => undefined);
    if (this.stopped) return;
    this.logger.warn(
      `Live notifications paused (${reason}), retrying in ${RECONNECT_DELAY_MS / 1000}s`,
    );
    this.reconnectTimer = setTimeout(
      () => void this.connect(),
      RECONNECT_DELAY_MS,
    );
  }

  /**
   * @param payload the JSON sent by pg_notify: {"id": 18, "userId": 6}
   */
  private async forward(payload: string | undefined): Promise<void> {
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
