import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';

/** Wait before connecting again after the connection was lost. */
export const RECONNECT_DELAY_MS = 5_000;

/** Channel names are put in a LISTEN statement: only simple identifiers. */
const CHANNEL_NAME = /^[a-z_][a-z0-9_]*$/;

/** Receives the payload of one pg_notify (a JSON string, or undefined). */
export type ChannelHandler = (payload: string | undefined) => unknown;

type PgClient = InstanceType<typeof pg.Client>;

/**
 * The bridge between PostgreSQL and the API: ONE dedicated connection that
 * LISTENs to every channel the features ask for.
 *
 * The database announces its changes with pg_notify (a notification was
 * written, the seats of an event changed...). Pooled connections can't LISTEN
 * (they are lent to other queries), so this service keeps its own. When the
 * connection is lost it reconnects every 5 s and LISTENs again; the rest of
 * the API keeps working meanwhile, only the live push waits.
 *
 *   constructor(pgListener: PgListenerService) {
 *     pgListener.listen('notification_added', (payload) => this.forward(payload));
 *   }
 */
@Injectable()
export class PgListenerService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(PgListenerService.name);
  private readonly handlers = new Map<string, Set<ChannelHandler>>();
  private client?: PgClient;
  private reconnectTimer?: NodeJS.Timeout;
  private stopped = false;

  /**
   * Creates the PgListenerService; Nest provides the dependencies.
   * @param config the DB_* settings of api-nest/.env
   */
  constructor(private readonly config: ConfigService) {}

  /**
   * Calls `handler` with the payload of every pg_notify on `channel`.
   * Can be called before or after the connection is open.
   * @param channel the pg_notify channel, e.g. "notification_added"
   * @param handler receives the payload; its errors are logged, never thrown
   * @returns a function that stops calling this handler
   * @throws Error when the channel name is not a simple identifier
   */
  listen(channel: string, handler: ChannelHandler): () => void {
    if (!CHANNEL_NAME.test(channel)) {
      throw new Error(`Invalid channel name "${channel}"`);
    }
    let set = this.handlers.get(channel);
    if (!set) {
      set = new Set();
      this.handlers.set(channel, set);
      // already connected: start listening now (else connect() will)
      if (this.client) {
        void this.client
          .query(`LISTEN ${channel}`)
          .catch((error: Error) =>
            this.logger.error(`LISTEN ${channel} failed: ${error.message}`),
          );
      }
    }
    set.add(handler);
    return () => set.delete(handler);
  }

  /** Opens the connection once the app (and every listen() call) is ready. */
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
   * Sends a payload to the handlers of a channel (what a notification from
   * PostgreSQL does; public so tests can drive it without a database).
   * @param channel the pg_notify channel
   * @param payload the JSON text sent by pg_notify
   */
  async dispatch(channel: string, payload: string | undefined): Promise<void> {
    for (const handler of this.handlers.get(channel) ?? []) {
      try {
        await handler(payload);
      } catch (error) {
        this.logger.error(
          `Handler of "${channel}" failed on ${payload}: ${String(error)}`,
        );
      }
    }
  }

  /**
   * Opens the connection and LISTENs to every registered channel.
   * On failure, tries again later.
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
    client.on(
      'notification',
      (message) => void this.dispatch(message.channel, message.payload),
    );
    client.on('error', (error) => onLost(error.message));
    client.on('end', () => onLost('connection closed'));

    try {
      await client.connect();
      const channels = [...this.handlers.keys()];
      for (const channel of channels) {
        await client.query(`LISTEN ${channel}`);
      }
      this.client = client;
      this.logger.log(
        `Listening to PostgreSQL channels: ${channels.join(', ') || '(none yet)'}`,
      );
    } catch (error) {
      onLost(error instanceof Error ? error.message : String(error));
    }
  }

  /**
   * Forgets a lost connection and schedules a new one in 5 s (unless the app stops).
   * @param client the connection that was lost
   * @param reason why, for the log
   */
  private reconnectLater(client: PgClient, reason: string): void {
    if (this.client === client) this.client = undefined;
    void client.end().catch(() => undefined);
    if (this.stopped) return;
    this.logger.warn(
      `Live updates paused (${reason}), retrying in ${RECONNECT_DELAY_MS / 1000}s`,
    );
    this.reconnectTimer = setTimeout(
      () => void this.connect(),
      RECONNECT_DELAY_MS,
    );
  }
}
